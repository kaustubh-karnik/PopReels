import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { escapeRegex, requireUser } from "@/lib/api";
import User from "@/models/User";

/** GET ?q=ab → up to 10 users whose username starts with "ab" (excluding you). Never returns emails. */
export async function GET(request: NextRequest) {
    try {
        const auth = await requireUser();
        if ("error" in auth) return auth.error;

        const q = (request.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase().replace(/^@/, "");
        if (!q) return NextResponse.json([]);

        await connectToDatabase();
        // Anchored prefix regex on a lowercase field can use the unique username index
        const users = await User.find(
            { username: { $regex: `^${escapeRegex(q)}` }, _id: { $ne: auth.userId } },
            { username: 1, avatarUrl: 1, lastSeenAt: 1, online: 1 }
        )
            .sort({ username: 1 })
            .limit(10)
            .lean<{ _id: unknown; username: string; avatarUrl?: string; lastSeenAt?: Date; online?: boolean }[]>();

        return NextResponse.json(users.map((u) => ({ _id: String(u._id), username: u.username, avatarUrl: u.avatarUrl ?? null, online: !!u.online, lastSeenAt: u.lastSeenAt ?? null })));
    } catch (error) {
        console.error("Error searching users:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
