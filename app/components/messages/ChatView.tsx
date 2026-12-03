"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { ArrowLeft, RotateCcw, Send, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { getSocketId, realtimeEnabled, useChannel, usePollingFallback } from "@/lib/realtime-client";
import { conversationChannel, EVENTS, userChannel } from "@/lib/realtime-shared";
import { fresherMember, withPresence, type ChatConversation, type ChatMessage, type PresenceUpdate } from "@/lib/messaging-types";
import { timeAgo } from "@/lib/video";
import { cn } from "@/lib/utils";
import { useInbox } from "./InboxProvider";
import { UserAvatar } from "./UserAvatar";
import { ReelMessageCard } from "./ReelMessageCard";
import { GroupSettings } from "./GroupSettings";

const MAX = 2000;
const TYPING_THROTTLE_MS = 2000;
const TYPING_TIMEOUT_MS = 4000;
const GROUP_GAP_MS = 5 * 60 * 1000; // new sender block after 5 min

const newClientId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;

function lastSeenLabel(online: boolean, lastSeenAt: string | null) {
  if (online) return "Active now";
  if (!lastSeenAt) return "Offline";
  return `Active ${timeAgo(lastSeenAt)}${/^\d/.test(timeAgo(lastSeenAt)) ? " ago" : ""}`;
}

