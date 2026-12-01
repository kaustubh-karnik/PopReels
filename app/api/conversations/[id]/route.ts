import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { isValidId, requireUser } from "@/lib/api";
import {
    addMemberRows,
    broadcastConversation,
    loadMembership,
    serializeConversation,
    systemMessage,
    type ConversationDoc,
} from "@/lib/messaging";
import Conversation, { GROUP_NAME_MAX, MAX_GROUP_MEMBERS } from "@/models/Conversation";
import ConversationMember from "@/models/ConversationMember";
import User from "@/models/User";

type Params = { params: Promise<{ id: string }> };

/** GET → conversation details (members, read state) for the chat header. */
export async function GET(_request: NextRequest, { params }: Params) {
    try {
        const auth = await requireUser();
        if ("error" in auth) return auth.error;
        const { id } = await params;

        await connectToDatabase();
        const result = await loadMembership(id, auth.userId);
        if ("error" in result) return result.error;
        return NextResponse.json(await serializeConversation(result.conversation, auth.userId));
    } catch (error) {
        console.error("Error loading conversation:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

/**
 * PATCH (groups only) { name?, addMemberIds?, removeMemberIds? }
 * Any member can rename or add people; only the group's creator can remove people.
 */
export async function PATCH(request: NextRequest, { params }: Params) {
    try {
        const auth = await requireUser();
        if ("error" in auth) return auth.error;
        const me = auth.userId;
        const { id } = await params;

        await connectToDatabase();
        const result = await loadMembership(id, me);
        if ("error" in result) return result.error;
        const conv = result.conversation;
        if (conv.type !== "group") return NextResponse.json({ error: "Only group chats can be edited" }, { status: 400 });

        const body = await request.json().catch(() => ({}));
        const memberIds = conv.members.map(String);
        const add = [...new Set((Array.isArray(body.addMemberIds) ? body.addMemberIds : []).filter(isValidId))].filter(
            (uid) => !memberIds.includes(uid as string)
        ) as string[];
        const remove = [...new Set((Array.isArray(body.removeMemberIds) ? body.removeMemberIds : []).filter(isValidId))].filter(
            (uid) => memberIds.includes(uid as string) && uid !== me
        ) as string[];

        if (remove.length && conv.createdBy.toString() !== me) {
            return NextResponse.json({ error: "Only the group's creator can remove people" }, { status: 403 });
        }
        if (memberIds.length + add.length - remove.length > MAX_GROUP_MEMBERS) {
            return NextResponse.json({ error: `Groups can have at most ${MAX_GROUP_MEMBERS} people` }, { status: 400 });
        }
        if (add.length && (await User.countDocuments({ _id: { $in: add } })) !== add.length) {
            return NextResponse.json({ error: "Some users don't exist" }, { status: 400 });
        }

        const actor = (await User.findById(me, { username: 1 }).lean<{ username: string }>())?.username ?? "someone";
        const names = async (ids: string[]) =>
            (await User.find({ _id: { $in: ids } }, { username: 1 }).lean<{ username: string }[]>()).map((u) => `@${u.username}`).join(", ");

        // Rename
        if (typeof body.name === "string") {
            const name = body.name.trim().slice(0, GROUP_NAME_MAX);
            if (name !== (conv.name ?? "")) {
                await Conversation.updateOne({ _id: conv._id }, name ? { $set: { name } } : { $unset: { name: 1 } });
                await systemMessage(conv, me, name ? `@${actor} renamed the group to "${name}"` : `@${actor} removed the group name`);
            }
        }
        // Add
        if (add.length) {
            await Conversation.updateOne({ _id: conv._id }, { $addToSet: { members: { $each: add } } });
            await addMemberRows(conv._id, add);
            const updated = await Conversation.findById(conv._id).lean<ConversationDoc>();
            await systemMessage(updated!, me, `@${actor} added ${await names(add)}`);
        }
        // Remove
        if (remove.length) {
            const removedNames = await names(remove);
            await Conversation.updateOne({ _id: conv._id }, { $pull: { members: { $in: remove } } });
            await ConversationMember.deleteMany({ conversationId: conv._id, userId: { $in: remove } });
            const updated = await Conversation.findById(conv._id).lean<ConversationDoc>();
            await systemMessage(updated!, me, `@${actor} removed ${removedNames}`);
        }

        await broadcastConversation(id, remove);
        const fresh = await Conversation.findById(conv._id).lean<ConversationDoc>();
        return NextResponse.json(await serializeConversation(fresh!, me));
    } catch (error) {
        console.error("Error updating conversation:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
