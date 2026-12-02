import Follow from "@/models/Follow";
import User from "@/models/User";
import { ApiError } from "@/lib/api";

/** Ids of everyone `userId` follows (uses the { followerId, followingId } index). */
export async function followingIds(userId: string) {
    return Follow.distinct("followingId", { followerId: userId });
}

/**
 * Toggle whether `followerId` follows `username`. Same pattern as likes: the unique
 * (followerId, followingId) index makes it safe under double-clicks, and the counters
 * only move when a Follow document is actually created or deleted.
 */
export async function toggleFollow(followerId: string, username: string): Promise<{ following: boolean; followersCount: number }> {
    const target = await User.findOne({ username }, { _id: 1 }).lean<{ _id: unknown }>();
    if (!target) throw new ApiError(404, "User not found");
    const followingId = String(target._id);
    if (followingId === followerId) throw new ApiError(400, "You can't follow yourself");

    let following: boolean;
    try {
        await Follow.create({ followerId, followingId });
        following = true;
    } catch (error) {
        if ((error as { code?: number }).code !== 11000) throw error;
        // Already following → unfollow
        const { deletedCount } = await Follow.deleteOne({ followerId, followingId });
        if (deletedCount === 0) {
            // A concurrent request removed it first; report current state
            const user = await User.findById(followingId, { followersCount: 1 }).lean<{ followersCount?: number }>();
            return { following: false, followersCount: Math.max(0, user?.followersCount ?? 0) };
        }
        following = false;
    }

    const delta = following ? 1 : -1;
    const [user] = await Promise.all([
        User.findByIdAndUpdate(followingId, { $inc: { followersCount: delta } }, { new: true, projection: { followersCount: 1 } }).lean<{
            followersCount?: number;
        }>(),
        User.updateOne({ _id: followerId }, { $inc: { followingCount: delta } }),
    ]);
    return { following, followersCount: Math.max(0, user?.followersCount ?? 0) };
}
