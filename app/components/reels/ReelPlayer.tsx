"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Heart, MessageCircle, Play, Plus, Share2, Volume2, VolumeX } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { avatarColor, fallbackToOriginal, formatCount, POSTER_WIDTH, posterFor, timeAgo, type Reel } from "@/lib/video";
import { cn } from "@/lib/utils";
import { ShareMenu } from "./ShareMenu";
import { PopLoader } from "@/components/ui/pop-loader";

interface Props {
  reel: Reel;
  active: boolean; // the reel currently in view: plays, others pause
  nearby: boolean; // within one of the active reel: preload it
  muted: boolean;
  isMine: boolean;
  onToggleMute: () => void;
  onLike: (videoId: string) => void;
  onComment: (videoId: string) => void;
  onShared: (videoId: string) => void;
  onFollow: (handle: string) => void;
}

export function ReelPlayer({ reel, active, nearby, muted, isMine, onToggleMute, onLike, onComment, onShared, onFollow }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(true);
  const [buffering, setBuffering] = useState(true); // no playable frame yet, or stalled waiting for data
  const [progress, setProgress] = useState(0);
  const [burst, setBurst] = useState(0); // increments to replay the double-tap heart animation
  const [expanded, setExpanded] = useState(false);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Play when scrolled into view, pause and rewind when scrolled away
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (active) {
      v.play().catch(() => setPaused(true));
    } else {
      v.pause();
      v.currentTime = 0;
      setExpanded(false);
    }
  }, [active]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  // Single tap = play/pause, double tap = like (TikTok style)
  const handleTap = () => {
    if (clickTimer.current) {
      clearTimeout(clickTimer.current);
      clickTimer.current = null;
      setBurst((b) => b + 1);
      if (!reel.likedByMe) onLike(reel._id);
      return;
    }
    clickTimer.current = setTimeout(() => {
      clickTimer.current = null;
      togglePlay();
    }, 250);
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    v.currentTime = ((e.clientX - rect.left) / rect.width) * v.duration;
  };

  const infoProps = {
    reel,
    isMine,
    expanded,
    onToggleExpanded: () => setExpanded((x) => !x),
    onFollow: () => onFollow(reel.authorHandle),
  };

  return (
    <div className="relative flex h-full w-full items-end justify-center gap-5 md:w-auto">
      {/* Creator info beside the video on wide screens (YouTube Shorts style); positioned off the
          left edge so the video stays centred */}
      <div className="absolute right-full bottom-4 mr-8 hidden w-80 xl:block">
        <ReelInfo {...infoProps} variant="side" />
      </div>

      {/* Video frame */}
      <div className="relative h-full w-full overflow-hidden bg-black md:aspect-[9/16] md:w-auto md:rounded-lg md:border-2 md:shadow-xl">
        <video
          ref={videoRef}
          src={reel.videoUrl}
          poster={posterFor(reel.videoUrl, POSTER_WIDTH.player)}
          muted={muted}
          loop
          playsInline
          preload={active || nearby ? "auto" : "none"}
          onPlay={() => setPaused(false)}
          onPause={() => setPaused(true)}
          onLoadStart={() => setBuffering(true)}
          onWaiting={() => setBuffering(true)}
          onCanPlay={() => setBuffering(false)}
          onPlaying={() => setBuffering(false)}
          onError={(e) => {
            // Keep the loader only if we're retrying with the original file; otherwise stop spinning
            const before = e.currentTarget.src;
            fallbackToOriginal(e);
            setBuffering(e.currentTarget.src !== before);
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (v.duration) setProgress((v.currentTime / v.duration) * 100);
          }}
          onClick={handleTap}
          className="size-full cursor-pointer object-cover"
        />

        {/* Loading / buffering */}
        {active && buffering && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
            <div className="rounded-lg border-2 bg-card px-5 py-3 shadow-md">
              <PopLoader size="sm" label="Loading…" />
            </div>
          </div>
        )}

        {/* Center play indicator */}
        {paused && !(active && buffering) && (
          <button
            onClick={togglePlay}
            className="absolute top-1/2 left-1/2 flex size-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-primary shadow-lg transition hover:scale-105"
            aria-label="Play"
          >
            <Play className="ml-1 size-9 fill-current" />
          </button>
        )}

        {/* Double-tap heart burst */}
        {burst > 0 && (
          <Heart
            key={burst}
            className="pointer-events-none absolute top-1/2 left-1/2 size-28 -translate-x-1/2 -translate-y-1/2 animate-out fill-pop-pink stroke-black stroke-[1.5] fade-out-0 zoom-out-150 duration-700 fill-mode-forwards"
          />
        )}

        {/* Bottom info overlay (phones and tablets; wide screens show it beside the video) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pt-20 pb-5 text-white xl:hidden">
          <div className="pointer-events-auto max-w-[calc(100%-4.5rem)] md:max-w-none">
            <ReelInfo {...infoProps} variant="overlay" />
          </div>
        </div>

        {/* Progress bar (click to seek) */}
        <div onClick={seek} className="absolute inset-x-0 bottom-0 h-1.5 cursor-pointer bg-white/25 hover:h-2.5">
          <div className="h-full bg-primary transition-[width] duration-150" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {/* Action rail: overlaid on mobile, beside the video on desktop */}
      <div className="absolute right-3 bottom-28 z-10 flex flex-col items-center gap-4 md:static md:pb-2">
        {/* Mute lives in the rail so it never sits under the floating For You / Following tabs */}
        <RailButton label={muted ? "Unmute" : "Mute"} onClick={onToggleMute}>
          {muted ? <VolumeX className="size-6" /> : <Volume2 className="size-6" />}
        </RailButton>

        <RailButton
          label={reel.likedByMe ? "Unlike" : "Like"}
          count={reel.likesCount}
          active={reel.likedByMe}
          activeClass="bg-pop-pink"
          onClick={() => onLike(reel._id)}
        >
          <Heart className={cn("size-6", reel.likedByMe && "fill-current")} />
        </RailButton>

        <RailButton label="Comments" count={reel.commentsCount} onClick={() => onComment(reel._id)}>
          <MessageCircle className="size-6" />
        </RailButton>

        <ShareMenu reel={reel} onShared={onShared}>
          <RailButton label="Share" count={reel.sharesCount}>
            <Share2 className="size-6" />
          </RailButton>
        </ShareMenu>
      </div>
    </div>
  );
}