export function ChatView({ conversationId }: { conversationId: string }) {
  const { data: session } = useSession();
  const myId = session?.user?.id ?? "";
  const myUsername = session?.user?.username ?? "";
  const inbox = useInbox();

  const [conversation, setConversation] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState<Record<string, { username: string; until: number }>>({});

  const scrollRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const restoreFrom = useRef<number | null>(null); // scrollHeight before prepending older messages
  const lastTypingSent = useRef(0);
  const lastReadSent = useRef<string | null>(null);

  // ---------- loading ----------
  const loadConversation = useCallback(async () => {
    const res = await fetch(`/api/conversations/${conversationId}`);
    if (res.status === 404) {
      setNotFound(true);
      inbox.remove(conversationId);
      return;
    }
    if (res.ok) setConversation(await res.json());
  }, [conversationId, inbox]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setMessages([]);
    setConversation(null);
    lastReadSent.current = null;
    stickToBottom.current = true;
    Promise.all([loadConversation(), fetch(`/api/conversations/${conversationId}/messages?limit=30`).then((r) => (r.ok ? r.json() : null))])
      .then(([, page]) => {
        if (cancelled || !page) return;
        setMessages(page.items);
        setHasMore(page.hasMore);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  const loadOlder = useCallback(async () => {
    if (loadingOlder || !hasMore || messages.length === 0) return;
    setLoadingOlder(true);
    restoreFrom.current = scrollRef.current?.scrollHeight ?? null;
    try {
      const res = await fetch(`/api/conversations/${conversationId}/messages?limit=30&before=${messages[0]._id}`);
      if (res.ok) {
        const page = await res.json();
        setMessages((m) => [...page.items, ...m]);
        setHasMore(page.hasMore);
      }
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, hasMore, loadingOlder, messages]);

  // Infinite scroll upward
  useEffect(() => {
    const el = topSentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && loadOlder(), { root: scrollRef.current });
    io.observe(el);
    return () => io.disconnect();
  }, [loadOlder]);

  // Keep scroll position sensible: stay pinned to bottom, or keep place after loading older
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (restoreFrom.current !== null) {
      el.scrollTop += el.scrollHeight - restoreFrom.current;
      restoreFrom.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  // ---------- incoming ----------
  const addMessage = useCallback(
    (m: ChatMessage) => {
      setMessages((list) => {
        if (list.some((x) => x._id === m._id)) return list;
        const pending = list.findIndex((x) => x.clientId === m.clientId);
        if (pending >= 0) return list.map((x, i) => (i === pending ? m : x));
        return [...list, m];
      });
      // A message from someone means they're online right now, and have stopped typing
      if (m.senderId !== myId && m.type !== "system") {
        setConversation((c) => (c ? withPresence(c, { userId: m.senderId, online: true, lastSeenAt: m.createdAt }) : c));
      }
      if (m.senderId !== myId) {
        setTyping((t) => {
          if (!(m.senderId in t)) return t;
          const rest = { ...t };
          delete rest[m.senderId];
          return rest;
        });
      }
    },
    [myId]
  );

  const channel = useChannel(conversationChannel(conversationId), {
    [EVENTS.messageNew]: (m: ChatMessage) => addMessage(m),
    [EVENTS.read]: ({ userId, messageId }: { userId: string; messageId: string }) =>
      setConversation((c) => (c ? { ...c, readState: { ...c.readState, [userId]: messageId } } : c)),
    [EVENTS.conversationUpdated]: () => loadConversation(),
    [EVENTS.typing]: ({ userId, username }: { userId: string; username: string }) => {
      if (userId === myId) return;
      setTyping((t) => ({ ...t, [userId]: { username, until: Date.now() + TYPING_TIMEOUT_MS } }));
    },
  });

  // Live "Active now" / "Active 2m ago" in the header (sent on our own user channel; shared with the inbox)
  useChannel(myId ? userChannel(myId) : null, {
    [EVENTS.presence]: (p: PresenceUpdate) => setConversation((c) => (c ? withPresence(c, p) : c)),
  });

  // Coming back to the tab: re-read the header's members (statuses missed while hidden)
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && loadConversation();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [loadConversation]);

  // Re-render every 30s so "Active 3m ago" keeps counting
  const [, setClock] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setClock((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  // Expire typing indicators
  useEffect(() => {
    if (Object.keys(typing).length === 0) return;
    const id = setInterval(() => {
      const now = Date.now();
      setTyping((t) => Object.fromEntries(Object.entries(t).filter(([, v]) => v.until > now)));
    }, 1000);
    return () => clearInterval(id);
  }, [typing]);

  // Polling fallback when Pusher isn't configured
  usePollingFallback(
    async () => {
      const last = [...messages].reverse().find((m) => !m.status);
      const res = await fetch(`/api/conversations/${conversationId}/messages?limit=50${last ? `&after=${last._id}` : ""}`);
      if (res.ok) (await res.json()).items.forEach(addMessage);
      loadConversation();
    },
    3000,
    !loading && !notFound
  );

  // ---------- read receipts ----------
  const lastFromOthers = useMemo(() => [...messages].reverse().find((m) => !m.status && m.senderId !== myId), [messages, myId]);

  useEffect(() => {
    const target = [...messages].reverse().find((m) => !m.status);
    if (!target || target._id === lastReadSent.current || document.visibilityState !== "visible") return;
    const alreadyRead = conversation?.readState[myId] && conversation.readState[myId]! >= target._id;
    if (alreadyRead && !conversation?.unreadCount) return;
    lastReadSent.current = target._id;
    inbox.markReadLocal(conversationId);
    fetch(`/api/conversations/${conversationId}/read`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId: target._id, socketId: getSocketId() }),
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastFromOthers?._id, conversationId, conversation?._id]);

  // ---------- sending ----------
  const send = async (draft: ChatMessage) => {
    try {
      const res = await fetch(`/api/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "text", text: draft.text, clientId: draft.clientId, socketId: getSocketId() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Message not sent");
      addMessage(data);
      inbox.applyMessage(data);
    } catch (err) {
      setMessages((list) => list.map((m) => (m.clientId === draft.clientId ? { ...m, status: "failed" } : m)));
      toast.error(err instanceof Error ? err.message : "Message not sent");
    }
  };

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const body = text.trim();
    if (!body) return;
    const draft: ChatMessage = {
      _id: `pending-${newClientId()}`,
      conversationId,
      senderId: myId,
      senderUsername: myUsername,
      type: "text",
      text: body,
      reel: null,
      clientId: newClientId(),
      createdAt: new Date().toISOString(),
      status: "sending",
    };
    stickToBottom.current = true;
    setMessages((list) => [...list, draft]);
    setText("");
    send(draft);
  };

  const retry = (m: ChatMessage) => {
    setMessages((list) => list.map((x) => (x.clientId === m.clientId ? { ...x, status: "sending" } : x)));
    send(m);
  };

  const onType = (value: string) => {
    setText(value);
    const now = Date.now();
    if (channel && realtimeEnabled && value && now - lastTypingSent.current > TYPING_THROTTLE_MS) {
      lastTypingSent.current = now;
      try {
        channel.trigger(EVENTS.typing, { userId: myId, username: myUsername });
      } catch {
        /* not subscribed yet */
      }
    }
  };

  // ---------- render helpers ----------
  // Members with the freshest known status: our copy or the inbox's (both get live updates), so the
  // header and the inbox list never disagree
  const inboxCopy = inbox.conversations.find((c) => c._id === conversationId);
  const others = useMemo(
    () =>
      (conversation?.members.filter((m) => m._id !== myId) ?? []).map((m) =>
        fresherMember(m, inboxCopy?.members.find((x) => x._id === m._id))
      ),
    [conversation, myId, inboxCopy]
  );
  const dmPartner = conversation?.type === "dm" ? others[0] : undefined;

  // "Seen": the newest of my messages that others have read up to
  const seenInfo = useMemo(() => {
    if (!conversation) return null;
    const mine = [...messages].reverse().find((m) => m.senderId === myId && !m.status && m.type !== "system");
    if (!mine) return null;
    const readers = others.filter((o) => (conversation.readState[o._id] ?? "") >= mine._id);
    if (readers.length === 0) return { id: mine._id, label: "Sent" };
    if (conversation.type === "dm") return { id: mine._id, label: "Seen" };
    return {
      id: mine._id,
      label: readers.length === others.length ? "Seen by everyone" : `Seen by ${readers.map((r) => r.username).slice(0, 3).join(", ")}`,
    };
  }, [conversation, messages, myId, others]);

  const typingNames = Object.values(typing).map((t) => t.username);

  if (notFound) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="font-head text-xl">This chat isn&apos;t available</p>
        <Button asChild variant="outline">
          <Link href="/messages">Back to messages</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <div className="flex items-center gap-3 border-b-2 bg-card px-3 py-3 sm:px-4">
        <Button asChild variant="ghost" size="icon" className="md:hidden" aria-label="Back to messages">
          <Link href="/messages">
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        {conversation ? (
          <>
            <UserAvatar username={conversation.title} src={conversation.avatarUrl} group={conversation.type === "group"} online={dmPartner?.online} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-head text-lg leading-tight">
                {conversation.type === "dm" ? `@${conversation.title}` : conversation.title}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {typingNames.length > 0
                  ? "typing…"
                  : dmPartner
                    ? lastSeenLabel(dmPartner.online, dmPartner.lastSeenAt)
                    : `${conversation.members.length} members`}
              </p>
            </div>
            {conversation.type === "group" && (
              <GroupSettings conversation={conversation} onChanged={loadConversation}>
                <Button variant="outline" size="icon" aria-label="Group settings">
                  <Settings2 />
                </Button>
              </GroupSettings>
            )}
          </>
        ) : (
          <div className="flex items-center gap-3">
            <Skeleton className="size-11 rounded-full" />
            <Skeleton className="h-5 w-32" />
          </div>
        )}
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="bg-dots min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6"
      >
        <div ref={topSentinelRef} className="h-1" />
        {loadingOlder && (
          <div className="flex justify-center py-2">
            <Spinner />
          </div>
        )}
        {loading ? (
          <div className="space-y-4">
            {[40, 60, 30, 50].map((w, i) => (
              <div key={i} className={cn("flex", i % 2 ? "justify-end" : "justify-start")}>
                <Skeleton className="h-10 rounded-lg" style={{ width: `${w}%` }} />
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            {conversation && <UserAvatar username={conversation.title} src={conversation.avatarUrl} group={conversation.type === "group"} className="size-20" px={160} />}
            <p className="font-head text-xl">Say hi 👋</p>
            <p className="text-sm text-muted-foreground">Messages you send will appear here.</p>
          </div>
        ) : (
          <ol className="space-y-1">
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const mine = m.senderId === myId;
              if (m.type === "system") {
                return (
                  <li key={m._id} className="flex justify-center py-2">
                    <span className="rounded-full border-2 bg-card px-3 py-1 text-xs font-medium shadow-sm">{m.text}</span>
                  </li>
                );
              }
              const newBlock =
                !prev || prev.senderId !== m.senderId || prev.type === "system" ||
                new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() > GROUP_GAP_MS;
              return (
                <li key={m.clientId || m._id} className={cn("flex flex-col", mine ? "items-end" : "items-start", newBlock && "pt-3")}>
                  {newBlock && (
                    <span className="mb-1 px-1 text-xs text-muted-foreground">
                      {!mine && conversation?.type === "group" && <span className="font-head text-foreground">@{m.senderUsername} · </span>}
                      {timeAgo(m.createdAt)}
                    </span>
                  )}
                  {m.type === "reel" ? (
                    <div className={cn("space-y-1", m.status && "opacity-60")}>
                      <ReelMessageCard reel={m.reel} />
                      {m.text && <Bubble mine={mine}>{m.text}</Bubble>}
                    </div>
                  ) : (
                    <Bubble mine={mine} pending={m.status === "sending"} failed={m.status === "failed"}>
                      {m.text}
                    </Bubble>
                  )}
                  {m.status === "failed" && (
                    <button onClick={() => retry(m)} className="mt-1 flex items-center gap-1 text-xs font-medium text-destructive hover:underline">
                      <RotateCcw className="size-3" /> Not sent · Tap to retry
                    </button>
                  )}
                  {seenInfo?.id === m._id && <span className="mt-1 px-1 text-xs font-medium text-muted-foreground">{seenInfo.label}</span>}
                </li>
              );
            })}
          </ol>
        )}
        {typingNames.length > 0 && (
          <div className="flex items-center gap-2 pt-3">
            <span className="flex gap-1 rounded-2xl rounded-bl-sm border-2 bg-card px-3.5 py-3 shadow-sm">
              {[0, 0.15, 0.3].map((d) => (
                <span key={d} className="size-1.5 animate-bounce rounded-full bg-foreground" style={{ animationDelay: `${d}s` }} />
              ))}
            </span>
            {conversation?.type === "group" && <span className="text-xs text-muted-foreground">{typingNames.join(", ")}</span>}
          </div>
        )}
      </div>

      {/* Composer */}
      <form onSubmit={submit} className="flex items-end gap-2 border-t-2 bg-card p-3">
        <Textarea
          value={text}
          onChange={(e) => onType(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          maxLength={MAX}
          rows={1}
          placeholder="Message…"
          aria-label="Write a message"
          className="max-h-32 min-h-11 resize-none text-base"
        />
        <Button type="submit" size="icon-lg" disabled={!text.trim() || loading} aria-label="Send message">
          <Send />
        </Button>
      </form>
    </div>
  );
}

function Bubble({ mine, pending, failed, children }: { mine: boolean; pending?: boolean; failed?: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "max-w-[80%] rounded-2xl border-2 px-3.5 py-2 text-[15px] break-words whitespace-pre-wrap shadow-sm sm:max-w-[65%]",
        mine ? "rounded-br-sm bg-primary" : "rounded-bl-sm bg-card",
        pending && "opacity-60",
        failed && "border-destructive bg-pop-pink"
      )}
    >
      {children}
    </div>
  );
}
