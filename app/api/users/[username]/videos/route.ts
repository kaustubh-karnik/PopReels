import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { ApiError, currentUserId, parseQuery, route } from "@/lib/api";
import { pageQuery } from "@/lib/validation";
import { listVideos, userVideoStats } from "@/lib/services/videos";
import User from "@/models/User";

type Ctx = { params: Promise<{ username: string }> };

/**
 * GET /api/users/<username>/videos?cursor=&limit=
 * → { user: { _id, username }, stats (first page only), items, nextCursor }
 */
export const GET = route<Ctx>(async (request, { params }) => {
    const viewerId = await currentUserId();
    const username = decodeURIComponent((await params).username).toLowerCase();
    const { cursor, limit } = parseQuery(request, pageQuery);

    await connectToDatabase();
    const user = await User.findOne({ username }, { username: 1 }).lean<{ _id: unknown; username: string }>();
    if (!user) throw new ApiError(404, "User not found");
    const userId = String(user._id);

    const [page, stats] = await Promise.all([
        listVideos({ viewerId, cursor, limit, filter: { userId: user._id } }),
        cursor ? Promise.resolve(undefined) : userVideoStats(userId),
    ]);

    return NextResponse.json({ user: { _id: userId, username: user.username }, ...(stats && { stats }), ...page });
});
