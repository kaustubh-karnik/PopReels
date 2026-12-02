"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Heart } from "lucide-react";
import { fallbackToOriginal, formatCount, POSTER_WIDTH, posterFor, type Reel } from "@/lib/video";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Split-screen layout shared by /login and /register. */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      {/* Brand panel */}
      <aside className="bg-dots relative hidden flex-col gap-8 overflow-hidden border-r-2 bg-primary px-12 py-10 lg:flex">
        <Link href="/" className="w-fit shrink-0 rounded border-2 bg-white p-2 shadow-md">
          <Image src="/logo.png" alt="PopReels" width={402} height={190} className="h-10 w-auto" priority />
        </Link>

        <div className="shrink-0 space-y-4">
          <h2 className="text-5xl leading-[1.05] xl:text-6xl">
            Your reels.
            <br />
            Your rules.
          </h2>
          <p className="max-w-sm text-lg font-medium">
            Post vertical clips, binge the feed and keep everything you upload in one place.
          </p>
        </div>

        <ReelShowcase />
      </aside>

      {/* Form */}
      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md space-y-6">
          <Link href="/" className="mx-auto block w-fit lg:hidden">
            <Image src="/logo.png" alt="PopReels" width={402} height={190} className="h-12 w-auto" priority />
          </Link>
          <Card className="gap-6 py-8 shadow-xl">
            <CardHeader className="px-8">
              <CardTitle className="font-head text-3xl">{title}</CardTitle>
              <CardDescription className="text-base">{subtitle}</CardDescription>
            </CardHeader>
            <CardContent className="px-8">{children}</CardContent>
          </Card>
          <p className="text-center text-sm">{footer}</p>
        </div>
      </main>
    </div>
  );
}

const SHOWCASE_STYLES = [
  { tilt: "-rotate-6 translate-y-4", stripe: "bg-pop-pink" },
  { tilt: "rotate-2 -translate-y-2", stripe: "bg-pop-blue" },
  { tilt: "rotate-6 translate-y-6", stripe: "bg-pop-green" },
];

/** The 3 latest reels playing muted in tilted cards. Falls back to plain colour cards if none load. */
function ReelShowcase() {
  const [reels, setReels] = useState<Reel[]>([]);

  useEffect(() => {
    fetch("/api/video?limit=3")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => Array.isArray(data?.items) && setReels(data.items))
      .catch(() => {});
  }, []);

  return (
    <div className="relative flex min-h-0 flex-1 items-end pb-4">
      <div className="flex h-full max-h-80 items-end">
        {SHOWCASE_STYLES.map((s, i) => {
          const reel = reels[i];
          return (
            <div
              key={i}
              className={cn(
                "relative -mr-6 aspect-[9/16] h-full overflow-hidden rounded border-2 bg-black shadow-lg transition-transform duration-300 last:mr-0 hover:z-20 hover:-translate-y-3 hover:rotate-0",
                s.tilt
              )}
            >
              <div className={cn("absolute inset-x-0 top-0 z-10 h-2.5 border-b-2", s.stripe)} />
              {reel ? (
                <>
                  <video
                    src={reel.videoUrl}
                    onError={fallbackToOriginal}
                    poster={posterFor(reel.videoUrl, POSTER_WIDTH.grid)}
                    muted
                    loop
                    playsInline
                    autoPlay
                    preload="metadata"
                    className="size-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 pt-8 text-white">
                    <p className="truncate font-head text-[11px]">@{reel.authorHandle}</p>
                    <p className="flex items-center gap-1 text-[11px] font-medium">
                      <Heart className="size-3 fill-current" /> {formatCount(reel.likesCount)}
                    </p>
                  </div>
                </>
              ) : (
                <div className={cn("size-full", ["bg-pop-pink", "bg-pop-blue", "bg-pop-green"][i])} />
              )}
            </div>
          );
        })}
      </div>

      {/* "Now playing" badge */}
      <div className="absolute top-0 right-0 z-20 flex rotate-3 items-center gap-3 rounded-lg border-2 bg-secondary py-2 pr-4 pl-2 text-secondary-foreground shadow-[4px_4px_0_0_var(--pop-pink)] xl:right-8">
        <span className="flex size-9 items-end justify-center gap-[3px] rounded border-2 border-white bg-primary px-1.5 pb-1.5">
          {[0, 0.25, 0.5, 0.15].map((delay, i) => (
            <span
              key={i}
              className="h-5 w-[3px] origin-bottom animate-eq rounded-full bg-black"
              style={{ animationDelay: `${delay}s` }}
            />
          ))}
        </span>
        <span className="leading-tight">
          <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.2em] text-primary uppercase">
            <span className="size-1.5 animate-pulse rounded-full bg-pop-pink" />
            Now playing
          </span>
          <span className="font-head text-sm">on PopReels</span>
        </span>
      </div>
    </div>
  );
}

export function FormField({
  id,
  label,
  ...props
}: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="font-head text-sm">
        {label}
      </Label>
      <Input id={id} className="h-11 text-base" {...props} />
    </div>
  );
}

export function PasswordField({
  id,
  label,
  ...props
}: { id: string; label: string } & Omit<React.ComponentProps<typeof Input>, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="font-head text-sm">
        {label}
      </Label>
      <div className="relative">
        <Input id={id} type={visible ? "text" : "password"} className="h-11 pr-12 text-base" {...props} />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center border-l-2 hover:bg-muted"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}

export function FormAlert({ kind, children }: { kind: "error" | "success"; children: React.ReactNode }) {
  const Icon = kind === "error" ? AlertCircle : CheckCircle2;
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2 rounded border-2 p-3 text-sm font-medium shadow-sm",
        kind === "error" ? "bg-pop-pink" : "bg-pop-green"
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      {children}
    </div>
  );
}
