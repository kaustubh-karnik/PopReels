import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { currentUserId, parseBody, requireId, route } from "@/lib/api";
import { createCommentSchema } from "@/lib/validation";
import { addComment, deleteComment, listComments } from "@/lib/services/comments";

type Ctx = { params: Promise<{ id: string }> };

/** GET → the video's comments, newest first. */
export const GET = route<Ctx>(async (_request, { params }) => {
    const userId = await currentUserId();
    const videoId = requireId((await params).id, "video id");
    await connectToDatabase();
    return NextResponse.json(await listComments(videoId, userId));
});

/** POST { text } → add a comment as the logged-in user. */
export const POST = route<Ctx>(async (request, { params }) => {
    const userId = await currentUserId();
    const videoId = requireId((await params).id, "video id");
    const { text } = await parseBody(request, createCommentSchema);
    await connectToDatabase();
    return NextResponse.json(await addComment(videoId, userId, text), { status: 201 });
});

/** DELETE ?commentId=… → delete one of your own comments. */
export const DELETE = route<Ctx>(async (request, { params }) => {
    const userId = await currentUserId();
    const videoId = requireId((await params).id, "video id");
    const commentId = requireId(request.nextUrl.searchParams.get("commentId") ?? "", "comment id");
    await connectToDatabase();
    await deleteComment(videoId, commentId, userId);
    return NextResponse.json({ success: true });
});
