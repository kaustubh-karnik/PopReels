import { ApiError } from "@/lib/api";
import { ALLOWED_IMAGE_MIME, ALLOWED_VIDEO_MIME, IMAGE_MAX_BYTES, PROFILE_FOLDER, VIDEO_FOLDER, VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS, formatBytes, formatDuration } from "@/lib/media";

/**
 * Server-side checks on an uploaded video, using ImageKit's own record of the file (never what
 * the browser claims). Uploads go straight from the browser to ImageKit, so anyone could skip
 * the upload page's checks; this is the real enforcement.
 */

const API = "https://api.imagekit.io/v1/files";

function authHeader() {
    const key = process.env.IMAGEKIT_PRIVATE_KEY?.trim();
    if (!key) throw new Error("IMAGEKIT_PRIVATE_KEY is not set");
    return { Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}` };
}

async function imagekit<T>(path: string, init?: RequestInit): Promise<T | null> {
    const res = await fetch(`${API}/${path}`, { ...init, headers: { ...authHeader(), ...init?.headers }, cache: "no-store" });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`ImageKit ${init?.method ?? "GET"} ${path} failed: ${res.status} ${await res.text()}`);
    return res.status === 204 ? ({} as T) : ((await res.json()) as T);
}

interface FileDetails {
    fileId: string;
    url: string;
    filePath: string;
    size: number;
    mime?: string;
}

interface VideoMetadata {
    duration?: number;
}

/** Delete an uploaded file. Never throws: a failed cleanup must not hide the real error. */
export async function deleteImagekitFile(fileId: string) {
    try {
        await imagekit(encodeURIComponent(fileId), { method: "DELETE" });
    } catch (error) {
        console.error(`Couldn't delete ImageKit file ${fileId}:`, error);
    }
}

const stripQuery = (url: string) => url.split("?")[0];

/** A 400 the upload page recognises (details.field === "video") as "this file can't be used". */
const rejected = (reason: string) => new ApiError(400, reason, { field: "video" });

/**
 * Check the uploaded file against the limits in lib/media.ts. If it breaks one, delete it from
 * ImageKit (so rejected uploads don't use storage) and throw a 400 with the reason.
 */
export async function verifyUploadedVideo(fileId: string, videoUrl: string) {
    const details = await imagekit<FileDetails>(`${encodeURIComponent(fileId)}/details`);
    if (!details) throw rejected("Uploaded video not found. Please upload it again.");

    // The URL must be this exact file, so nobody can pair a small file's id with a different video
    if (stripQuery(details.url) !== stripQuery(videoUrl)) throw rejected("Video doesn't match the uploaded file");

    const reject = async (reason: string): Promise<never> => {
        await deleteImagekitFile(fileId);
        throw rejected(reason);
    };

    if (!details.filePath.startsWith(VIDEO_FOLDER)) await reject("Video must be uploaded through PopReels");
    if (!details.mime || !(ALLOWED_VIDEO_MIME as readonly string[]).includes(details.mime)) {
        await reject("Only MP4, MOV and WebM videos are supported");
    }
    if (details.size > VIDEO_MAX_BYTES) {
        await reject(`Video is too large (${formatBytes(details.size)}). The limit is ${formatBytes(VIDEO_MAX_BYTES)}.`);
    }

    const metadata = await imagekit<VideoMetadata>(`${encodeURIComponent(fileId)}/metadata`).catch((error) => {
        // Metadata can lag for a just-finished upload. Size and type are already enforced above.
        console.error(`ImageKit metadata unavailable for ${fileId}:`, error);
        return null;
    });
    if (typeof metadata?.duration === "number" && metadata.duration > VIDEO_MAX_SECONDS + 1) {
        await reject(`Video is too long (${formatDuration(metadata.duration)}). The limit is ${formatDuration(VIDEO_MAX_SECONDS)}.`);
    }
}

/**
 * Check an uploaded profile photo / banner the same way: it must be this exact file, in the
 * profiles folder, an image, and under the size limit. A bad file is deleted and rejected with
 * a 400 whose details.field is `field`.
 */
export async function verifyUploadedImage(fileId: string, url: string, field: "avatar" | "banner") {
    const fail = (reason: string) => new ApiError(400, reason, { field });
    const details = await imagekit<FileDetails>(`${encodeURIComponent(fileId)}/details`);
    if (!details) throw fail("Uploaded image not found. Please upload it again.");
    if (stripQuery(details.url) !== stripQuery(url)) throw fail("Image doesn't match the uploaded file");

    const reject = async (reason: string): Promise<never> => {
        await deleteImagekitFile(fileId);
        throw fail(reason);
    };
    if (!details.filePath.startsWith(PROFILE_FOLDER)) await reject("Image must be uploaded through PopReels");
    if (!details.mime || !(ALLOWED_IMAGE_MIME as readonly string[]).includes(details.mime)) {
        await reject("Only JPG, PNG, WebP and GIF images are supported");
    }
    if (details.size > IMAGE_MAX_BYTES) {
        await reject(`Image is too large (${formatBytes(details.size)}). The limit is ${formatBytes(IMAGE_MAX_BYTES)}.`);
    }
}
