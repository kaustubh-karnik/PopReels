"use client";

import { useEffect, useRef, useState } from "react";
import PusherJS, { type Channel } from "pusher-js";

/**
 * Browser-side realtime. One shared Pusher connection per tab.
 * If NEXT_PUBLIC_PUSHER_KEY isn't set, realtimeEnabled is false and callers poll instead.
 */
const KEY = process.env.NEXT_PUBLIC_PUSHER_KEY;
const CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;

export const realtimeEnabled = Boolean(KEY && CLUSTER);

let client: PusherJS | null = null;

export function getRealtimeClient() {
  if (!realtimeEnabled || typeof window === "undefined") return null;
  client ??= new PusherJS(KEY!, {
    cluster: CLUSTER!,
    channelAuthorization: { endpoint: "/api/pusher/auth", transport: "ajax" },
  });
  return client;
}

/** This tab's connection id, sent with requests so the server doesn't echo our own events back. */
export function getSocketId() {
  return client?.connection.socket_id ?? undefined;
}

type Handlers = Record<string, (data: never) => void>;

// Several components may share a channel (e.g. navbar badge + inbox both use the user channel);
// only really unsubscribe when the last one lets go.
const refCounts = new Map<string, number>();

function acquire(pusher: PusherJS, name: string) {
  refCounts.set(name, (refCounts.get(name) ?? 0) + 1);
  return pusher.channel(name) ?? pusher.subscribe(name);
}

function release(pusher: PusherJS, name: string) {
  const n = (refCounts.get(name) ?? 1) - 1;
  if (n <= 0) {
    refCounts.delete(name);
    pusher.unsubscribe(name);
  } else {
    refCounts.set(name, n);
  }
}

/**
 * Subscribe to a channel while the component is mounted. Handlers can change between renders
 * without resubscribing. Returns the channel (for sending client events like typing).
 */
export function useChannel(name: string | null, handlers: Handlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const [channel, setChannel] = useState<Channel | null>(null);
  const events = Object.keys(handlers).sort().join("|");

  useEffect(() => {
    const pusher = getRealtimeClient();
    if (!pusher || !name) return;
    const ch = acquire(pusher, name);
    const bound = events.split("|").filter(Boolean).map((event) => {
      const fn = (data: never) => handlersRef.current[event]?.(data);
      ch.bind(event, fn);
      return [event, fn] as const;
    });
    setChannel(ch);
    return () => {
      bound.forEach(([event, fn]) => ch.unbind(event, fn));
      release(pusher, name);
      setChannel(null);
    };
  }, [name, events]);

  return channel;
}

/** Run `fn` every `ms` while realtime is disabled (polling fallback). */
export function usePollingFallback(fn: () => void, ms: number, enabled = true) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    if (realtimeEnabled || !enabled) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") fnRef.current();
    }, ms);
    return () => clearInterval(id);
  }, [ms, enabled]);
}
