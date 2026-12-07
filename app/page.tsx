"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowRight, Clapperboard, Play, Sparkles, UploadCloud, Zap } from "lucide-react";
import Navbar from "./components/Navbar";
import { fallbackToOriginal, POSTER_WIDTH, posterFor, type Reel } from "@/lib/video";
import { VIDEO_MAX_SECONDS } from "@/lib/media";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageLoader } from "@/components/ui/pop-loader";
import { cn } from "@/lib/utils";
import { startNavigationProgress } from "./components/NavigationProgress";

const FEATURES = [
  {
    icon: UploadCloud,
    title: "Upload in seconds",
    text: `Drag in a clip up to ${VIDEO_MAX_SECONDS / 60} minutes long. It's compressed right in your browser, then streams to our CDN with a live progress bar.`,
    color: "bg-pop-blue",
  },
  {
    icon: Clapperboard,
    title: "Built for vertical",
    text: "Every reel is framed 9:16, so it looks right on phones without any cropping fuss.",
    color: "bg-pop-pink",
  },
  {
    icon: Zap,
    title: "Fast everywhere",
    text: "Videos are optimised and served from ImageKit's global edge network.",
    color: "bg-pop-green",
  },
];

const MARQUEE = ["Upload", "Watch", "Share", "Repeat", "Short", "Loud", "Vertical", "Vibes"];

const TILTS = ["-rotate-6 translate-y-6", "rotate-0 z-10", "rotate-6 translate-y-6"];
const STRIPES = ["bg-pop-pink", "bg-primary", "bg-pop-blue"];

export default function LandingPage() {
  const { status } = useSession();
  const router = useRouter();
  const [preview, setPreview] = useState<Reel[]>([]);

  useEffect(() => {
    if (status === "authenticated") {
      startNavigationProgress("/home");
      router.replace("/home");
    }
  }, [status, router]);

  useEffect(() => {
    fetch("/api/video?limit=3")
      .then((r) => r.json())
      .then((data) => Array.isArray(data?.items) && setPreview(data.items))
      .catch(() => {});
  }, []);

  if (status === "loading" || status === "authenticated") {
    return (
      <PageLoader label="Warming up the popcorn…" className="min-h-screen" />
    );
  }

  return (
    <>
      <Navbar />

      {/* Hero */}
      <section className="bg-dots overflow-x-clip border-b-2">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-14 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-2 lg:px-8">
          <div className="min-w-0 space-y-8">
            <Badge className="h-auto px-3 py-1 text-sm">
              <Sparkles /> Short-form video, made loud
            </Badge>
            <h1 className="text-[2.6rem] leading-[1.05] min-[400px]:text-5xl sm:text-6xl lg:text-7xl">
              Short videos.{" "}
              <span className="inline-block -rotate-1 rounded border-2 bg-primary px-3 shadow-md">Loud</span> vibes.
            </h1>
            <p className="max-w-lg text-lg text-muted-foreground sm:text-xl">
              PopReels is the place to drop your best vertical clips, binge the feed and share what makes you
              laugh.
            </p>
            <div className="flex flex-wrap gap-4 max-sm:[&>*]:flex-1">
              <Button asChild size="lg">
                <Link href="/register">
                  Start posting <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/login">I have an account</Link>
              </Button>
            </div>
          </div>

          {/* Stacked reel previews */}
          <div className="flex min-w-0 justify-center pb-6 sm:px-4">
            {[0, 1, 2].map((i) => {
              const video = preview[i];
              return (
                <div
                  key={i}
                  className={cn(
                    "-mx-3 w-[7.5rem] shrink-0 overflow-hidden rounded border-2 bg-card shadow-lg transition-transform duration-300 hover:z-20 hover:-translate-y-2 min-[400px]:w-36 sm:-mx-4 sm:w-48",
                    TILTS[i]
                  )}
                >
                  <div className={cn("h-3 border-b-2", STRIPES[i])} />
                  <div className="relative aspect-[9/16] bg-black">
                    {video ? (
                      <video
                        src={video.videoUrl}
                        onError={fallbackToOriginal}
                        poster={posterFor(video.videoUrl, POSTER_WIDTH.grid)}
                        muted
                        loop
                        playsInline
                        autoPlay
                        className="size-full object-cover"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center bg-muted">
                        <Play className="size-10" />
                      </div>
                    )}
                  </div>
                  <p className="truncate border-t-2 px-3 py-2 font-head text-xs">{video?.title ?? "Your reel here"}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Marquee */}
      <div className="overflow-hidden border-b-2 bg-secondary py-4 text-secondary-foreground">
        <div className="flex w-max animate-marquee">
          {[...MARQUEE, ...MARQUEE, ...MARQUEE, ...MARQUEE].map((word, i) => (
            <span key={i} className="flex items-center gap-6 px-6 font-head text-xl sm:text-2xl">
              {word}
              <span className="text-primary">✦</span>
            </span>
          ))}
        </div>
      </div>

      {/* Features */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <h2 className="mb-10 max-w-xl text-3xl sm:mb-12 sm:text-5xl">Everything you need to go viral-ish.</h2>
        <div className="grid gap-8 md:grid-cols-3">
          {FEATURES.map((f) => (
            <Card key={f.title} className="gap-4 py-6 transition-all hover:-translate-y-1 hover:shadow-xl">
              <CardHeader className="px-6">
                <div className={cn("mb-3 flex size-14 items-center justify-center rounded border-2 shadow-sm", f.color)}>
                  <f.icon className="size-7" />
                </div>
                <CardTitle className="font-head text-2xl">{f.title}</CardTitle>
              </CardHeader>
              <CardContent className="px-6">
                <CardDescription className="text-base">{f.text}</CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto w-full max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded border-2 bg-primary p-6 shadow-lg sm:p-12 sm:shadow-xl md:flex-row md:items-center">
          <div>
            <h2 className="text-3xl sm:text-4xl">Got a clip? Pop it.</h2>
            <p className="mt-2 text-lg">Create a free account and post your first reel in under a minute.</p>
          </div>
          <Button asChild size="lg" variant="secondary">
            <Link href="/register">
              Create account <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
