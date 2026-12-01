"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";

// Full-screen pages where a footer would break the layout
const HIDDEN_ON = ["/home", "/messages"];

const LINKS = [
  { name: "Feed", href: "/home" },
  { name: "Upload", href: "/upload" },
  { name: "Profile", href: "/profile" },
  { name: "Messages", href: "/messages" },
];

export default function Footer() {
  const pathname = usePathname();
  if (HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(p + "/"))) return null;

  return (
    <footer className="border-t-2 bg-secondary text-secondary-foreground">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="space-y-3">
          <div className="inline-block rounded border-2 border-white bg-white p-2 shadow-[4px_4px_0_0_var(--primary)]">
            <Image src="/logo.png" alt="PopReels" width={402} height={190} className="h-9 w-auto" />
          </div>
          <p className="max-w-xs text-sm text-white/70">Short videos, loud vibes. Made for vertical screens.</p>
        </div>

        <nav className="flex flex-wrap gap-x-6 gap-y-2 font-head text-sm">
          {LINKS.map((link) => (
            // prefetch={false}: these pages need a login. Prefetching them while logged out caches
            // the middleware's "go to /login" redirect, which then replays right after you log in.
            <Link key={link.href} href={link.href} prefetch={false} className="underline-offset-4 hover:text-primary hover:underline">
              {link.name}
            </Link>
          ))}
        </nav>
      </div>
      <div className="border-t-2 border-white/15">
        <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-white/50 sm:px-6 lg:px-8">
          © {new Date().getFullYear()} PopReels. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
