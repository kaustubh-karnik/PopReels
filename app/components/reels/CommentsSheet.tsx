"use client";

import { useEffect, useState } from "react";
import { MessageCircle, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { avatarColor, formatCount, timeAgo, type Reel, type ReelComment } from "@/lib/video";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "./useMediaQuery";

const MAX = 500;

export function CommentsSheet({
  reel,
  onOpenChange,
  onCountChange,
}: {
  reel: Reel | null;
  onOpenChange: (open: boolean) => void;
  onCountChange: (videoId: string, delta: number) => void;
}) {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [comments, setComments] = useState<ReelComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);
  const videoId = reel?._id;

  useEffect(() => {
    if (!videoId) return;
    let cancelled = false;
    setLoading(true);
    setComments([]);
    fetch(`/api/video/${videoId}/comments`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: ReelComment[]) => !cancelled && setComments(data))
      .catch(() => !cancelled && toast.error("Couldn't load comments"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [videoId]);

  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoId || !text.trim()) return;
    setPosting(true);
    try {
      const res = await fetch(`/api/video/${videoId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't post comment");
      setComments((c) => [data, ...c]);
      onCountChange(videoId, 1);
      setText("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't post comment");
    } finally {
      setPosting(false);
    }
  };

  const remove = async (commentId: string) => {
    if (!videoId) return;
    const before = comments;
    setComments((c) => c.filter((x) => x._id !== commentId));
    onCountChange(videoId, -1);
    const res = await fetch(`/api/video/${videoId}/comments?commentId=${commentId}`, { method: "DELETE" }).catch(
      () => null
    );
    if (!res?.ok) {
      setComments(before);
      onCountChange(videoId, 1);
      toast.error("Couldn't delete comment");
    }
  };

  return (
    <Sheet open={!!reel} onOpenChange={onOpenChange}>
      <SheetContent
        side={isDesktop ? "right" : "bottom"}
        className={cn("gap-0 bg-background p-0", isDesktop ? "w-full sm:max-w-md" : "h-[75dvh] rounded-t-xl border-x-2")}
      >
        <SheetHeader className="border-b-2 bg-card px-5 py-4">
          <SheetTitle className="flex items-center gap-2 font-head text-xl">
            Comments
            <Badge className="h-auto px-2 py-0.5 text-sm">{formatCount(reel?.commentsCount ?? 0)}</Badge>
          </SheetTitle>
          <SheetDescription className="truncate">{reel?.title}</SheetDescription>
        </SheetHeader>

        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-3 p-5">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="size-9 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                </div>
              ))
            ) : comments.length === 0 ? (
              <Empty className="border-dashed py-12 shadow-none">
                <EmptyHeader>
                  <EmptyMedia className="rounded border-2 bg-pop-blue p-3 shadow-sm">
                    <MessageCircle className="size-7" />
                  </EmptyMedia>
                  <EmptyTitle className="font-head text-lg">No comments yet</EmptyTitle>
                  <EmptyDescription>Start the conversation.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              comments.map((c) => (
                <div key={c._id} className="group flex gap-3 rounded border-2 bg-card p-3 shadow-sm">
                  <Avatar className="size-9 shrink-0">
                    <AvatarFallback className={cn("font-head text-black", avatarColor(c.authorHandle))}>
                      {c.authorHandle.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="truncate font-head text-sm">@{c.authorHandle}</span>
                      {c.isMine && <span className="text-xs font-medium text-muted-foreground">· you</span>}
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground">{timeAgo(c.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-sm break-words whitespace-pre-wrap">{c.text}</p>
                  </div>
                  {c.isMine && (
                    <button
                      onClick={() => remove(c._id)}
                      className="self-start rounded p-1 text-muted-foreground opacity-60 transition hover:bg-pop-pink hover:text-black hover:opacity-100"
                      aria-label="Delete comment"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </ScrollArea>

        <form onSubmit={post} className="flex gap-2 border-t-2 bg-card p-4">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX}
            placeholder="Add a comment…"
            className="h-11 text-base"
            aria-label="Write a comment"
          />
          <Button type="submit" size="icon-lg" disabled={!text.trim() || posting} aria-label="Post comment">
            {posting ? <Spinner /> : <Send />}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
