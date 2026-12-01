import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { isValidId, requireUser } from "@/lib/api";
import { hydrateMessages, loadMembership, sendMessage, type MessageDoc } from "@/lib/messaging";
import { allowMessage } from "@/lib/ratelimit";
import Message, { MESSAGE_MAX_LENGTH } from "@/models/Message";
import Video from "@/models/Video";

type Params = { params: Promise<{ id: string }> };

/** GET ?before=<messageId>&limit=30 → { items (oldest→newest), hasMore } */
export async function GET(request: NextRequest, { params }: Params) {
    try {
        const auth = await requireUser();
        if ("error" in auth) return auth.error;
        const { id } = await params;

        await connectToDatabase();
        const result = await loadMembership(id, auth.userId);
        if ("error" in result) return result.error;

        const sp = request.nextUrl.searchParams;
        const limit = Math.min(Math.max(Number(sp.get("limit")) || 30, 1), 100);
        const before = sp.get("before");
        const after = sp.get("after"); // polling fallback: only newer messages

        const filter: Record<string, unknown> = { conversationId: id };
        if (isValidId(before)) filter._id = { $lt: before };
        else if (isValidId(after)) filter._id = { $gt: after };

        const docs = await Message.find(filter)
            .sort({ _id: isValidId(after) ? 1 : -1 })
            .limit(limit + 1)
            .lean<MessageDoc[]>();
        const hasMore = docs.length > limit;
        const page = docs.slice(0, limit);
        if (!isValidId(after)) page.reverse();

        return NextResponse.json({ items: await hydrateMessages(page), hasMore });
    } catch (error) {
        console.error("Error loading messages:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

/** POST { type: "text"|"reel", text?, reelId?, clientId, socketId? } */
export async function POST(request: NextRequest, { params }: Params) {
    try {
        const auth = await requireUser();
        if ("error" in auth) return auth.error;
        const { id } = await params;

        if (!(await allowMessage(auth.userId))) {
            return NextResponse.json({ error: "You're sending messages too fast. Slow down a little." }, { status: 429 });
        }

        const body = await request.json().catch(() => ({}));
        const type = body.type === "reel" ? "reel" : "text";
        const clientId = typeof body.clientId === "string" ? body.clientId.slice(0, 64) : "";
        const socketId = typeof body.socketId === "string" ? body.socketId : undefined;
        const text = typeof body.text === "string" ? body.text.trim() : "";

        if (!clientId) return NextResponse.json({ error: "Missing clientId" }, { status: 400 });
        if (type === "text") {
            if (!text) return NextResponse.json({ error: "Message can't be empty" }, { status: 400 });
            if (text.length > MESSAGE_MAX_LENGTH) {
                return NextResponse.json({ error: `Messages must be ${MESSAGE_MAX_LENGTH} characters or less` }, { status: 400 });
            }
        }
        if (type === "reel" && !isValidId(body.reelId)) {
            return NextResponse.json({ error: "Invalid reel" }, { status: 400 });
        }

        await connectToDatabase();
        const result = await loadMembership(id, auth.userId);
        if ("error" in result) return result.error;

        if (type === "reel" && !(await Video.exists({ _id: body.reelId }))) {
            return NextResponse.json({ error: "That reel no longer exists" }, { status: 404 });
        }

        const { message, duplicate } = await sendMessage({
            conversation: result.conversation,
            senderId: auth.userId,
            type,
            text: type === "reel" ? text || undefined : text,
            reelId: type === "reel" ? body.reelId : undefined,
            clientId,
            socketId,
        });
        return NextResponse.json(message, { status: duplicate ? 200 : 201 });
    } catch (error) {
        console.error("Error sending message:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
