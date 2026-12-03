import { z } from "zod";
import { COMMENT_MAX_LENGTH } from "@/models/Comment";
import { USERNAME_PATTERN } from "@/models/User";

export const registerSchema = z.object({
    email: z.string({ error: "Email is required" }).trim().toLowerCase().email("Enter a valid email address").max(254),
    username: z
        .string({ error: "Username is required" })
        .trim()
        .toLowerCase()
        .regex(USERNAME_PATTERN, "Username must be 3–20 characters: letters, numbers, _ or ."),
    password: z.string({ error: "Password is required" }).min(6, "Password must be at least 6 characters long").max(128, "Password is too long"),
});

/** Request schemas shared by API routes. */

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");

/** ?cursor=…&limit=… for paginated lists. */
export const pageQuery = z.object({
    cursor: z.string().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(30).default(10),
});

/** GET /api/video: "foryou" is everyone's reels, "following" only people the viewer follows. */
export const feedQuery = pageQuery.extend({
    feed: z.enum(["foryou", "following"]).default("foryou"),
});

const IMAGEKIT_ENDPOINT = (process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT ?? "").trim().replace(/\/$/, "");

/** Media must live in our ImageKit account, so nobody can post arbitrary external URLs. */
const imagekitUrl = z
    .string()
    .url("Invalid URL")
    .refine((u) => !IMAGEKIT_ENDPOINT || u.startsWith(IMAGEKIT_ENDPOINT + "/"), "Media must be uploaded to PopReels");

export const createVideoSchema = z.object({
    title: z.string({ error: "Title is required" }).trim().min(1, "Title is required").max(100, "Title must be 100 characters or less"),
    description: z
        .string({ error: "Description is required" })
        .trim()
        .min(1, "Description is required")
        .max(500, "Description must be 500 characters or less"),
    fileId: z.string({ error: "Upload id is required" }).trim().min(1, "Upload id is required").max(64),
    videoUrl: imagekitUrl,
    thumbnailUrl: imagekitUrl,
    controls: z.boolean().optional(),
    transformation: z.object({ quality: z.number().int().min(1).max(100).optional() }).partial().optional(),
});

export const createCommentSchema = z.object({
    text: z
        .string({ error: "Comment can't be empty" })
        .trim()
        .min(1, "Comment can't be empty")
        .max(COMMENT_MAX_LENGTH, `Comment must be ${COMMENT_MAX_LENGTH} characters or less`),
});

/** An uploaded profile image: { fileId, url }, or null to remove it. */
const profileImage = z.object({ fileId: z.string().trim().min(1).max(64), url: imagekitUrl }).nullable();

/** PATCH /api/profile: every field optional, only the ones sent change. */
export const updateProfileSchema = z.object({
    username: registerSchema.shape.username.optional(),
    avatar: profileImage.optional(),
    banner: profileImage.optional(),
});
