"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import type { ChatConversation } from "@/lib/messaging-types";
import { UserPicker, type PickedUser } from "./UserPicker";
import { useInbox } from "./InboxProvider";
import { startNavigationProgress } from "../NavigationProgress";

/** Pick one person (DM) or several (group) and open the chat. */
export function NewChatDialog({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { upsert } = useInbox();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<PickedUser[]>([]);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const isGroup = selected.length > 1;

  const reset = () => {
    setSelected([]);
    setName("");
  };

  const create = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberIds: selected.map((u) => u._id), name: isGroup ? name : undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't start the chat");
      upsert(data as ChatConversation);
      setOpen(false);
      reset();
      startNavigationProgress(`/messages/${data._id}`);
      router.push(`/messages/${data._id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't start the chat");
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="gap-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-head text-2xl">New message</DialogTitle>
          <DialogDescription>Pick one person for a direct chat, or several for a group.</DialogDescription>
        </DialogHeader>

        <UserPicker selected={selected} onChange={setSelected} max={31} />

        {isGroup && (
          <div className="space-y-2">
            <Label htmlFor="group-name" className="font-head text-sm">
              Group name <span className="font-sans font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="group-name"
              value={name}
              maxLength={50}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Weekend crew"
              className="h-10"
            />
          </div>
        )}

        <DialogFooter>
          <Button onClick={create} disabled={selected.length === 0 || creating} className="w-full sm:w-auto">
            {creating && <Spinner />}
            {isGroup ? `Create group (${selected.length + 1})` : "Chat"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
