"use client";

import { usePathname } from "next/navigation";
import { ArrowUp, Github, Globe, Star } from "lucide-react";

// Full-screen pages where a footer would break the layout
const HIDDEN_ON = ["/home", "/messages"];

const AUTHOR = {
  name: "Kaustubh Karnik",
  github: "https://github.com/kaustubh-karnik",
  site: "https://kaustubhkarnik.dev",
  repo: "https://github.com/kaustubh-karnik/PopReels",
};

const LINKS = [
  { label: "GitHub", href: AUTHOR.github, icon: Github, className: "bg-secondary text-secondary-foreground" },
  { label: "Portfolio", href: AUTHOR.site, icon: Globe, className: "bg-pop-blue" },
  { label: "Star the repo", href: AUTHOR.repo, icon: Star, className: "bg-primary" },
];

// Feature stickers, each tilted a little differently
const STICKERS = [
  { label: "🎬 Snap-scroll feed", className: "bg-pop-blue -rotate-2" },
  { label: "💬 Live DMs", className: "bg-pop-pink rotate-1" },
  { label: "⚡ In-browser compression", className: "bg-pop-green -rotate-1" },
];

export default function Footer() {
  const pathname = usePathname();
  if (HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(p + "/"))) return null;

  return (
    <footer className="mt-12">
      {/* Wavy top edge, outlined in black like every other card on the site */}
      <svg viewBox="0 0 1440 64" preserveAspectRatio="none" aria-hidden="true" className="-mb-px block h-10 w-full text-primary sm:h-14">
        <path d="M0 40 C 180 4, 360 4, 540 32 S 900 64, 1080 32 S 1320 0, 1440 24 V 64 H 0 Z" fill="currentColor" />
        <path
          d="M0 40 C 180 4, 360 4, 540 32 S 900 64, 1080 32 S 1320 0, 1440 24"
          fill="none"
          stroke="black"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      <div className="bg-dots bg-primary">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 pt-4 pb-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="space-y-5">
            {/* Sticker, same as the "now playing" badge on the login panel */}
            <span className="inline-flex -rotate-3 items-center gap-2 rounded border-2 bg-secondary px-3 py-1 font-head text-[11px] tracking-widest text-secondary-foreground shadow-[3px_3px_0_0_var(--pop-pink)]">
              <span className="size-2 animate-pulse rounded-full bg-pop-pink" />
              NOW PLAYING ON POPREELS
            </span>
            <p className="font-head text-3xl leading-tight sm:text-4xl">
              Short videos. <span className="inline-block -rotate-2 rounded border-2 bg-white px-2 shadow-sm">Loud</span> vibes.
            </p>
            <div className="flex flex-wrap gap-2.5">
              {STICKERS.map((s) => (
                <span key={s.label} className={`rounded border-2 px-3 py-1 text-sm font-bold shadow-sm ${s.className}`}>
                  {s.label}
                </span>
              ))}
            </div>
          </div>

          <div className="w-full rounded border-2 bg-card p-5 shadow-lg md:w-auto">
            <p className="text-sm text-muted-foreground">Built with 🍿 by</p>
            <p className="font-head text-2xl">{AUTHOR.name}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {LINKS.map(({ label, href, icon: Icon, className }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1.5 rounded border-2 px-3 py-1.5 text-sm font-bold shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${className}`}
                >
                  <Icon className="size-4" /> {label}
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t-2 bg-secondary text-secondary-foreground">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 text-xs text-white/70 sm:px-6 lg:px-8">
            <p>© {new Date().getFullYear()} PopReels · MIT License</p>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
            >
              Back to top <ArrowUp className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
