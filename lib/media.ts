/**
 * Upload limits and compression targets, shared by the upload page (early checks) and the
 * server (the real enforcement in lib/services/media.ts). Safe to import in the browser.
 */

const MB = 1024 * 1024;

/** Largest video the server accepts. Compressed clips max out around 57 MB; the rest is headroom for files that skip compression. */
export const VIDEO_MAX_BYTES = 100 * MB;

/** Longest video accepted, in seconds. */
export const VIDEO_MAX_SECONDS = 180;

/** Largest file the browser will try to compress before uploading. */
export const VIDEO_MAX_INPUT_BYTES = 1024 * MB;

/** Compression target: H.264 at this bitrate (≈19 MB per minute with audio), longest side ≤ VIDEO_MAX_DIMENSION. */
export const VIDEO_TARGET_BITRATE = 2_500_000;
export const AUDIO_TARGET_BITRATE = 128_000;
export const VIDEO_MAX_DIMENSION = 1920;

/** Files already at or under this bitrate (and ≤ 1080p, H.264 MP4) are uploaded as they are. */
export const VIDEO_SKIP_BITRATE = 3_500_000;

/** ImageKit folder uploads go into; the server rejects files from anywhere else. */
export const VIDEO_FOLDER = "/videos/";

export const ALLOWED_VIDEO_MIME = ["video/mp4", "video/quicktime", "video/webm"] as const;

export function formatBytes(bytes: number) {
  return bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

export function formatDuration(seconds: number) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
