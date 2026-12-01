import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireUser } from "@/lib/api";
import { broadcastConversation, loadMembership, systemMessage, type ConversationDoc } from "@/lib/messaging";
import Conversation from "@/models/Conversation";
import ConversationMember from "@/models/ConversationMember";
import User from "@/models/User";

/** DELETE → leave a group chat. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const auth = await requireUser();
        if ("error" in auth) return auth.error;
        const me = auth.userId;
        const { id } = await params;

        await connectToDatabase();
        const result = await loadMembership(id, me);
        if ("error" in result) return result.error;
        if (result.conversation.type !== "group") {
            return NextResponse.json({ error: "You can only leave group chats" }, { status: 400 });
        }

        const username = (await User.findById(me, { username: 1 }).lean<{ username: string }>())?.username ?? "someone";
        await Conversation.updateOne({ _id: id }, { $pull: { members: me } });
        await ConversationMember.deleteOne({ conversationId: id, userId: me });

        const updated = await Conversation.findById(id).lean<ConversationDoc>();
        if (updated && updated.members.length > 0) {
            await systemMessage(updated, me, `@${username} left the group`);
        }
        await broadcastConversation(id, [me]);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error leaving conversation:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
