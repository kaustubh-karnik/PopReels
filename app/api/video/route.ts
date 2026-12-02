import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { currentUserId, optionalUserId, parseBody, parseQuery, route } from "@/lib/api";
import { createVideoSchema, feedQuery } from "@/lib/validation";
import { createVideo, listVideos } from "@/lib/services/videos";
import { followingIds } from "@/lib/services/follows";
import { verifyUploadedVideo } from "@/lib/services/media";

/**
 * GET ?feed=foryou|following&cursor=&limit=10 → { items, nextCursor }
 * "foryou" is public (likedByMe only when logged in); "following" needs a login.
 */
export const GET = route(async (request) => {
    const { feed, cursor, limit } = parseQuery(request, feedQuery);
    const viewerId = feed === "following" ? await currentUserId() : await optionalUserId();
    await connectToDatabase();
    if (feed === "following") {
        const ids = await followingIds(viewerId!);
        if (ids.length === 0) return NextResponse.json({ items: [], nextCursor: null });
        return NextResponse.json(await listVideos({ viewerId, cursor, limit, filter: { userId: { $in: ids } } }));
    }
    return NextResponse.json(await listVideos({ viewerId, cursor, limit }));
});

/**
 * POST { title, description, fileId, videoUrl, thumbnailUrl, controls?, transformation? } → create a video.
 * The uploaded file is checked against the upload limits first (and deleted from ImageKit if it fails).
 */
export const POST = route(async (request) => {
    const userId = await currentUserId();
    const body = await parseBody(request, createVideoSchema);
    await verifyUploadedVideo(body.fileId, body.videoUrl);
    await connectToDatabase();
    const video = await createVideo(userId, { ...body, quality: body.transformation?.quality });
    return NextResponse.json({ success: true, message: "Video saved successfully", video }, { status: 201 });
});
