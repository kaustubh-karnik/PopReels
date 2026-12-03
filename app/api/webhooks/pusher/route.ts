import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { notifyUsers, realtimeEnabled, verifyWebhook } from "@/lib/realtime";
import { EVENTS } from "@/lib/realtime-shared";
import type { PresenceUpdate } from "@/lib/messaging-types";
import Conversation from "@/models/Conversation";
import User from "@/models/User";

/**
 * Pusher webhook (configure in the Pusher dashboard → Webhooks → "Channel existence").
 *
 * Each logged-in tab subscribes to its user's private-user-<id> channel, so:
 *   channel_occupied → the user just opened PopReels  → online
 *   channel_vacated  → their last tab closed           → offline, lastSeenAt = now
 *
 * Each change is pushed (user:presence) to everyone who shares a conversation with that user,
 * so open inboxes and chats update their "online" dot without a reload.
 *
 * Public route (no session); authenticity is proven by Pusher's HMAC signature.
 */
export async function POST(request: NextRequest) {
    if (!realtimeEnabled) return NextResponse.json({ error: "Realtime is not configured" }, { status: 503 });

    const rawBody = await request.text();
    const headers = Object.fromEntries(request.headers.entries());
    const events = verifyWebhook(headers, rawBody);
    if (!events) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

    try {
        await connectToDatabase();
        for (const event of events as { name: string; channel?: string }[]) {
            const match = event.channel?.match(/^private-user-([a-f0-9]{24})$/i);
            if (!match) continue;
            const userId = match[1];
            if (event.name !== "channel_occupied" && event.name !== "channel_vacated") continue;
            const online = event.name === "channel_occupied";
            const lastSeenAt = new Date();
            await User.updateOne({ _id: userId }, { $set: { online, lastSeenAt } });
            await broadcastPresence({ userId, online, lastSeenAt: lastSeenAt.toISOString() });
        }
        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error("Error handling Pusher webhook:", error);
        // 5xx makes Pusher retry later
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

/** Tell everyone who shares a chat with this user (their inbox / open chat shows the dot). */
async function broadcastPresence(update: PresenceUpdate) {
    const memberIds = await Conversation.distinct("members", { members: update.userId });
    const others = memberIds.map(String).filter((id) => id !== update.userId);
    await notifyUsers(others, EVENTS.presence, update);
}
