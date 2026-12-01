"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useChannel, usePollingFallback } from "@/lib/realtime-client";
import { EVENTS, userChannel } from "@/lib/realtime-shared";

/**
 * Total unread messages for the navbar badge. Refreshes on inbox events, on navigation,
 * and (without Pusher) every 15s.
 *
 * Note: subscribing to the user channel here is also what makes the user "online" — the
 * navbar is on every logged-in page, and Pusher's occupancy webhook fires when it's joined/left.
 */
export function useUnreadCount() {
  const { data: session, status } = useSession();
  const myId = session?.user?.id ?? null;
  const pathname = usePathname();
  const [count, setCount] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(() => {
    if (status !== "authenticated") return;
    fetch("/api/conversations/unread")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setCount(d.count))
      .catch(() => {});
  }, [status]);

  // Debounce bursts of events into one request
  const refreshSoon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(refresh, 400);
  }, [refresh]);

  useEffect(() => {
    refresh();
  }, [refresh, pathname]);

  useChannel(myId ? userChannel(myId) : null, {
    [EVENTS.inboxUpdate]: refreshSoon,
    [EVENTS.inboxRead]: refreshSoon,
    [EVENTS.conversationUpdated]: refreshSoon,
  });

  usePollingFallback(refresh, 15000, status === "authenticated");

  return count;
}
