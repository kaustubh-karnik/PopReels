/** Shapes returned by the messaging API (shared by server and browser). */

export interface ChatUser {
  _id: string;
  username: string;
  online: boolean;
  lastSeenAt: string | null;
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
