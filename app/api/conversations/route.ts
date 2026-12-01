import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { isValidId, requireUser } from "@/lib/api";
import { addMemberRows, listInbox, serializeConversation, systemMessage, type ConversationDoc } from "@/lib/messaging";
import { notifyUsers } from "@/lib/realtime";
import { EVENTS } from "@/lib/realtime-shared";
import Conversation, { dmKeyFor, GROUP_NAME_MAX, MAX_GROUP_MEMBERS } from "@/models/Conversation";
import User from "@/models/User";

/** GET ?before=<ISO date>&limit=20 → your inbox, most recent first. */
export async function GET(request: NextRequest) {
    try {
        const auth = await requireUser();
        if ("error" in auth) return auth.error;

        const params = request.nextUrl.searchParams;
        const limit = Math.min(Math.max(Number(params.get("limit")) || 20, 1), 50);
        const beforeRaw = params.get("before");
        const before = beforeRaw && !Number.isNaN(Date.parse(beforeRaw)) ? new Date(beforeRaw) : null;

        await connectToDatabase();
        return NextResponse.json(await listInbox(auth.userId, before, limit));
    } catch (error) {
        console.error("Error listing conversations:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

/**
 * POST { memberIds: string[], name?: string }
 * One other person → find-or-create the DM. Several → create a group.
 */
export async function POST(request: NextRequest) {
    try {
        const auth = await requireUser();
        if ("error" in auth) return auth.error;
        const me = auth.userId;

        const body = await request.json().catch(() => ({}));
        const raw: unknown[] = Array.isArray(body.memberIds) ? body.memberIds : [];
        const others = [...new Set(raw.filter(isValidId))].filter((id) => id !== me);
        const name = typeof body.name === "string" ? body.name.trim().slice(0, GROUP_NAME_MAX) : "";

        if (others.length === 0) return NextResponse.json({ error: "Pick at least one person" }, { status: 400 });
        if (others.length + 1 > MAX_GROUP_MEMBERS) {
            return NextResponse.json({ error: `Groups can have at most ${MAX_GROUP_MEMBERS} people` }, { status: 400 });
        }

        await connectToDatabase();
        if ((await User.countDocuments({ _id: { $in: others } })) !== others.length) {
            return NextResponse.json({ error: "Some users don't exist" }, { status: 400 });
        }

        // --- Direct message: one per pair ---
        if (others.length === 1) {
            const dmKey = dmKeyFor(me, others[0]);
            let conv = await Conversation.findOne({ dmKey }).lean<ConversationDoc>();
            let created = false;
            if (!conv) {
                try {
                    conv = (await Conversation.create({ type: "dm", members: [me, others[0]], dmKey, createdBy: me })).toObject() as ConversationDoc;
                    created = true;
                } catch (error) {
                    // Both people started the DM at the same moment: use the one that won
                    if ((error as { code?: number }).code !== 11000) throw error;
                    conv = await Conversation.findOne({ dmKey }).lean<ConversationDoc>();
                }
            }
            if (!conv) throw new Error("DM creation failed");
            await addMemberRows(conv._id, [me, others[0]]);
            if (created) await notifyUsers([me, others[0]], EVENTS.conversationUpdated, { conversationId: conv._id.toString() });
            return NextResponse.json(await serializeConversation(conv, me), { status: created ? 201 : 200 });
        }

        // --- Group ---
        const conv = (await Conversation.create({ type: "group", members: [me, ...others], name: name || undefined, createdBy: me })).toObject() as ConversationDoc;
        await addMemberRows(conv._id, [me, ...others]);
        const creator = await User.findById(me, { username: 1 }).lean<{ username: string }>();
        await systemMessage(conv, me, `@${creator?.username ?? "someone"} created the group`);

        const fresh = await Conversation.findById(conv._id).lean<ConversationDoc>();
        return NextResponse.json(await serializeConversation(fresh!, me), { status: 201 });
    } catch (error) {
        console.error("Error creating conversation:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
