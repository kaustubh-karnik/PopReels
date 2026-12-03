import mongoose from "mongoose";
import { NextResponse } from "next/server";
import Conversation, { type IConversation } from "@/models/Conversation";
import ConversationMember from "@/models/ConversationMember";
import Message, { type IMessage } from "@/models/Message";
import User from "@/models/User";
import Video from "@/models/Video";
import { isValidId } from "@/lib/api";
import { notifyConversation, notifyUsers } from "@/lib/realtime";
import { EVENTS } from "@/lib/realtime-shared";
import type { ChatConversation, ChatMessage, ChatReel, ChatUser } from "@/lib/messaging-types";

/** Server-side messaging logic shared by the /api/conversations routes. */

type ConversationDoc = IConversation & { _id: mongoose.Types.ObjectId; createdAt: Date; updatedAt: Date };
type MessageDoc = IMessage & { _id: mongoose.Types.ObjectId; createdAt: Date };

const oid = (id: string | mongoose.Types.ObjectId) => new mongoose.Types.ObjectId(String(id));

/** Load a conversation the user belongs to, or return a ready-made error response. */
export async function loadMembership(conversationId: string, userId: string) {
  if (!isValidId(conversationId)) {
    return { error: NextResponse.json({ error: "Invalid conversation id" }, { status: 400 }) } as const;
  }
  const conversation = await Conversation.findOne({ _id: conversationId, members: userId }).lean<ConversationDoc>();
  if (!conversation) {
    // Same response whether it doesn't exist or you're not a member, so ids can't be probed
    return { error: NextResponse.json({ error: "Conversation not found" }, { status: 404 }) } as const;
  }
  return { conversation } as const;
}

export async function getUsers(ids: (string | mongoose.Types.ObjectId)[]) {
  const users = await User.find({ _id: { $in: ids } }, { username: 1, avatarUrl: 1, online: 1, lastSeenAt: 1 }).lean<
    { _id: mongoose.Types.ObjectId; username: string; avatarUrl?: string; online?: boolean; lastSeenAt?: Date }[]
  >();
  return new Map<string, ChatUser>(
    users.map((u) => [
      u._id.toString(),
      { _id: u._id.toString(), username: u.username, avatarUrl: u.avatarUrl ?? null, online: !!u.online, lastSeenAt: u.lastSeenAt?.toISOString() ?? null },
    ])
  );
}

/** Shape a conversation for one viewer. */
export async function serializeConversation(conv: ConversationDoc, viewerId: string): Promise<ChatConversation> {
  const [users, memberRows] = await Promise.all([
    getUsers(conv.members),
    ConversationMember.find({ conversationId: conv._id }, { userId: 1, unreadCount: 1, lastReadMessageId: 1 }).lean<
      { userId: mongoose.Types.ObjectId; unreadCount: number; lastReadMessageId?: mongoose.Types.ObjectId }[]
    >(),
  ]);
  return serializeWith(conv, viewerId, users, memberRows);
}

function serializeWith(
  conv: ConversationDoc,
  viewerId: string,
  users: Map<string, ChatUser>,
  memberRows: { userId: mongoose.Types.ObjectId; unreadCount: number; lastReadMessageId?: mongoose.Types.ObjectId }[]
): ChatConversation {
  const members = conv.members.map((m) => users.get(m.toString())).filter((u): u is ChatUser => !!u);
  const others = members.filter((m) => m._id !== viewerId);
  const title =
    conv.type === "group"
      ? conv.name || others.map((o) => o.username).slice(0, 3).join(", ") + (others.length > 3 ? ` +${others.length - 3}` : "")
      : others[0]?.username ?? "Deleted user";
  const mine = memberRows.find((r) => r.userId.toString() === viewerId);

  return {
    _id: conv._id.toString(),
    type: conv.type,
    title,
    avatarUrl: conv.type === "dm" ? others[0]?.avatarUrl ?? null : null,
    name: conv.name ?? null,
    createdBy: conv.createdBy.toString(),
    members,
    lastMessage: conv.lastMessage?.at
      ? {
          text: conv.lastMessage.text,
          type: conv.lastMessage.type,
          senderId: conv.lastMessage.senderId.toString(),
          at: conv.lastMessage.at.toISOString(),
        }
      : null,
    unreadCount: mine?.unreadCount ?? 0,
    updatedAt: conv.updatedAt.toISOString(),
    readState: Object.fromEntries(memberRows.map((r) => [r.userId.toString(), r.lastReadMessageId?.toString() ?? null])),
  };
}

/** The viewer's inbox, most recent activity first. */
export async function listInbox(userId: string, before: Date | null, limit: number) {
  const rows = await ConversationMember.find({ userId, ...(before && { activityAt: { $lt: before } }) })
    .sort({ activityAt: -1 })
    .limit(limit)
    .lean<{ conversationId: mongoose.Types.ObjectId; activityAt: Date }[]>();

  const ids = rows.map((r) => r.conversationId);
  const [convs, allMemberRows] = await Promise.all([
    Conversation.find({ _id: { $in: ids } }).lean<ConversationDoc[]>(),
    ConversationMember.find({ conversationId: { $in: ids } }, { conversationId: 1, userId: 1, unreadCount: 1, lastReadMessageId: 1 }).lean<
      { conversationId: mongoose.Types.ObjectId; userId: mongoose.Types.ObjectId; unreadCount: number; lastReadMessageId?: mongoose.Types.ObjectId }[]
    >(),
  ]);
  const users = await getUsers([...new Set(convs.flatMap((c) => c.members.map(String)))]);
  const byId = new Map(convs.map((c) => [c._id.toString(), c]));

  const items = rows
    .map((r) => byId.get(r.conversationId.toString()))
    .filter((c): c is ConversationDoc => !!c)
    .map((c) =>
      serializeWith(
        c,
        userId,
        users,
        allMemberRows.filter((m) => m.conversationId.equals(c._id))
      )
    );

  return { items, nextCursor: rows.length === limit ? rows[rows.length - 1].activityAt.toISOString() : null };
}

