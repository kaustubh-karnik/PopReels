/** Channel and event names shared by the server (lib/realtime.ts) and browser (lib/realtime-client.ts). */

/** Private per-user channel: inbox updates, unread counts. Occupancy webhooks drive online status. */
export const userChannel = (userId: string) => `private-user-${userId}`;

/** Presence channel for an open chat: new messages, read receipts, typing (client events). */
export const conversationChannel = (conversationId: string) => `presence-conversation-${conversationId}`;

export const EVENTS = {
  messageNew: "message:new",
  read: "read",
  conversationUpdated: "conversation:updated",
  inboxUpdate: "inbox:update",
  inboxRead: "inbox:read",
  typing: "client-typing", // client events must start with "client-"
  presence: "user:presence", // someone you share a chat with came online / went offline
} as const;
