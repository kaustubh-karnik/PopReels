"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { ChevronDown, ChevronUp, Clapperboard, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PopLoader } from "@/components/ui/pop-loader";
import { FeedSkeleton } from "./FeedSkeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import type { Reel } from "@/lib/video";
import { cn } from "@/lib/utils";
import { ReelPlayer } from "./ReelPlayer";
import { CommentsSheet } from "./CommentsSheet";

const PAGE_SIZE = 10;

type Feed = "foryou" | "following";
type Page = { items: Reel[]; nextCursor: string | null };

/** Full-height, snap-scrolling vertical video feed (Shorts / TikTok style). Loads PAGE_SIZE reels at a time. */
export function ReelFeed() {
  const { data: session } = useSession();
  const myId = session?.user?.id;
  const searchParams = useSearchParams();
  const startId = searchParams.get("v");

  const [feed, setFeed] = useState<Feed>("foryou");
  const [reels, setReels] = useState<Reel[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true); // browsers only autoplay muted video
  const [commentsFor, setCommentsFor] = useState<string | null>(null);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const likeInFlight = useRef(new Set<string>());
  const followInFlight = useRef(new Set<string>());
  const loadingMore = useRef(false);
  const feedRef = useRef<Feed>("foryou"); // the tab responses must belong to; late responses from the old tab are dropped
  const sharedLoaded = useRef(false);

  // First page of the current tab (+ the shared reel from ?v=<id>, on the first For You load only)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/video?feed=${feed}&limit=${PAGE_SIZE}`);
        if (!res.ok) throw new Error();
        const page: Page = await res.json();
        let items = page.items;
        if (feed === "foryou" && startId && !sharedLoaded.current && !items.some((r) => r._id === startId)) {
          const shared = await fetch(`/api/video/${startId}`).then((r) => (r.ok ? r.json() : null));
          if (shared) items = [shared, ...items];
        }
        sharedLoaded.current = true;
        if (cancelled) return;
        setReels(items);
        setNextCursor(page.nextCursor);
      } catch {
        if (cancelled) return;
        setReels([]);
        toast.error("Couldn't load the feed");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed]);

  const switchFeed = (next: Feed) => {
    if (next === feed) {
      scrollerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    feedRef.current = next;
    loadingMore.current = false;
    itemRefs.current = [];
    setCommentsFor(null);
    setReels(null);
    setNextCursor(null);
    setActiveIndex(0);
    setFeed(next);
  };

  // Infinite scroll: fetch the next page when 3 reels from the end
  useEffect(() => {
    if (!reels || !nextCursor || loadingMore.current || activeIndex < reels.length - 3) return;
    loadingMore.current = true;
    const forFeed = feed;
    fetch(`/api/video?feed=${feed}&limit=${PAGE_SIZE}&cursor=${encodeURIComponent(nextCursor)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((page: Page) => {
        if (forFeed !== feedRef.current) return;
        setReels((list) => {
          const seen = new Set(list?.map((r) => r._id));
          return [...(list ?? []), ...page.items.filter((r) => !seen.has(r._id))];
        });
        setNextCursor(page.nextCursor);
      })
      .catch(() => forFeed === feedRef.current && toast.error("Couldn't load more reels"))
      .finally(() => {
        if (forFeed === feedRef.current) loadingMore.current = false;
      });
  }, [activeIndex, reels, nextCursor, feed]);

  // Track which reel is mostly on screen
  useEffect(() => {
    if (!reels?.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveIndex(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { root: scrollerRef.current, threshold: 0.6 }
    );
    itemRefs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [reels?.length, feed]);

  // Deep link: /home?v=<id> opens at that reel (once, not on every page load)
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current || !reels?.length || !startId) return;
    deepLinked.current = true;
    const i = reels.findIndex((r) => r._id === startId);
    if (i > 0) itemRefs.current[i]?.scrollIntoView({ behavior: "instant" as ScrollBehavior });
  }, [reels, startId]);

  const goTo = useCallback(
    (i: number) => {
      if (!reels) return;
      const target = Math.max(0, Math.min(reels.length - 1, i));
      itemRefs.current[target]?.scrollIntoView({ behavior: "smooth" });
    },
    [reels]
  );

  // Keyboard: ↑/↓ (or k/j) to move, m to mute
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (commentsFor || el.closest("input, textarea, [role=menu]")) return;
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        goTo(activeIndex + 1);
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        goTo(activeIndex - 1);
      } else if (e.key === "m") {
        setMuted((m) => !m);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, goTo, commentsFor]);

  const patch = (id: string, fn: (r: Reel) => Partial<Reel>) =>
    setReels((list) => list && list.map((r) => (r._id === id ? { ...r, ...fn(r) } : r)));

  // Optimistic like toggle, reconciled with the server's count
  const toggleLike = async (id: string) => {
    if (likeInFlight.current.has(id)) return;
    likeInFlight.current.add(id);
    patch(id, (r) => ({ likedByMe: !r.likedByMe, likesCount: r.likesCount + (r.likedByMe ? -1 : 1) }));
    try {
      const res = await fetch(`/api/video/${id}/like`, { method: "POST" });
      if (!res.ok) throw new Error();
      const { liked, likesCount } = await res.json();
      patch(id, () => ({ likedByMe: liked, likesCount }));
    } catch {
      patch(id, (r) => ({ likedByMe: !r.likedByMe, likesCount: r.likesCount + (r.likedByMe ? -1 : 1) }));
      toast.error("Couldn't update like");
    } finally {
      likeInFlight.current.delete(id);
    }
  };

  // Optimistic follow toggle, applied to every reel by that author
  const patchAuthor = (handle: string, fn: (r: Reel) => Partial<Reel>) =>
    setReels((list) => list && list.map((r) => (r.authorHandle === handle ? { ...r, ...fn(r) } : r)));
  const flipFollow = (r: Reel) => ({
    followingAuthor: !r.followingAuthor,
    authorFollowersCount: Math.max(0, r.authorFollowersCount + (r.followingAuthor ? -1 : 1)),
  });

  const toggleFollow = async (handle: string) => {
    if (followInFlight.current.has(handle)) return;
    followInFlight.current.add(handle);
    patchAuthor(handle, flipFollow);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(handle)}/follow`, { method: "POST" });
      if (!res.ok) throw new Error();
      const { following, followersCount } = await res.json();
      patchAuthor(handle, () => ({ followingAuthor: following, authorFollowersCount: followersCount }));
    } catch {
      patchAuthor(handle, flipFollow);
      toast.error("Couldn't update follow");
    } finally {
      followInFlight.current.delete(handle);
    }
  };

  const recordShare = async (id: string) => {
    patch(id, (r) => ({ sharesCount: r.sharesCount + 1 }));
    const res = await fetch(`/api/video/${id}/share`, { method: "POST" }).catch(() => null);
    if (res?.ok) {
      const { sharesCount } = await res.json();
      patch(id, () => ({ sharesCount }));
    }
  };

  const tabs = <FeedTabs feed={feed} onChange={switchFeed} />;

  if (reels === null) {
    return (
      <FeedSkeleton label={feed === "following" ? "Loading Following…" : "Loading reels…"}>{tabs}</FeedSkeleton>
    );
  }

  if (reels.length === 0) {
    const following = feed === "following";
    return (
      <div className="relative flex flex-1 items-center justify-center p-6 pt-20">
        {tabs}
        <Empty className="bg-dots max-w-lg py-16 shadow-lg">
          <EmptyHeader>
            <EmptyMedia className={cn("rounded border-2 p-4 shadow-md", following ? "bg-pop-blue" : "bg-primary")}>
              {following ? <Users className="size-10" /> : <Clapperboard className="size-10" />}
            </EmptyMedia>
            <EmptyTitle className="font-head text-2xl">{following ? "Nothing here yet" : "No reels yet"}</EmptyTitle>
            <EmptyDescription className="text-base">
              {following
                ? "Follow creators from the For You feed and their reels will show up here."
                : "Be the first to drop a clip."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {following ? (
              <Button size="lg" onClick={() => switchFeed("foryou")}>
                Find people to follow
              </Button>
            ) : (
              <Button asChild size="lg">
                <Link href="/upload">Upload a reel</Link>
              </Button>
            )}
          </EmptyContent>
        </Empty>
      </div>
    );
  }

  return (
    <div className="relative min-h-0 flex-1">
      {tabs}
      <div
        ref={scrollerRef}
        className="absolute inset-0 snap-y snap-mandatory overflow-y-scroll overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {reels.map((reel, i) => (
          <section
            key={reel._id}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            data-index={i}
            className="flex h-full snap-start snap-always items-center justify-center md:py-5"
            aria-label={reel.title}
          >
            <ReelPlayer
              reel={reel}
              active={i === activeIndex}
              nearby={Math.abs(i - activeIndex) === 1}
              muted={muted}
              isMine={!!myId && reel.userId === myId}
              onToggleMute={() => setMuted((m) => !m)}
              onLike={toggleLike}
              onComment={setCommentsFor}
              onShared={recordShare}
              onFollow={toggleFollow}
            />
          </section>
        ))}
        {/* Next page on its way (infinite scroll) */}
        {nextCursor && (
          <div className="flex h-28 items-center justify-center">
            <PopLoader label="More reels coming…" />
          </div>
        )}
      </div>

      {/* Desktop up/down navigation */}
      <div className="pointer-events-none absolute top-1/2 right-6 hidden -translate-y-1/2 flex-col items-center gap-3 lg:flex">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon-lg"
              className="pointer-events-auto rounded-full"
              onClick={() => goTo(activeIndex - 1)}
              disabled={activeIndex === 0}
              aria-label="Previous reel"
            >
              <ChevronUp className="size-6" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">Previous (↑)</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon-lg"
              className="pointer-events-auto rounded-full"
              onClick={() => goTo(activeIndex + 1)}
              disabled={activeIndex === reels.length - 1}
              aria-label="Next reel"
            >
              <ChevronDown className="size-6" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">Next (↓)</TooltipContent>
        </Tooltip>
      </div>

      <CommentsSheet
        reel={reels.find((r) => r._id === commentsFor) ?? null}
        onOpenChange={(open) => !open && setCommentsFor(null)}
        onCountChange={(id, delta) => patch(id, (r) => ({ commentsCount: Math.max(0, r.commentsCount + delta) }))}
      />
    </div>
  );
}

/** "For You | Following" switch, floating over the top of the feed. */
function FeedTabs({ feed, onChange }: { feed: Feed; onChange: (feed: Feed) => void }) {
  const tabs: { id: Feed; label: string }[] = [
    { id: "foryou", label: "For You" },
    { id: "following", label: "Following" },
  ];
  return (
    <div
      role="tablist"
      aria-label="Feed"
      className="absolute top-3 left-1/2 z-20 flex -translate-x-1/2 gap-1 rounded-full border-2 bg-card p-1 shadow-md md:top-8"
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={feed === t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            "rounded-full border-2 px-4 py-1 font-head text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary",
            feed === t.id ? "bg-primary" : "border-transparent hover:bg-muted"
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
