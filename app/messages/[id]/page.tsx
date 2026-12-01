"use client";

import { use } from "react";
import { ChatView } from "../../components/messages/ChatView";

export default function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // key: remount per conversation so state never leaks between chats
  return <ChatView key={id} conversationId={id} />;
}
