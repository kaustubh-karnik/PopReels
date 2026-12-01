import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { currentUserId, requireId, route } from "@/lib/api";
import { toggleLike } from "@/lib/services/likes";

type Ctx = { params: Promise<{ id: string }> };

/** POST → toggle the current user's like. Returns { liked, likesCount }. */
export const POST = route<Ctx>(async (_request, { params }) => {
    const userId = await currentUserId();
    const id = requireId((await params).id, "video id");
    await connectToDatabase();
    return NextResponse.json(await toggleLike(id, userId));
});
