"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { LogOut, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import type { ChatConversation } from "@/lib/messaging-types";
import { UserAvatar } from "./UserAvatar";
import { UserPicker, type PickedUser } from "./UserPicker";
import { useInbox } from "./InboxProvider";
import { startNavigationProgress } from "../NavigationProgress";

/** Rename, add/remove people, or leave a group chat. */
export function GroupSettings({
  conversation,
  onChanged,
  children,
}: {
  conversation: ChatConversation;
  onChanged: () => void;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { data: session } = useSession();
  const myId = session?.user?.id;
  const { remove } = useInbox();
  const [name, setName] = useState(conversation.name ?? "");
  const [adding, setAdding] = useState<PickedUser[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const isCreator = conversation.createdBy === myId;

  const patch = async (body: object, key: string) => {
    setBusy(key);
    try {
      const res = await fetch(`/api/conversations/${conversation._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't update the group");
      onChanged();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update the group");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const leave = async () => {
    setBusy("leave");
    const res = await fetch(`/api/conversations/${conversation._id}/members/me`, { method: "DELETE" }).catch(() => null);
    setBusy(null);
    if (!res?.ok) return toast.error("Couldn't leave the group");
    remove(conversation._id);
    toast.success("You left the group");
    startNavigationProgress("/messages");
    router.push("/messages");
  };

  return (
    <Sheet onOpenChange={(open) => open && setName(conversation.name ?? "")}>
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-background p-0 sm:max-w-md">
        <SheetHeader className="border-b-2 bg-card px-5 py-4">
          <SheetTitle className="font-head text-xl">Group settings</SheetTitle>
          <SheetDescription>{conversation.members.length} members</SheetDescription>
        </SheetHeader>

        <div className="space-y-8 p-5">
          {/* Rename */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              patch({ name }, "rename").then((ok) => ok && toast.success("Group renamed"));
            }}
            className="space-y-2"
          >
            <Label htmlFor="rename" className="font-head text-sm">
              Group name
            </Label>
            <div className="flex gap-2">
              <Input id="rename" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} placeholder="Name this group" className="h-10" />
              <Button type="submit" disabled={busy === "rename" || name === (conversation.name ?? "")}>
                {busy === "rename" ? <Spinner /> : "Save"}
              </Button>
            </div>
          </form>

          {/* Members */}
          <div className="space-y-3">
            <h3 className="font-head text-sm">Members</h3>
            <ul className="space-y-2">
              {conversation.members.map((m) => (
                <li key={m._id} className="flex items-center gap-3 rounded border-2 bg-card p-2 shadow-sm">
                  <UserAvatar username={m.username} src={m.avatarUrl} online={m.online} className="size-9" />
                  <span className="flex-1 truncate font-medium">@{m.username}</span>
                  {m._id === conversation.createdBy && <Badge variant="secondary">Admin</Badge>}
                  {m._id === myId && <Badge variant="outline">You</Badge>}
                  {isCreator && m._id !== myId && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${m.username}`}
                      disabled={busy === m._id}
                      onClick={() => patch({ removeMemberIds: [m._id] }, m._id)}
                    >
                      {busy === m._id ? <Spinner /> : <UserMinus />}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Add people */}
          <div className="space-y-3">
            <h3 className="font-head text-sm">Add people</h3>
            <UserPicker selected={adding} onChange={setAdding} exclude={conversation.members.map((m) => m._id)} />
            <Button
              className="w-full"
              disabled={adding.length === 0 || busy === "add"}
              onClick={() =>
                patch({ addMemberIds: adding.map((u) => u._id) }, "add").then((ok) => {
                  if (ok) {
                    setAdding([]);
                    toast.success("Added to the group");
                  }
                })
              }
            >
              {busy === "add" ? <Spinner /> : <UserPlus />} Add {adding.length > 0 ? adding.length : ""}
            </Button>
          </div>

          <Button variant="destructive" className="w-full" onClick={leave} disabled={busy === "leave"}>
            {busy === "leave" ? <Spinner /> : <LogOut />} Leave group
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
