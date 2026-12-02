import { PopLoader, TopLoadBar } from "@/components/ui/pop-loader";
import { Skeleton } from "@/components/ui/skeleton";

/** Same split layout as the auth pages: yellow brand panel + form card. */
export default function Loading() {
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      <TopLoadBar />
      <aside className="bg-dots hidden items-center justify-center border-r-2 bg-primary lg:flex">
        <PopLoader size="lg" />
      </aside>
      <main className="flex items-center justify-center px-4 py-12 sm:px-8" aria-busy>
        <div className="w-full max-w-md space-y-5 rounded border-2 bg-card p-8 shadow-xl">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-5 w-56" />
          {[0, 1].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-10" />
            </div>
          ))}
          <Skeleton className="h-11 w-full bg-primary" />
        </div>
      </main>
    </div>
  );
}
