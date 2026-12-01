import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { currentUserId, optionalUserId, parseBody, parseQuery, route } from "@/lib/api";
import { createVideoSchema, pageQuery } from "@/lib/validation";
import { createVideo, listVideos } from "@/lib/services/videos";

/** GET ?cursor=&limit=10 → { items, nextCursor }  (public; likedByMe only when logged in) */
export const GET = route(async (request) => {
    const { cursor, limit } = parseQuery(request, pageQuery);
    await connectToDatabase();
    const viewerId = await optionalUserId();
    return NextResponse.json(await listVideos({ viewerId, cursor, limit }));
});

/** POST { title, description, videoUrl, thumbnailUrl, controls?, transformation? } → create a video */
export const POST = route(async (request) => {
    const userId = await currentUserId();
    const body = await parseBody(request, createVideoSchema);
    await connectToDatabase();
    const video = await createVideo(userId, { ...body, quality: body.transformation?.quality });
    return NextResponse.json({ success: true, message: "Video saved successfully", video }, { status: 201 });
});
