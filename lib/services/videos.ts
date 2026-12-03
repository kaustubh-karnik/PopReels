import mongoose from "mongoose";
import Video, { type IVideo } from "@/models/Video";
import Like from "@/models/Like";
import Follow from "@/models/Follow";
import User from "@/models/User";
import { ApiError, toObjectId } from "@/lib/api";
import type { Reel } from "@/lib/video";

type VideoDoc = IVideo & { _id: mongoose.Types.ObjectId; createdAt: Date };

export interface ReelPage {
    items: Reel[];
    nextCursor: string | null;
}

/* ---------------- cursor pagination ----------------
 * Videos are ordered by (createdAt desc, _id desc). The cursor encodes the last item's
 * position, so each page is an index range scan no matter how deep you scroll
 * (unlike skip/offset, which gets slower and can show duplicates as new videos arrive).
 */
function encodeCursor(v: VideoDoc) {
    return Buffer.from(`${v.createdAt.getTime()}_${v._id.toString()}`).toString("base64url");
}

function decodeCursor(cursor: string) {
    const [ms, id] = Buffer.from(cursor, "base64url").toString().split("_");
    const time = Number(ms);
    if (!Number.isFinite(time) || !/^[a-f0-9]{24}$/i.test(id ?? "")) throw new ApiError(400, "Invalid cursor");
    return { createdAt: new Date(time), _id: toObjectId(id) };
}

function afterCursor(cursor?: string) {
    if (!cursor) return {};
    const c = decodeCursor(cursor);
    return { $or: [{ createdAt: { $lt: c.createdAt } }, { createdAt: c.createdAt, _id: { $lt: c._id } }] };
}

/** Attach author info and the viewer's like / follow state to a page of videos. */
async function toReels(docs: VideoDoc[], viewerId: string | null): Promise<Reel[]> {
    if (docs.length === 0) return [];
    const ids = docs.map((d) => d._id);
    const authorIds = [...new Set(docs.map((d) => String(d.userId)))];
    const [authors, liked, follows] = await Promise.all([
        User.find({ _id: { $in: authorIds } }, { username: 1, followersCount: 1, avatarUrl: 1 }).lean<
            { _id: mongoose.Types.ObjectId; username: string; followersCount?: number; avatarUrl?: string }[]
        >(),
        viewerId
            ? Like.find({ userId: viewerId, videoId: { $in: ids } }, { videoId: 1 }).lean<{ videoId: mongoose.Types.ObjectId }[]>()
            : Promise.resolve([]),
        viewerId
            ? Follow.find({ followerId: viewerId, followingId: { $in: authorIds } }, { followingId: 1 }).lean<
                  { followingId: mongoose.Types.ObjectId }[]
              >()
            : Promise.resolve([]),
    ]);
    const authorById = new Map(authors.map((a) => [a._id.toString(), a]));
    const likedSet = new Set(liked.map((l) => l.videoId.toString()));
    const followingSet = new Set(follows.map((f) => f.followingId.toString()));

    return docs.map((d) => ({
        _id: d._id.toString(),
        userId: d.userId?.toString(),
        title: d.title,
        description: d.description ?? "",
        videoUrl: d.videoUrl,
        thumbnailUrl: d.thumbnailUrl,
        createdAt: d.createdAt.toISOString(),
        authorHandle: authorById.get(String(d.userId))?.username ?? "unknown",
        authorAvatarUrl: authorById.get(String(d.userId))?.avatarUrl ?? null,
        authorFollowersCount: Math.max(0, authorById.get(String(d.userId))?.followersCount ?? 0),
        followingAuthor: followingSet.has(String(d.userId)),
        likesCount: d.likesCount ?? 0,
        likedByMe: likedSet.has(d._id.toString()),
        commentsCount: d.commentsCount ?? 0,
        sharesCount: d.shares ?? 0,
    }));
}

const LIST_FIELDS = {
    userId: 1, title: 1, description: 1, videoUrl: 1, thumbnailUrl: 1, createdAt: 1, likesCount: 1, commentsCount: 1, shares: 1,
};

/** One page of videos, newest first. `filter` narrows it (e.g. to one user). */
export async function listVideos(opts: {
    viewerId: string | null;
    cursor?: string;
    limit: number;
    filter?: Record<string, unknown>;
}): Promise<ReelPage> {
    const docs = await Video.find({ ...opts.filter, ...afterCursor(opts.cursor) }, LIST_FIELDS)
        .sort({ createdAt: -1, _id: -1 })
        .limit(opts.limit + 1)
        .lean<VideoDoc[]>();
    const page = docs.slice(0, opts.limit);
    return {
        items: await toReels(page, opts.viewerId),
        nextCursor: docs.length > opts.limit ? encodeCursor(page[page.length - 1]) : null,
    };
}

export async function getVideo(id: string, viewerId: string | null): Promise<Reel> {
    const doc = await Video.findById(id, LIST_FIELDS).lean<VideoDoc>();
    if (!doc) throw new ApiError(404, "Video not found");
    return (await toReels([doc], viewerId))[0];
}

export async function createVideo(
    userId: string,
    input: {
        title: string;
        description: string;
        fileId: string;
        videoUrl: string;
        thumbnailUrl: string;
        controls?: boolean;
        quality?: number;
    }
) {
    const video = await Video.create({
        title: input.title,
        description: input.description,
        fileId: input.fileId,
        videoUrl: input.videoUrl,
        thumbnailUrl: input.thumbnailUrl,
        userId, // always the logged-in user, never from the request body
        controls: input.controls ?? true,
        transformation: { height: 1920, width: 1080, quality: input.quality ?? 80 },
    });
    await User.updateOne({ _id: userId }, { $inc: { videosCount: 1 } });
    return video;
}

/** Count a share. Returns the new total. */
export async function recordShare(videoId: string) {
    const updated = await Video.findByIdAndUpdate(videoId, { $inc: { shares: 1 } }, { new: true, projection: { shares: 1 } }).lean<{
        shares?: number;
    }>();
    if (!updated) throw new ApiError(404, "Video not found");
    return updated.shares ?? 0;
}

/** Bump the video author's profile totals (likesReceived / commentsReceived) alongside a video counter. */
export async function bumpAuthorTotal(videoId: string, field: "likesReceived" | "commentsReceived", delta: 1 | -1) {
    const video = await Video.findById(videoId, { userId: 1 }).lean<{ userId?: mongoose.Types.ObjectId }>();
    if (!video?.userId) return;
    // Never let a total go below zero (e.g. counts from before the totals existed and weren't backfilled)
    const filter = delta < 0 ? { _id: video.userId, [field]: { $gt: 0 } } : { _id: video.userId };
    await User.updateOne(filter, { $inc: { [field]: delta } });
}
