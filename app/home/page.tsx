import { Suspense } from "react";
import type { Metadata } from "next";
import Navbar from "../components/Navbar";
import { ReelFeed } from "../components/reels/ReelFeed";
import { FeedSkeleton } from "../components/reels/FeedSkeleton";

export const metadata: Metadata = { title: "Feed" };

// The page is exactly one screen tall; the feed scrolls inside it
export default function HomePage() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Navbar />
      <Suspense fallback={<FeedSkeleton />}>
        <ReelFeed />
      </Suspense>
    </div>
  );
}
