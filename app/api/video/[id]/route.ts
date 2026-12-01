import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { currentUserId, requireId, route } from "@/lib/api";
import { getVideo } from "@/lib/services/videos";

type Ctx = { params: Promise<{ id: string }> };

/** GET → one reel (used for shared links that point past the first feed page). */
export const GET = route<Ctx>(async (_request, { params }) => {
    const viewerId = await currentUserId();
    const id = requireId((await params).id, "video id");
    await connectToDatabase();
    return NextResponse.json(await getVideo(id, viewerId));
});
