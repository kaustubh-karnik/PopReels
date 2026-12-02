"use client";

import { Suspense, useEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { TopLoadBar } from "@/components/ui/pop-loader";

const SAFETY_MS = 15_000; // never leave a loading state stuck if a navigation is cancelled

// ---- tiny store: which path is being navigated to (null = idle) ----
let pending: string | null = null;
const listeners = new Set<() => void>();
function setPending(next: string | null) {
  if (next === pending) return;
  pending = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The pathname currently being navigated to, or null. Lets links (e.g. the navbar) show their own loading state. */
export function usePendingPath() {
  return useSyncExternalStore(subscribe, () => pending, () => null);
}

/** Call right before router.push/replace so programmatic navigations show the loading state too. */
export function startNavigationProgress(href = "") {
  setPending(href ? new URL(href, location.href).pathname : location.pathname + "#pending");
}

function clearClickedLinks() {
  document.querySelectorAll("a[data-navigating]").forEach((a) => a.removeAttribute("data-navigating"));
}

/**
 * Starts the loading state the instant an internal link is clicked — before Next.js has fetched
 * (or, in dev, compiled) the next route — and ends it once the URL has changed. The clicked link
 * gets [data-navigating] (styled in globals.css), the navbar highlights its pending tab, and a thin
 * bar runs along the top of the screen.
 */
function Progress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const active = usePendingPath() !== null;

  // New URL rendered → done
  useEffect(() => {
    setPending(null);
    clearClickedLinks();
  }, [pathname, searchParams]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      // Capture phase, i.e. before <Link> calls preventDefault() to do a client-side navigation —
      // so defaultPrevented can't be used to tell "handled" clicks apart here
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || a.hasAttribute("download") || (a.target && a.target !== "_self")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      // Same page (or just a #hash jump): nothing will load
      if (url.pathname === location.pathname && url.search === location.search) return;
      clearClickedLinks();
      a.setAttribute("data-navigating", "");
      setPending(url.pathname);
    };
    const onPopState = () => setPending(location.pathname);

    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState); // back / forward
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => {
      setPending(null);
      clearClickedLinks();
    }, SAFETY_MS);
    return () => clearTimeout(t);
  }, [active]);

  return active ? <TopLoadBar /> : null;
}

export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <Progress />
    </Suspense>
  );
}
