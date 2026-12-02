import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { currentUserId, route } from "@/lib/api";
import { toggleFollow } from "@/lib/services/follows";

type Ctx = { params: Promise<{ username: string }> };

/** POST → toggle whether the current user follows <username>. Returns { following, followersCount }. */
export const POST = route<Ctx>(async (_request, { params }) => {
    const userId = await currentUserId();
    const username = decodeURIComponent((await params).username).toLowerCase();
    await connectToDatabase();
    return NextResponse.json(await toggleFollow(userId, username));
});
