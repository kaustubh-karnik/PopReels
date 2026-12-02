import Navbar from "../components/Navbar";
import { PopLoader, TopLoadBar } from "@/components/ui/pop-loader";
import { Skeleton } from "@/components/ui/skeleton";

/** Same layout as the upload page: heading, drop zone on the left, details form on the right. */
export default function Loading() {
  return (
    <>
      <TopLoadBar />
      <Navbar />
      <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8" aria-busy>
        <div className="mb-10 space-y-3 border-b-2 pb-8">
          <Skeleton className="h-11 w-64 sm:h-12" />
          <Skeleton className="h-5 w-80 max-w-full" />
        </div>
        <div className="grid items-start gap-8 lg:grid-cols-12">
          <div className="bg-dots flex aspect-[9/12] items-center justify-center rounded border-2 border-dashed bg-card shadow-md lg:col-span-5">
            <PopLoader size="lg" label="Getting the uploader ready…" />
          </div>
          <div className="space-y-5 rounded border-2 bg-card p-6 shadow-md lg:col-span-7">
            {[0, 1].map((i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className={i ? "h-28" : "h-10"} />
              </div>
            ))}
            <Skeleton className="h-11 w-full" />
          </div>
        </div>
      </main>
    </>
  );
}
