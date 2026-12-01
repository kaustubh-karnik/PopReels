"use client";

import { useState } from "react";
import { Link2, Mail, MessageCircleMore, Send, Share, SendHorizontal } from "lucide-react";
import { toast } from "sonner";
import { SendReelDialog } from "../messages/SendReelDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { reelLink, type Reel } from "@/lib/video";

/**
 * Share options for a reel. `onShared` is called after any successful share
 * so the feed can record it and bump the counter.
 */
export function ShareMenu({
  reel,
  onShared,
  children,
  side = "left",
}: {
  reel: Reel;
  onShared: (videoId: string) => void;
  children: React.ReactNode;
  side?: "left" | "top" | "right" | "bottom";
}) {
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const text = `Watch "${reel.title}" on PopReels`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reelLink(reel._id));
      toast.success("Link copied", { description: "Paste it anywhere to share." });
      onShared(reel._id);
    } catch {
      toast.error("Couldn't copy the link");
    }
  };

  const native = async () => {
    try {
      await navigator.share({ title: reel.title, text, url: reelLink(reel._id) });
      onShared(reel._id);
    } catch {
      /* user cancelled */
    }
  };

  const open = (url: string) => {
    window.open(url, "_blank", "noopener,noreferrer");
    onShared(reel._id);
  };

  const enc = encodeURIComponent;
  const [sendOpen, setSendOpen] = useState(false);

  return (
    <>
    {/* modal={false}: lets the "Send to…" dialog open cleanly from a menu item */}
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="center" className="w-52">
        <DropdownMenuLabel className="font-head">Share reel</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setSendOpen(true)} className="font-semibold">
          <SendHorizontal /> Send to…
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={copy}>
          <Link2 /> Copy link
        </DropdownMenuItem>
        {canNativeShare && (
          <DropdownMenuItem onSelect={native}>
            <Share /> Share via…
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => open(`https://wa.me/?text=${enc(`${text} ${reelLink(reel._id)}`)}`)}>
          <MessageCircleMore /> WhatsApp
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => open(`https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(reelLink(reel._id))}`)}
        >
          <Send /> X / Twitter
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => open(`mailto:?subject=${enc(reel.title)}&body=${enc(`${text}: ${reelLink(reel._id)}`)}`)}
        >
          <Mail /> Email
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <SendReelDialog reel={reel} open={sendOpen} onOpenChange={setSendOpen} onSent={() => onShared(reel._id)} />
    </>
  );
}
