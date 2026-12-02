import { Skeleton } from "@/components/ui/skeleton";
import { PopLoader } from "@/components/ui/pop-loader";
import { ReelGridSkeleton } from "./reels/ReelGrid";
import { cn } from "@/lib/utils";

/** Placeholder with the same shape as a profile page (header card, stats row, reel grid). */
export function ProfileSkeleton() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8" aria-busy>
      <section className="mb-10 overflow-hidden rounded border-2 bg-card shadow-lg">
        <div className="bg-dots relative h-24 border-b-2 bg-pop-blue sm:h-32">
          <PopLoader size="sm" className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        </div>
        <div className="flex flex-col gap-5 px-5 pb-5 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div className="flex items-end gap-4">
            <Skeleton className="-mt-10 size-20 shrink-0 rounded-full shadow-md sm:-mt-12 sm:size-24" />
            <div className="space-y-2 pb-1">
              <Skeleton className="h-7 w-40 sm:h-8" />
              <Skeleton className="h-4 w-48" />
            </div>
          </div>
          <Skeleton className="h-10 w-28 rounded-full" />
        </div>
        <div className="grid grid-cols-3 border-t-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn("flex items-center gap-3 px-4 py-4 sm:px-6", i > 0 && "border-l-2")}>
              <Skeleton className="hidden size-10 sm:block" />
              <div className="space-y-1.5">
                <Skeleton className="h-6 w-10" />
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
          ))}
        </div>
      </section>
      <Skeleton className="mb-5 h-8 w-32" />
      <ReelGridSkeleton />
    </main>
  );
}
