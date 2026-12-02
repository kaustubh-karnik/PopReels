import Like from "@/models/Like";
import Video from "@/models/Video";
import { ApiError } from "@/lib/api";
import { bumpAuthorTotal } from "@/lib/services/videos";

/**
 * Toggle a like. The unique (videoId, userId) index makes this safe under double-clicks and
 * concurrent requests: the counter only moves when a Like document is actually created/deleted.
 */
export async function toggleLike(videoId: string, userId: string): Promise<{ liked: boolean; likesCount: number }> {
    if (!(await Video.exists({ _id: videoId }))) throw new ApiError(404, "Video not found");

    let liked: boolean;
    try {
        await Like.create({ videoId, userId });
        liked = true;
    } catch (error) {
        if ((error as { code?: number }).code !== 11000) throw error;
        // Already liked → unlike
        const { deletedCount } = await Like.deleteOne({ videoId, userId });
        if (deletedCount === 0) {
            // Someone else's request removed it in between; report current state
            const video = await Video.findById(videoId, { likesCount: 1 }).lean<{ likesCount?: number }>();
            return { liked: false, likesCount: video?.likesCount ?? 0 };
        }
        liked = false;
    }

    const [video] = await Promise.all([
        Video.findByIdAndUpdate(videoId, { $inc: { likesCount: liked ? 1 : -1 } }, { new: true, projection: { likesCount: 1 } }).lean<{
            likesCount?: number;
        }>(),
        bumpAuthorTotal(videoId, "likesReceived", liked ? 1 : -1),
    ]);
    return { liked, likesCount: Math.max(0, video?.likesCount ?? 0) };
}
