"use client";

import { useEffect, useState } from "react";
import { Check, Send } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import type { ChatConversation } from "@/lib/messaging-types";
import { getSocketId } from "@/lib/realtime-client";
import { POSTER_WIDTH, posterFor, type Reel } from "@/lib/video";
import { cn } from "@/lib/utils";
import { UserAvatar } from "./UserAvatar";
import { UserPicker, type PickedUser } from "./UserPicker";

const newClientId = () => (crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/** Send a reel into one or more chats (recent conversations and/or people found by search). */
export function SendReelDialog({
  reel,
  open,
  onOpenChange,
  onSent,
}: {
  reel: Reel;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSent: () => void;
}) {
  const [recent, setRecent] = useState<ChatConversation[] | null>(null);
  const [chosenChats, setChosenChats] = useState<string[]>([]);
  const [people, setPeople] = useState<PickedUser[]>([]);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRecent(null);
    fetch("/api/conversations?limit=12")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setRecent(d.items))
      .catch(() => setRecent([]));
  }, [open]);

  const reset = () => {
    setChosenChats([]);
    setPeople([]);
    setNote("");
  };

  const total = chosenChats.length + people.length;

  const send = async () => {
    setSending(true);
    try {
      // People → their DM conversation (created if needed)
      const dmIds = await Promise.all(
        people.map(async (p) => {
          const res = await fetch("/api/conversations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ memberIds: [p._id] }),
          });
          if (!res.ok) throw new Error(`Couldn't reach @${p.username}`);
          return (await res.json())._id as string;
        })
      );
      const targets = [...new Set([...chosenChats, ...dmIds])];
      const results = await Promise.allSettled(
        targets.map((id) =>
          fetch(`/api/conversations/${id}/messages`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "reel", reelId: reel._id, text: note.trim() || undefined, clientId: newClientId(), socketId: getSocketId() }),
          }).then((r) => (r.ok ? r : Promise.reject(r)))
        )
      );
      const ok = results.filter((r) => r.status === "fulfilled").length;
      if (ok === 0) throw new Error("Couldn't send the reel");
      toast.success(`Sent to ${ok} chat${ok === 1 ? "" : "s"}`, ok < targets.length ? { description: `${targets.length - ok} failed` } : undefined);
      onSent();
      reset();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the reel");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="gap-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-head text-2xl">Send reel</DialogTitle>
          <DialogDescription className="flex items-center gap-3 pt-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={posterFor(reel.videoUrl, POSTER_WIDTH.tiny)} alt="" className="h-14 w-8 shrink-0 rounded border-2 object-cover" />
            <span className="line-clamp-2 text-left">{reel.title}</span>
          </DialogDescription>
        </DialogHeader>

        {/* Recent chats */}
        <div className="space-y-2">
          <p className="font-head text-sm">Recent chats</p>
          {recent === null ? (
            <div className="flex gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="size-14 rounded-full" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">No chats yet. Search for someone below.</p>
          ) : (
            <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
              {recent.map((c) => {
                const chosen = chosenChats.includes(c._id);
                return (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => setChosenChats((ids) => (chosen ? ids.filter((x) => x !== c._id) : [...ids, c._id]))}
                    className="flex w-16 shrink-0 flex-col items-center gap-1"
                    aria-pressed={chosen}
                  >
                    <span className="relative">
                      <UserAvatar username={c.title} src={c.avatarUrl} group={c.type === "group"} className={cn("size-14 transition", chosen && "ring-4 ring-primary")} />
                      {chosen && (
                        <span className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full border-2 bg-primary">
                          <Check className="size-3.5" strokeWidth={3} />
                        </span>
                      )}
                    </span>
                    <span className="w-full truncate text-center text-xs font-medium">{c.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <p className="font-head text-sm">Or find people</p>
          <UserPicker selected={people} onChange={setPeople} />
        </div>

        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Add a message (optional)" className="h-10" />

        <DialogFooter>
          <Button onClick={send} disabled={total === 0 || sending} className="w-full">
            {sending ? <Spinner /> : <Send />} {total > 0 ? `Send to ${total}` : "Send"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
