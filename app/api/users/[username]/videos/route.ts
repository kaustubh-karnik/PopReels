import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { ApiError, currentUserId, parseQuery, route } from "@/lib/api";
import { pageQuery } from "@/lib/validation";
import { listVideos } from "@/lib/services/videos";
import User from "@/models/User";
import Follow from "@/models/Follow";

type Ctx = { params: Promise<{ username: string }> };

/**
 * GET /api/users/<username>/videos?cursor=&limit=
 * → { user: { _id, username, avatarUrl, bannerUrl, followersCount, followingCount, followedByMe }, stats (first page only), items, nextCursor }
 */
export const GET = route<Ctx>(async (request, { params }) => {
    const viewerId = await currentUserId();
    const username = decodeURIComponent((await params).username).toLowerCase();
    const { cursor, limit } = parseQuery(request, pageQuery);

    await connectToDatabase();
    const user = await User.findOne(
        { username },
        { username: 1, avatarUrl: 1, bannerUrl: 1, followersCount: 1, followingCount: 1, videosCount: 1, likesReceived: 1, commentsReceived: 1 }
    ).lean<{
        _id: unknown;
        username: string;
        avatarUrl?: string;
        bannerUrl?: string;
        followersCount?: number;
        followingCount?: number;
        videosCount?: number;
        likesReceived?: number;
        commentsReceived?: number;
    }>();
    if (!user) throw new ApiError(404, "User not found");
    const userId = String(user._id);

    const [page, followedByMe] = await Promise.all([
        listVideos({ viewerId, cursor, limit, filter: { userId: user._id } }),
        userId === viewerId ? false : Follow.exists({ followerId: viewerId, followingId: user._id }).then(Boolean),
    ]);
    // Stored totals (lib/services/videos.ts keeps them in step), so this is one document read
    // however many reels the user has
    const stats = cursor
        ? undefined
        : {
              videos: Math.max(0, user.videosCount ?? 0),
              likes: Math.max(0, user.likesReceived ?? 0),
              comments: Math.max(0, user.commentsReceived ?? 0),
          };

    const profile = {
        _id: userId,
        username: user.username,
        avatarUrl: user.avatarUrl ?? null,
        bannerUrl: user.bannerUrl ?? null,
        followersCount: Math.max(0, user.followersCount ?? 0),
        followingCount: Math.max(0, user.followingCount ?? 0),
        followedByMe,
    };
    return NextResponse.json({ user: profile, ...(stats && { stats }), ...page });
});
