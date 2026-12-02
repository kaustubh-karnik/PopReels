"use client";

import { useState } from "react";
import Link from "next/link";
import { Heart, MessageCircle, Play } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PopLoader } from "@/components/ui/pop-loader";
import { cn } from "@/lib/utils";
import { formatCount, originalVideoUrl, POSTER_WIDTH, posterFor, type Reel } from "@/lib/video";

/** Compact 9:16 thumbnail grid (TikTok profile style). Each tile opens the reel in the feed. */
export function ReelGrid({ reels }: { reels: Reel[] }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
      {reels.map((reel) => (
        <Link
          key={reel._id}
          href={`/home?v=${reel._id}`}
          className="group relative aspect-[9/16] overflow-hidden rounded border-2 bg-black shadow-md transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-lg"
        >
          <Thumb reel={reel} />
          <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/30">
            <span className="flex size-12 scale-75 items-center justify-center rounded-full border-2 bg-primary opacity-0 shadow-md transition group-hover:scale-100 group-hover:opacity-100">
              <Play className="ml-0.5 size-5 fill-current" />
            </span>
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2 pt-8 text-white">
            <p className="line-clamp-1 font-head text-xs sm:text-sm">{reel.title}</p>
            <div className="mt-1 flex gap-3 text-xs font-medium">
              <span className="flex items-center gap-1">
                <Heart className="size-3.5" /> {formatCount(reel.likesCount)}
              </span>
              <span className="flex items-center gap-1">
                <MessageCircle className="size-3.5" /> {formatCount(reel.commentsCount)}
              </span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

/**
 * ImageKit thumbnail, or — when that fails (e.g. the plan's video-transformation quota is used up,
 * 403 ELIMIT) — the first frame of the original file, which doesn't count against that quota.
 */
function Thumb({ reel }: { reel: Reel }) {
  const poster = posterFor(reel.videoUrl, POSTER_WIDTH.grid);
  const [failed, setFailed] = useState(!poster);
  const [loaded, setLoaded] = useState(false);
  const cls = cn(
    "size-full object-cover transition-[transform,opacity] duration-300 group-hover:scale-105",
    loaded ? "opacity-100" : "opacity-0"
  );
  const placeholder = !loaded && (
    <div className="bg-dots absolute inset-0 flex animate-pulse items-center justify-center bg-muted">
      <PopLoader size="sm" />
    </div>
  );

  if (failed) {
    const src = originalVideoUrl(reel.videoUrl) ?? reel.videoUrl;
    // #t=5 makes the browser paint the frame at 5 s; metadata preload keeps it light
    return (
      <>
        {placeholder}
        <video
          src={`${src}#t=5`}
          preload="metadata"
          muted
          playsInline
          aria-label={reel.title}
          onLoadedData={() => setLoaded(true)}
          onError={() => setLoaded(true)}
          className={cls}
        />
      </>
    );
  }
  return (
    <>
      {placeholder}
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageKit already serves optimised thumbnails */}
      <img
        src={poster}
        alt={reel.title}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setLoaded(false);
          setFailed(true);
        }}
        className={cls}
      />
    </>
  );
}

export function ReelGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="aspect-[9/16] shadow-md" />
      ))}
    </div>
  );
}
