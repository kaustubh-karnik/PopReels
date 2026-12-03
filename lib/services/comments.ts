import mongoose from "mongoose";
import Comment from "@/models/Comment";
import User from "@/models/User";
import Video from "@/models/Video";
import { ApiError } from "@/lib/api";
import { bumpAuthorTotal } from "@/lib/services/videos";
import type { ReelComment } from "@/lib/video";

interface CommentDoc {
    _id: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    text: string;
    createdAt: Date;
}

type Author = { username: string; avatarUrl?: string } | null | undefined;

function toClient(c: CommentDoc, author: Author, viewerId: string): ReelComment {
    return {
        _id: c._id.toString(),
        text: c.text,
        createdAt: c.createdAt.toISOString(),
        authorHandle: author?.username ?? "unknown",
        authorAvatarUrl: author?.avatarUrl ?? null,
        isMine: c.userId.toString() === viewerId,
    };
}

/** Newest comments for a video (capped; pagination can be added the same way as videos). */
export async function listComments(videoId: string, viewerId: string, limit = 200): Promise<ReelComment[]> {
    const comments = await Comment.find({ videoId }).sort({ createdAt: -1 }).limit(limit).lean<CommentDoc[]>();
    const users = await User.find({ _id: { $in: [...new Set(comments.map((c) => c.userId.toString()))] } }, { username: 1, avatarUrl: 1 }).lean<
        { _id: mongoose.Types.ObjectId; username: string; avatarUrl?: string }[]
    >();
    const authorById = new Map(users.map((u) => [u._id.toString(), u]));
    return comments.map((c) => toClient(c, authorById.get(c.userId.toString()), viewerId));
}

/** Add a comment and bump the video's denormalised commentsCount. */
export async function addComment(videoId: string, userId: string, text: string): Promise<ReelComment> {
    if (!(await Video.exists({ _id: videoId }))) throw new ApiError(404, "Video not found");
    const comment = await Comment.create({ videoId, userId, text });
    await Promise.all([
        Video.updateOne({ _id: videoId }, { $inc: { commentsCount: 1 } }),
        bumpAuthorTotal(videoId, "commentsReceived", 1),
    ]);
    const me = await User.findById(userId, { username: 1, avatarUrl: 1 }).lean<{ username: string; avatarUrl?: string }>();
    return toClient(comment.toObject() as CommentDoc, me, userId);
}

/** Delete your own comment and decrement the counter. */
export async function deleteComment(videoId: string, commentId: string, userId: string) {
    // Only the comment's author can delete it
    const { deletedCount } = await Comment.deleteOne({ _id: commentId, videoId, userId });
    if (deletedCount === 0) throw new ApiError(404, "Comment not found");
    await Promise.all([
        Video.updateOne({ _id: videoId, commentsCount: { $gt: 0 } }, { $inc: { commentsCount: -1 } }),
        bumpAuthorTotal(videoId, "commentsReceived", -1),
    ]);
}
