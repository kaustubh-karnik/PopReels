import Navbar from "../components/Navbar";
import { FeedSkeleton } from "../components/reels/FeedSkeleton";
import { TopLoadBar } from "@/components/ui/pop-loader";

export default function Loading() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <TopLoadBar />
      <Navbar />
      <FeedSkeleton />
    </div>
  );
}
