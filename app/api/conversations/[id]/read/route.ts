import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { isValidId, requireUser } from "@/lib/api";
import { loadMembership } from "@/lib/messaging";
import { notifyConversation, notifyUsers } from "@/lib/realtime";
import { EVENTS } from "@/lib/realtime-shared";
import ConversationMember from "@/models/ConversationMember";
import Message from "@/models/Message";

/** POST { messageId } → mark the conversation read up to that message. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const auth = await requireUser();
        if ("error" in auth) return auth.error;
        const { id } = await params;

        const body = await request.json().catch(() => ({}));
        if (!isValidId(body.messageId)) return NextResponse.json({ error: "Invalid message id" }, { status: 400 });

        await connectToDatabase();
        const result = await loadMembership(id, auth.userId);
        if ("error" in result) return result.error;
        if (!(await Message.exists({ _id: body.messageId, conversationId: id }))) {
            return NextResponse.json({ error: "Message not found" }, { status: 404 });
        }

        // Only move the read marker forward (ids are time-ordered)
        await ConversationMember.updateOne(
            {
                conversationId: id,
                userId: auth.userId,
                $or: [{ lastReadMessageId: { $exists: false } }, { lastReadMessageId: null }, { lastReadMessageId: { $lt: body.messageId } }],
            },
            { $set: { lastReadMessageId: body.messageId, lastReadAt: new Date() } }
        );
        await ConversationMember.updateOne({ conversationId: id, userId: auth.userId }, { $set: { unreadCount: 0 } });

        const socketId = typeof body.socketId === "string" ? body.socketId : undefined;
        await Promise.all([
            notifyConversation(id, EVENTS.read, { userId: auth.userId, messageId: body.messageId }, socketId),
            notifyUsers([auth.userId], EVENTS.inboxRead, { conversationId: id }),
        ]);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error marking read:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
