"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { useChannel, usePollingFallback } from "@/lib/realtime-client";
import { EVENTS, userChannel } from "@/lib/realtime-shared";
import { withPresence, type ChatConversation, type ChatMessage, type PresenceUpdate } from "@/lib/messaging-types";

interface InboxContextValue {
  conversations: ChatConversation[];
  loading: boolean;
  activeId: string | null;
  refresh: () => Promise<void>;
  /** Insert or replace one conversation (e.g. after creating it or after it changed). */
  upsert: (conversation: ChatConversation) => void;
  remove: (conversationId: string) => void;
  markReadLocal: (conversationId: string) => void;
  /** Reflect a message in the list (preview + move to top) without a refetch. */
  applyMessage: (message: ChatMessage) => void;
}

const InboxContext = createContext<InboxContextValue | null>(null);

export function useInbox() {
  const ctx = useContext(InboxContext);
  if (!ctx) throw new Error("useInbox must be used inside <InboxProvider>");
  return ctx;
}

const byActivity = (a: ChatConversation, b: ChatConversation) =>
  (b.lastMessage?.at ?? b.updatedAt).localeCompare(a.lastMessage?.at ?? a.updatedAt);

/** Holds the inbox for /messages and keeps it live via the user's private channel. */
export function InboxProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const myId = session?.user?.id ?? null;
  const pathname = usePathname();
  const activeId = pathname.startsWith("/messages/") ? pathname.split("/")[2] || null : null;
  const activeRef = useRef(activeId);
  activeRef.current = activeId;

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations?limit=50");
      if (res.ok) {
        const data = await res.json();
        setConversations(data.items);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchOne = useCallback(async (conversationId: string) => {
    const res = await fetch(`/api/conversations/${conversationId}`);
    if (res.status === 404) {
      setConversations((list) => list.filter((c) => c._id !== conversationId));
      return;
    }
    if (res.ok) {
      const conv: ChatConversation = await res.json();
      setConversations((list) => [conv, ...list.filter((c) => c._id !== conv._id)].sort(byActivity));
    }
  }, []);

  useEffect(() => {
    if (myId) refresh();
  }, [myId, refresh]);

  const upsert = useCallback((conv: ChatConversation) => {
    setConversations((list) => [conv, ...list.filter((c) => c._id !== conv._id)].sort(byActivity));
  }, []);

  const remove = useCallback((id: string) => setConversations((list) => list.filter((c) => c._id !== id)), []);

  const markReadLocal = useCallback((id: string) => {
    setConversations((list) => list.map((c) => (c._id === id ? { ...c, unreadCount: 0 } : c)));
  }, []);

  const applyMessage = useCallback(
    (m: ChatMessage) => {
      let known = false;
      setConversations((list) => {
        const next = list.map((c) => {
          if (c._id !== m.conversationId) return c;
          known = true;
          const isOpen = activeRef.current === c._id;
          const fromOther = m.senderId !== myId && m.type !== "system";
          // Someone who just sent a message is clearly online right now
          const live = fromOther ? withPresence(c, { userId: m.senderId, online: true, lastSeenAt: m.createdAt }) : c;
          return {
            ...live,
            lastMessage: { text: m.type === "reel" ? "" : m.text, type: m.type, senderId: m.senderId, at: m.createdAt },
            unreadCount: fromOther && !isOpen ? c.unreadCount + 1 : c.unreadCount,
          };
        });
        return next.sort(byActivity);
      });
      if (!known) fetchOne(m.conversationId);
    },
    [myId, fetchOne]
  );

  useChannel(myId ? userChannel(myId) : null, {
    [EVENTS.inboxUpdate]: ({ message }: { message: ChatMessage }) => applyMessage(message),
    [EVENTS.inboxRead]: ({ conversationId }: { conversationId: string }) => markReadLocal(conversationId),
    [EVENTS.conversationUpdated]: ({ conversationId }: { conversationId: string }) => fetchOne(conversationId),
    [EVENTS.presence]: (p: PresenceUpdate) => setConversations((list) => list.map((c) => withPresence(c, p))),
  });

  usePollingFallback(refresh, 8000, !!myId);

  // Coming back to the tab: re-read the inbox so statuses missed while hidden (or asleep) are fixed
  useEffect(() => {
    if (!myId) return;
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [myId, refresh]);

  return (
    <InboxContext.Provider value={{ conversations, loading, activeId, refresh, upsert, remove, markReadLocal, applyMessage }}>
      {children}
    </InboxContext.Provider>
  );
}
