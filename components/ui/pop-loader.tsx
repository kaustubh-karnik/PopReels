import { cn } from "@/lib/utils";

const KERNELS = ["bg-primary", "bg-pop-pink", "bg-pop-blue"];

const SIZES = {
  xs: { kernel: "size-1.5 border", gap: "gap-1", text: "text-xs", pad: "pt-1.5" },
  sm: { kernel: "size-2.5 border-[1.5px]", gap: "gap-1.5", text: "text-xs", pad: "pt-3" },
  md: { kernel: "size-4 border-2 shadow-sm", gap: "gap-2.5", text: "text-sm", pad: "pt-5" },
  lg: { kernel: "size-6 border-2 shadow-md", gap: "gap-3", text: "text-base", pad: "pt-7" },
} as const;

/**
 * PopReels' loading indicator: three bordered "kernels" in the brand colours popping in turn.
 * Use it anywhere data, a page or a video is on its way; pass `label` to say what's loading.
 */
export function PopLoader({
  size = "md",
  label,
  className,
}: {
  size?: keyof typeof SIZES;
  label?: string;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <div role="status" aria-live="polite" className={cn("flex flex-col items-center gap-3", className)}>
      {/* top padding leaves room for the hop so it isn't clipped */}
      <div className={cn("flex items-end", s.gap, s.pad)} aria-hidden>
        {KERNELS.map((color, i) => (
          <span
            key={color}
            className={cn("animate-pop rounded-full", s.kernel, color, "motion-reduce:animate-pulse")}
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </div>
      {label ? <p className={cn("font-head", s.text)}>{label}</p> : <span className="sr-only">Loading</span>}
    </div>
  );
}

/** Full-area centred loader, for whole pages and panels. */
export function PageLoader({ label = "Loading…", className }: { label?: string; className?: string }) {
  return (
    <div className={cn("flex min-h-[50vh] flex-1 items-center justify-center p-6", className)}>
      <PopLoader size="lg" label={label} />
    </div>
  );
}

/** Thin brand-yellow stripe sliding along the top of the screen while the next page loads. */
export function TopLoadBar() {
  return (
    <div className="fixed inset-x-0 top-0 z-50 h-1.5 overflow-hidden bg-primary/30" role="progressbar" aria-label="Loading page">
      <div className="h-full w-2/5 animate-loadbar bg-primary shadow-[0_1px_0_0_var(--border)]" />
    </div>
  );
}
