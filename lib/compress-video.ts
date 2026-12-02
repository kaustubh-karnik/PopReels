import {
  AUDIO_TARGET_BITRATE,
  VIDEO_MAX_BYTES,
  VIDEO_MAX_DIMENSION,
  VIDEO_MAX_SECONDS,
  VIDEO_SKIP_BITRATE,
  VIDEO_TARGET_BITRATE,
  formatBytes,
  formatDuration,
} from "@/lib/media";

/**
 * Shrinks a video in the browser before upload: H.264 + AAC in MP4, longest side ≤ 1920 px,
 * ~2.5 Mbps (≈19 MB per minute). Uses Mediabunny (WebCodecs, so the device's hardware encoder),
 * loaded on demand so only the upload page downloads it.
 */

export class VideoRejectedError extends Error {}

export type PrepareResult =
  | { file: File; compressed: true; originalBytes: number }
  | { file: File; compressed: false; reason: "already-small" | "unsupported" };

export interface PrepareOptions {
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

/**
 * Returns the file to upload. Throws VideoRejectedError (with a message for the user) when the
 * clip is too long, or too big and can't be compressed here. Throws an AbortError DOMException
 * when `signal` aborts.
 */
export async function prepareVideo(file: File, { onProgress, signal }: PrepareOptions = {}): Promise<PrepareResult> {
  const mb = await import("mediabunny");
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });

  try {
    const [duration, video] = await Promise.all([input.computeDuration(), input.getPrimaryVideoTrack()]);
    if (!video) throw new VideoRejectedError("This file has no video track.");
    if (duration > VIDEO_MAX_SECONDS + 1) {
      throw new VideoRejectedError(`Video is ${formatDuration(duration)} long. The limit is ${formatDuration(VIDEO_MAX_SECONDS)}.`);
    }

    const width = video.displayWidth;
    const height = video.displayHeight;
    const longest = Math.max(width, height);
    const bitrate = duration > 0 ? (file.size * 8) / duration : Infinity;

    // Already small enough: upload untouched (no quality loss, no waiting)
    const isMp4H264 = file.type === "video/mp4" && video.codec === "avc";
    if (isMp4H264 && longest <= VIDEO_MAX_DIMENSION && bitrate <= VIDEO_SKIP_BITRATE && file.size <= VIDEO_MAX_BYTES) {
      return { file, compressed: false, reason: "already-small" };
    }

    // Scale so the longest side is at most 1920 px; setting one side keeps the aspect ratio
    const scale = Math.min(1, VIDEO_MAX_DIMENSION / longest);
    const target = { width: even(width * scale), height: even(height * scale) };
    const resize = scale < 1 ? (width >= height ? { width: target.width } : { height: target.height }) : {};

    const canEncode = typeof VideoEncoder !== "undefined" && (await mb.canEncodeVideo("avc", { ...target, bitrate: VIDEO_TARGET_BITRATE }));
    if (!canEncode) return fallback(file);

    const output = new mb.Output({
      format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), // moov atom first, so playback starts before the whole file loads
      target: new mb.BufferTarget(),
    });

    const audioTrack = await input.getPrimaryAudioTrack();
    const aacOk = audioTrack ? await mb.canEncodeAudio("aac") : false;

    const conversion = await mb.Conversion.init({
      input,
      output,
      video: { codec: "avc", bitrate: VIDEO_TARGET_BITRATE, forceTranscode: true, ...resize },
      // Keep audio when the browser can encode AAC; otherwise upload silent rather than fail
      audio: aacOk ? { codec: "aac", bitrate: AUDIO_TARGET_BITRATE } : { discard: true },
    });
    if (!conversion.isValid) return fallback(file);

    conversion.onProgress = (p: number) => onProgress?.(p);
    const abort = () => void conversion.cancel();
    signal?.addEventListener("abort", abort, { once: true });
    try {
      await conversion.execute();
    } finally {
      signal?.removeEventListener("abort", abort);
    }
    if (signal?.aborted) throw new DOMException("Compression cancelled", "AbortError");

    const buffer = output.target.buffer;
    if (!buffer) return fallback(file);

    // Rare, but if re-encoding didn't help, keep the original
    if (buffer.byteLength >= file.size && file.size <= VIDEO_MAX_BYTES) {
      return { file, compressed: false, reason: "already-small" };
    }

    const name = file.name.replace(/\.[^.]+$/, "") + ".mp4";
    return { file: new File([buffer], name, { type: "video/mp4" }), compressed: true, originalBytes: file.size };
  } catch (error) {
    if (signal?.aborted) throw new DOMException("Compression cancelled", "AbortError");
    if (error instanceof VideoRejectedError) throw error;
    // Unreadable container or codec: let the original through if it's within the server limit
    console.error("Video compression failed, uploading the original:", error);
    return fallback(file);
  } finally {
    input.dispose?.();
  }
}

/** This browser can't compress the file: upload as-is if the server will take it, otherwise explain. */
function fallback(file: File): PrepareResult {
  if (file.size <= VIDEO_MAX_BYTES) return { file, compressed: false, reason: "unsupported" };
  throw new VideoRejectedError(
    `This video is too large (${formatBytes(file.size)}) for your browser to optimize. Trim it below ${formatBytes(VIDEO_MAX_BYTES)} or try Chrome or Safari.`
  );
}

/** H.264 needs even dimensions. */
function even(n: number) {
  return Math.max(2, Math.round(n / 2) * 2);
}