/** Creator row (avatar, @handle, followers, Follow button), then the title and description. */
function ReelInfo({
  reel,
  isMine,
  expanded,
  onToggleExpanded,
  onFollow,
  variant,
}: {
  reel: Reel;
  isMine: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  onFollow: () => void;
  variant: "overlay" | "side";
}) {
  const side = variant === "side";
  const followers = reel.authorFollowersCount;
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-3">
        <Link
          href={`/u/${encodeURIComponent(reel.authorHandle)}`}
          className="group/author flex min-w-0 items-center gap-3 rounded outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label={`View @${reel.authorHandle}'s profile`}
        >
          <Avatar className={cn("shrink-0 transition group-hover/author:scale-105", side ? "size-11" : "size-10 border-white")}>
            <AvatarFallback className={cn("font-head text-black", avatarColor(reel.authorHandle))}>
              {reel.authorHandle.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate font-head text-sm group-hover/author:underline">
              @{reel.authorHandle}
              {isMine && <Badge variant="secondary" className="no-underline">Yours</Badge>}
            </p>
            <p className={cn("truncate text-xs", side ? "text-muted-foreground" : "text-white/75")}>
              {formatCount(followers)} {followers === 1 ? "follower" : "followers"} · {timeAgo(reel.createdAt)}
            </p>
          </div>
        </Link>
        {!isMine && (
          <Button
            size="sm"
            variant={reel.followingAuthor ? "outline" : "default"}
            onClick={onFollow}
            aria-pressed={reel.followingAuthor}
            className={cn("ml-1 shrink-0 rounded-full", !side && reel.followingAuthor && "text-foreground")}
          >
            {reel.followingAuthor ? <Check className="size-4" /> : <Plus className="size-4" strokeWidth={3} />}
            {reel.followingAuthor ? "Following" : "Follow"}
          </Button>
        )}
      </div>

      <h2 className={cn("font-head leading-tight", side ? "text-xl" : "text-lg drop-shadow")}>{reel.title}</h2>

      {reel.description && (
        <button
          onClick={onToggleExpanded}
          className={cn(
            "block text-left text-sm",
            side ? "text-foreground/80" : "text-white/90",
            !expanded && (side ? "line-clamp-3" : "line-clamp-2")
          )}
        >
          {reel.description}
        </button>
      )}
    </div>
  );
}

/** Round neobrutalist action button with a count underneath. Forwards props so it can be a menu trigger. */
function RailButton({
  label,
  count,
  active,
  activeClass,
  children,
  className,
  ...props
}: React.ComponentProps<"button"> & {
  label: string;
  count?: number;
  active?: boolean;
  activeClass?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          aria-label={label}
          aria-pressed={active}
          className={cn("group flex flex-col items-center gap-1 outline-none", className)}
          {...props}
        >
          <span
            className={cn(
              "flex size-12 items-center justify-center rounded-full border-2 bg-card shadow-md transition-all group-hover:-translate-y-0.5 group-hover:shadow-lg group-active:translate-y-0.5 group-active:shadow-none group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-primary",
              active && activeClass
            )}
          >
            {children}
          </span>
          {count !== undefined && (
            <span className="font-head text-xs text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)] md:text-foreground md:drop-shadow-none">
              {formatCount(count)}
            </span>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="left" className="hidden md:inline-flex">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
