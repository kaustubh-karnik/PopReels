"use client";

import { MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NewChatDialog } from "../components/messages/NewChatDialog";

/** Right pane on desktop when no chat is selected. (On mobile the inbox list is shown instead.) */
export default function MessagesPage() {
  return (
    <div className="bg-dots flex h-full flex-col items-center justify-center gap-5 p-8 text-center">
      <div className="-rotate-3 rounded border-2 bg-pop-blue p-5 shadow-md">
        <MessagesSquare className="size-12" />
      </div>
      <div className="space-y-2">
        <h2 className="text-3xl">Your messages</h2>
        <p className="max-w-sm text-muted-foreground">Chat with creators, start a group, or send a reel to a friend.</p>
      </div>
      <NewChatDialog>
        <Button size="lg">Send a message</Button>
      </NewChatDialog>
    </div>
  );
}
