import { PopLoader } from "@/components/ui/pop-loader";

/** Empty reel frame in the same shape as the player, so the feed doesn't jump when reels arrive. */
export function FeedSkeleton({ label = "Loading reels…", children }: { label?: string; children?: React.ReactNode }) {
  return (
    <div className="relative min-h-0 flex-1">
      {children}
      <div className="absolute inset-0 flex items-center justify-center md:py-5">
        <div className="bg-dots flex h-full w-full items-center justify-center bg-card md:aspect-[9/16] md:w-auto md:rounded-lg md:border-2 md:shadow-xl">
          <PopLoader size="lg" label={label} />
        </div>
      </div>
    </div>
  );
}
