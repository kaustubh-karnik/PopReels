import Pusher from "pusher";
import { conversationChannel, userChannel } from "./realtime-shared";

/**
 * Server-side realtime (Pusher Channels). This is the only server file that knows about Pusher,
 * so swapping to Ably / self-hosted Socket.IO later only touches this file and realtime-client.ts.
 *
 * When the PUSHER_* env vars are missing, realtime is disabled: every notify is a no-op and the
 * browser falls back to polling, so the app keeps working.
 */
const { PUSHER_APP_ID, PUSHER_SECRET, NEXT_PUBLIC_PUSHER_KEY, NEXT_PUBLIC_PUSHER_CLUSTER } = process.env;

export const realtimeEnabled = Boolean(PUSHER_APP_ID && PUSHER_SECRET && NEXT_PUBLIC_PUSHER_KEY && NEXT_PUBLIC_PUSHER_CLUSTER);

let pusher: Pusher | null = null;

function getPusher() {
  if (!realtimeEnabled) return null;
  pusher ??= new Pusher({
    appId: PUSHER_APP_ID!,
    key: NEXT_PUBLIC_PUSHER_KEY!,
    secret: PUSHER_SECRET!,
    cluster: NEXT_PUBLIC_PUSHER_CLUSTER!,
    useTLS: true,
  });
  return pusher;
}

const MAX_CHANNELS_PER_TRIGGER = 100; // Pusher limit

/** Send an event to several users' private channels. Never throws: realtime is best-effort. */
export async function notifyUsers(userIds: string[], event: string, data: unknown, excludeSocketId?: string) {
  const p = getPusher();
  if (!p || userIds.length === 0) return;
  const channels = [...new Set(userIds)].map(userChannel);
  try {
    for (let i = 0; i < channels.length; i += MAX_CHANNELS_PER_TRIGGER) {
      await p.trigger(channels.slice(i, i + MAX_CHANNELS_PER_TRIGGER), event, data, excludeSocketId ? { socket_id: excludeSocketId } : undefined);
    }
  } catch (error) {
    console.error(`Realtime notifyUsers(${event}) failed:`, error);
  }
}

/** Send an event to everyone with a conversation open. Never throws. */
export async function notifyConversation(conversationId: string, event: string, data: unknown, excludeSocketId?: string) {
  const p = getPusher();
  if (!p) return;
  try {
    await p.trigger(conversationChannel(conversationId), event, data, excludeSocketId ? { socket_id: excludeSocketId } : undefined);
  } catch (error) {
    console.error(`Realtime notifyConversation(${event}) failed:`, error);
  }
}

/** Sign a channel subscription (called by /api/pusher/auth after permission checks). */
export function authorizeChannel(socketId: string, channel: string, presence?: { user_id: string; user_info: Record<string, string> }) {
  const p = getPusher();
  if (!p) return null;
  return presence ? p.authorizeChannel(socketId, channel, presence) : p.authorizeChannel(socketId, channel);
}

/** Verify a Pusher webhook's signature. Returns its events, or null if the signature is invalid. */
export function verifyWebhook(headers: Record<string, string>, rawBody: string) {
  const p = getPusher();
  if (!p) return null;
  const webhook = p.webhook({ headers, rawBody });
  return webhook.isValid() ? webhook.getEvents() : null;
}
