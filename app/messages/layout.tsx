"use client";

import { usePathname } from "next/navigation";
import Navbar from "../components/Navbar";
import { InboxProvider } from "../components/messages/InboxProvider";
import { ConversationList } from "../components/messages/ConversationList";
import { cn } from "@/lib/utils";

/**
 * Two panes on desktop (inbox | chat). On mobile, one at a time:
 * /messages shows the inbox, /messages/<id> shows the chat.
 */
export default function MessagesLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const chatOpen = pathname !== "/messages";

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Navbar />
      <InboxProvider>
        <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 md:px-4 md:py-4">
          <div className="flex min-h-0 w-full overflow-hidden bg-card md:rounded md:border-2 md:shadow-lg">
            <aside className={cn("min-h-0 w-full border-r-2 md:block md:w-80 lg:w-96", chatOpen && "hidden")}>
              <ConversationList />
            </aside>
            <section className={cn("min-h-0 flex-1", !chatOpen && "hidden md:block")}>{children}</section>
          </div>
        </div>
      </InboxProvider>
    </div>
  );
}
