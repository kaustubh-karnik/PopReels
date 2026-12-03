/** Shapes returned by the messaging API (shared by server and browser). */

export interface ChatUser {
  _id: string;
  username: string;
  avatarUrl: string | null;
  online: boolean;
  lastSeenAt: string | null;
}

/** Payload of the user:presence event (sent when someone's online status changes). */
export interface PresenceUpdate {
  userId: string;
  online: boolean;
  lastSeenAt: string;
}

/** Apply a presence update to a conversation's member list (returns the same object if it isn't affected). */
export function withPresence(conversation: ChatConversation, p: PresenceUpdate): ChatConversation {
  if (!conversation.members.some((m) => m._id === p.userId)) return conversation;
  return {
    ...conversation,
    members: conversation.members.map((m) => (m._id === p.userId ? { ...m, online: p.online, lastSeenAt: p.lastSeenAt } : m)),
  };
}

/** Of two copies of the same member, the one with the newer lastSeenAt (ties: `a`). */
export function fresherMember(a: ChatUser, b: ChatUser | undefined): ChatUser {
  if (!b) return a;
  return (b.lastSeenAt ?? "") > (a.lastSeenAt ?? "") ? b : a;
}

export interface ChatReel {
  _id: string;
  title: string;
  videoUrl: string;
  authorHandle: string;
}

export interface ChatMessage {
  _id: string;
  conversationId: string;
  senderId: string;
  senderUsername: string;
  type: "text" | "reel" | "system";
  text: string;
  /** null when the shared reel was deleted */
  reel: ChatReel | null;
  clientId: string;
  createdAt: string;
  /** client-only: optimistic message state */
  status?: "sending" | "failed";
}

export interface ChatConversation {
  _id: string;
  type: "dm" | "group";
  /** Group name, or the other person's username for DMs */
  title: string;
  /** The other person's profile photo for DMs (groups have none) */
  avatarUrl: string | null;
  name: string | null;
  createdBy: string;
  members: ChatUser[];
  lastMessage: { text: string; type: string; senderId: string; at: string } | null;
  unreadCount: number;
  updatedAt: string;
  /** userId -> last message id they've read (for "Seen" receipts) */
  readState: Record<string, string | null>;
}

/** Preview text for the inbox. */
export function previewText(type: string, text: string) {
  if (type === "reel") return "🎬 Shared a reel";
  return text;
}
