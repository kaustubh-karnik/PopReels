import { PageLoader, TopLoadBar } from "@/components/ui/pop-loader";

/** The messages layout (navbar + inbox) stays put; only the chat pane shows the loader. */
export default function Loading() {
  return (
    <>
      <TopLoadBar />
      <PageLoader label="Opening chat…" className="h-full min-h-0" />
    </>
  );
}