/** Turn message documents into API shapes (sender usernames + shared reel previews). */
export async function hydrateMessages(docs: MessageDoc[]): Promise<ChatMessage[]> {
  const reelIds = [...new Set(docs.filter((d) => d.reelId).map((d) => d.reelId!.toString()))];
  const [users, reels] = await Promise.all([
    getUsers([...new Set(docs.map((d) => d.senderId.toString()))]),
    reelIds.length
      ? Video.aggregate<ChatReel & { _id: mongoose.Types.ObjectId }>([
          { $match: { _id: { $in: reelIds.map((id) => oid(id)) } } },
          { $lookup: { from: "users", localField: "userId", foreignField: "_id", as: "author", pipeline: [{ $project: { username: 1 } }] } },
          { $project: { title: 1, videoUrl: 1, authorHandle: { $ifNull: [{ $arrayElemAt: ["$author.username", 0] }, "unknown"] } } },
        ])
      : [],
  ]);
  const reelById = new Map(reels.map((r) => [r._id.toString(), { ...r, _id: r._id.toString() }]));

  return docs.map((d) => ({
    _id: d._id.toString(),
    conversationId: d.conversationId.toString(),
    senderId: d.senderId.toString(),
    senderUsername: users.get(d.senderId.toString())?.username ?? "unknown",
    type: d.type,
    text: d.text ?? "",
    reel: d.reelId ? reelById.get(d.reelId.toString()) ?? null : null,
    clientId: d.clientId,
    createdAt: d.createdAt.toISOString(),
  }));
}

/**
 * Store a message and fan it out. Idempotent per (conversation, clientId): a retried send
 * returns the original message instead of creating a duplicate.
 */
export async function sendMessage(opts: {
  conversation: ConversationDoc;
  senderId: string;
  type: "text" | "reel" | "system";
  text?: string;
  reelId?: string;
  clientId: string;
  socketId?: string;
}) {
  const { conversation, senderId, type, text, reelId, clientId, socketId } = opts;
  const conversationId = conversation._id;

  let doc: MessageDoc;
  try {
    const created = await Message.create({ conversationId, senderId, type, text, reelId, clientId });
    doc = created.toObject() as MessageDoc;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      const existing = await Message.findOne({ conversationId, clientId }).lean<MessageDoc>();
      if (existing) return { message: (await hydrateMessages([existing]))[0], duplicate: true };
    }
    throw error;
  }

  const now = doc.createdAt;
  const preview = type === "reel" ? "" : (text ?? "").slice(0, 140);
  await Promise.all([
    Conversation.updateOne(
      { _id: conversationId },
      { $set: { lastMessage: { text: preview, type, senderId: oid(senderId), at: now } } }
    ),
    // Everyone else: one more unread, conversation bumps to the top of their inbox
    ConversationMember.updateMany(
      { conversationId, userId: { $ne: senderId } },
      { $inc: { unreadCount: type === "system" ? 0 : 1 }, $set: { activityAt: now } }
    ),
    // Sender has obviously read their own message
    ConversationMember.updateOne(
      { conversationId, userId: senderId },
      { $set: { activityAt: now, lastReadAt: now, lastReadMessageId: doc._id, unreadCount: 0 } }
    ),
  ]);

  const [message] = await hydrateMessages([doc]);
  const memberIds = conversation.members.map(String);
  await Promise.all([
    notifyConversation(conversationId.toString(), EVENTS.messageNew, message, socketId),
    notifyUsers(memberIds, EVENTS.inboxUpdate, { conversationId: conversationId.toString(), message }, socketId),
  ]);
  return { message, duplicate: false };
}

/** Post a "system" line like "alice renamed the group". */
export async function systemMessage(conversation: ConversationDoc, actorId: string, text: string) {
  return sendMessage({ conversation, senderId: actorId, type: "system", text, clientId: `sys-${new mongoose.Types.ObjectId()}` });
}

/** Ensure member rows exist for these users (idempotent). */
export async function addMemberRows(conversationId: mongoose.Types.ObjectId, userIds: string[]) {
  if (userIds.length === 0) return;
  await ConversationMember.bulkWrite(
    userIds.map((userId) => ({
      updateOne: {
        filter: { conversationId, userId: oid(userId) },
        update: { $setOnInsert: { conversationId, userId: oid(userId), unreadCount: 0, activityAt: new Date() } },
        upsert: true,
      },
    }))
  );
}

/** Tell members their conversation's details changed (name, members). */
export async function broadcastConversation(conversationId: string, extraUserIds: string[] = []) {
  const conv = await Conversation.findById(conversationId).lean<ConversationDoc>();
  if (!conv) return;
  const users = [...new Set([...conv.members.map(String), ...extraUserIds])];
  await Promise.all([
    notifyConversation(conversationId, EVENTS.conversationUpdated, { conversationId }),
    notifyUsers(users, EVENTS.conversationUpdated, { conversationId }),
  ]);
}

export type { ConversationDoc, MessageDoc };
