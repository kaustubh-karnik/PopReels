"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { MessageSquarePlus, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { previewText } from "@/lib/messaging-types";
import { timeAgo } from "@/lib/video";
import { cn } from "@/lib/utils";
import { useInbox } from "./InboxProvider";
import { UserAvatar } from "./UserAvatar";
import { NewChatDialog } from "./NewChatDialog";

export function ConversationList() {
  const { data: session } = useSession();
  const myId = session?.user?.id;
  const { conversations, loading, activeId } = useInbox();

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 border-b-2 bg-card px-4 py-4">
        <h1 className="text-2xl">Messages</h1>
        <NewChatDialog>
          <Button size="sm" aria-label="New message">
            <MessageSquarePlus /> New
          </Button>
        </NewChatDialog>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-1 p-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 p-2">
                <Skeleton className="size-11 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-3/4" />
                </div>
              </div>
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-4">
            <Empty className="bg-dots py-12 shadow-md">
              <EmptyHeader>
                <EmptyMedia className="rounded border-2 bg-pop-blue p-3 shadow-sm">
                  <MessagesSquare className="size-8" />
                </EmptyMedia>
                <EmptyTitle className="font-head text-xl">No chats yet</EmptyTitle>
                <EmptyDescription>Message a creator or share a reel with a friend.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <NewChatDialog>
                  <Button>Start a chat</Button>
                </NewChatDialog>
              </EmptyContent>
            </Empty>
          </div>
        ) : (
          <ul className="space-y-1.5 p-2">
            {conversations.map((c) => {
              const other = c.members.find((m) => m._id !== myId);
              const unread = c.unreadCount > 0;
              const last = c.lastMessage;
              const lastByMe = last?.senderId === myId;
              return (
                <li key={c._id}>
                  <Link
                    href={`/messages/${c._id}`}
                    className={cn(
                      "flex items-center gap-3 rounded border-2 p-2.5 transition-all",
                      activeId === c._id
                        ? "bg-primary shadow-sm"
                        : "border-transparent hover:border-border hover:bg-card hover:shadow-sm"
                    )}
                  >
                    <UserAvatar username={c.title} src={c.avatarUrl} group={c.type === "group"} online={c.type === "dm" && other?.online} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className={cn("truncate", unread ? "font-head" : "font-semibold")}>
                          {c.type === "dm" ? `@${c.title}` : c.title}
                        </span>
                        {last && <span className="ml-auto shrink-0 text-xs text-muted-foreground">{timeAgo(last.at)}</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <p className={cn("truncate text-sm", unread ? "font-semibold text-foreground" : "text-muted-foreground")}>
                          {last ? `${lastByMe && last.type !== "system" ? "You: " : ""}${previewText(last.type, last.text)}` : "Say hi 👋"}
                        </p>
                        {unread && (
                          <span className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full border-2 bg-pop-pink px-1 font-head text-[10px]">
                            {c.unreadCount > 99 ? "99+" : c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
