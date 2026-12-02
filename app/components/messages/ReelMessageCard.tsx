import Link from "next/link";
import { Film, Play } from "lucide-react";
import type { ChatReel } from "@/lib/messaging-types";
import { POSTER_WIDTH, posterFor } from "@/lib/video";

/** A shared reel inside a chat bubble. Opens the reel in the feed. */
export function ReelMessageCard({ reel }: { reel: ChatReel | null }) {
  if (!reel) {
    return (
      <div className="flex w-48 items-center gap-2 rounded border-2 border-dashed bg-muted p-3 text-sm text-muted-foreground">
        <Film className="size-4" /> This reel is no longer available
      </div>
    );
  }
  return (
    <Link
      href={`/home?v=${reel._id}`}
      className="group block w-44 overflow-hidden rounded border-2 bg-black shadow-md transition-all hover:-translate-y-0.5 hover:shadow-lg sm:w-48"
    >
      <div className="relative aspect-[9/16]">
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageKit serves the thumbnail */}
        <img
          src={posterFor(reel.videoUrl, POSTER_WIDTH.chat)}
          alt={reel.title}
          loading="lazy"
          decoding="async"
          className="size-full object-cover" />
        <span className="absolute top-1/2 left-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-primary shadow-md transition group-hover:scale-110">
          <Play className="ml-0.5 size-5 fill-current" />
        </span>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-2.5 pt-10 text-white">
          <p className="line-clamp-2 font-head text-sm leading-tight">{reel.title}</p>
          <p className="mt-0.5 text-xs text-white/80">@{reel.authorHandle}</p>
        </div>
      </div>
    </Link>
  );
}
