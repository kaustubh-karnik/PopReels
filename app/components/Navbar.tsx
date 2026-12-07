"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { Clapperboard, LogOut, Menu, MessageSquare, Plus, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { profileImageUrl } from "@/lib/video";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useUnreadCount } from "./messages/useUnreadCount";
import { usePendingPath } from "./NavigationProgress";
import { PopLoader } from "@/components/ui/pop-loader";

const NAV_ITEMS = [
  { name: "Feed", href: "/home", icon: Clapperboard },
  { name: "Messages", href: "/messages", icon: MessageSquare },
  { name: "Profile", href: "/profile", icon: User },
];

export default function Navbar() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const email = session?.user?.email ?? "";
  const initial = email.charAt(0).toUpperCase() || "?";
  const avatarUrl = session?.user?.avatarUrl;
  const loggedIn = status === "authenticated";
  const unread = useUnreadCount();
  // While a page is loading, the tab you clicked lights up straight away (with popping dots)
  const pendingPath = usePendingPath();
  const current = pendingPath ?? pathname;
  const isActive = (href: string) => current === href || current.startsWith(href + "/");
  const isLoading = (href: string) => !!pendingPath && isActive(href);
  const badge = (href: string) =>
    href === "/messages" && unread > 0 ? (
      <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full border-2 bg-pop-pink px-1 font-head text-[10px] leading-none">
        {unread > 99 ? "99+" : unread}
      </span>
    ) : null;

  return (
    <header className="sticky top-0 z-40 border-b-2 bg-primary">
      <nav className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* White chip so the logo's yellow "Pop" stays readable on the yellow bar (same as the login panel) */}
        <Link
          href={loggedIn ? "/home" : "/"}
          className="shrink-0 rounded border-2 bg-white px-2 py-1 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
          aria-label="PopReels home"
        >
          <Image src="/logo.png" alt="PopReels" width={402} height={190} className="h-10 w-auto" priority />
        </Link>

        {loggedIn ? (
          <>
            {/* Desktop links */}
            <div className="hidden items-center gap-1 md:flex">
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.href);
                const loading = isLoading(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-busy={loading || undefined}
                    data-nav-tab
                    className={cn(
                      "inline-flex items-center rounded border-2 px-4 py-1.5 font-head text-sm transition-all",
                      active
                        ? "bg-card shadow-sm"
                        : "border-transparent hover:border-border hover:bg-card/60"
                    )}
                  >
                    {item.name}
                    {loading ? <PopLoader size="xs" className="ml-2" /> : badge(item.href)}
                  </Link>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <Button asChild variant="outline" className="hidden sm:inline-flex">
                <Link href="/upload">
                  <Plus strokeWidth={3} />
                  Upload
                </Link>
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="hidden rounded-full shadow-sm transition-all hover:shadow-md md:block"
                    aria-label="Account menu"
                  >
                    <Avatar size="lg">
                      {avatarUrl && <AvatarImage src={profileImageUrl(avatarUrl, 80)} alt="Your profile photo" />}
                      <AvatarFallback className="bg-pop-pink font-head text-base text-black">{initial}</AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="truncate font-normal text-muted-foreground">{email}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/profile">
                      <User /> Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/upload">
                      <Plus /> Upload video
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => signOut({ callbackUrl: "/login" })}>
                    <LogOut /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Mobile menu */}
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline" size="icon" className="md:hidden" aria-label="Open menu">
                    <Menu />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="bg-background">
                  <SheetHeader>
                    <SheetTitle className="font-head text-xl">Menu</SheetTitle>
                    <p className="truncate text-sm text-muted-foreground">{email}</p>
                  </SheetHeader>
                  <div className="flex flex-col gap-3 px-4">
                    {[{ name: "Upload", href: "/upload", icon: Plus }, ...NAV_ITEMS].map((item) => (
                      <SheetClose asChild key={item.href}>
                        <Link
                          href={item.href}
                          className={cn(
                            "flex items-center gap-3 rounded border-2 bg-card px-4 py-3 font-head shadow-sm",
                            isActive(item.href) && "bg-primary"
                          )}
                        >
                          <item.icon className="size-5" />
                          {item.name}
                          {isLoading(item.href) ? <PopLoader size="xs" className="ml-auto" /> : badge(item.href)}
                        </Link>
                      </SheetClose>
                    ))}
                    <Button variant="secondary" className="mt-4" onClick={() => signOut({ callbackUrl: "/login" })}>
                      <LogOut /> Sign out
                    </Button>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="inline-flex items-center rounded border-2 border-transparent px-4 py-1.5 font-head text-sm transition-all hover:border-border hover:bg-card/60"
            >
              Log in
            </Link>
            <Button asChild variant="outline">
              <Link href="/register">Get started</Link>
            </Button>
          </div>
        )}
      </nav>
    </header>
  );
}
