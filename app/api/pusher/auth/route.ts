import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectToDatabase } from "@/lib/db";
import { authorizeChannel, realtimeEnabled } from "@/lib/realtime";
import { conversationChannel, userChannel } from "@/lib/realtime-shared";
import Conversation from "@/models/Conversation";

/**
 * Pusher calls this (from the browser) before subscribing to a private/presence channel.
 * We only sign subscriptions the logged-in user is allowed to have:
 *   private-user-<me>                 → only your own channel
 *   presence-conversation-<id>        → only conversations you belong to
 */
export async function POST(request: NextRequest) {
    if (!realtimeEnabled) return NextResponse.json({ error: "Realtime is not configured" }, { status: 503 });

    const session = await getServerSession(authOptions);
    const me = session?.user?.id;
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const form = await request.formData();
    const socketId = String(form.get("socket_id") ?? "");
    const channel = String(form.get("channel_name") ?? "");
    if (!socketId || !channel) return NextResponse.json({ error: "Bad request" }, { status: 400 });

    if (channel.startsWith("private-user-")) {
        if (channel !== userChannel(me)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        return NextResponse.json(authorizeChannel(socketId, channel));
    }

    if (channel.startsWith("presence-conversation-")) {
        const conversationId = channel.slice("presence-conversation-".length);
        if (!/^[a-f0-9]{24}$/i.test(conversationId) || channel !== conversationChannel(conversationId)) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
        await connectToDatabase();
        if (!(await Conversation.exists({ _id: conversationId, members: me }))) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
        return NextResponse.json(
            authorizeChannel(socketId, channel, { user_id: me, user_info: { username: session.user.username ?? "" } })
        );
    }

    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
