import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { currentUserId, requireId, route } from "@/lib/api";
import { recordShare } from "@/lib/services/videos";

type Ctx = { params: Promise<{ id: string }> };

/** POST → record a share (link copied / sent). Returns { sharesCount }. */
export const POST = route<Ctx>(async (_request, { params }) => {
    await currentUserId();
    const id = requireId((await params).id, "video id");
    await connectToDatabase();
    return NextResponse.json({ sharesCount: await recordShare(id) });
});
