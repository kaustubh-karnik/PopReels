"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Film, Heart, MessageCircle, Pencil, Plus } from "lucide-react";
import Navbar from "../components/Navbar";
import { ReelGrid, ReelGridSkeleton } from "../components/reels/ReelGrid";
import { ProfileSkeleton } from "../components/ProfileSkeleton";
import { UserAvatar } from "../components/messages/UserAvatar";
import { EditProfileDialog, type EditableProfile } from "../components/profile/EditProfileDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { formatCount, profileImageUrl, type Reel } from "@/lib/video";
import { cn } from "@/lib/utils";

const GRID_PAGE = 18;

export default function ProfilePage() {
  const { data: session, status } = useSession();
  const [reels, setReels] = useState<Reel[]>([]);
  const [totals, setTotals] = useState({ videos: 0, likes: 0, comments: 0 });
  const [follows, setFollows] = useState({ followers: 0, following: 0 });
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [images, setImages] = useState<{ avatarUrl: string | null; bannerUrl: string | null }>({ avatarUrl: null, bannerUrl: null });
  const [editing, setEditing] = useState(false);

  const email = session?.user?.email ?? "";
  const handle = session?.user?.username || email.split("@")[0];
  const username = session?.user?.username;

  // Only this user's videos, a page at a time (stats come with the first page)
  useEffect(() => {
    if (status !== "authenticated" || !username) return;
    fetch(`/api/users/${encodeURIComponent(username)}/videos?limit=${GRID_PAGE}`)
      .then(async (r) => {
        if (r.ok) return r.json();
        const body = await r.json().catch(() => null);
        throw new Error(`${r.status} ${body?.error ?? r.statusText}`);
      })
      .then((data) => {
        setReels(data.items);
        setNextCursor(data.nextCursor);
        if (data.stats) setTotals(data.stats);
        setFollows({ followers: data.user.followersCount, following: data.user.followingCount });
        setImages({ avatarUrl: data.user.avatarUrl, bannerUrl: data.user.bannerUrl });
      })
      .catch((err) => console.error("Error fetching videos:", err))
      .finally(() => setLoading(false));
  }, [status, username]);

  const loadMore = async () => {
    if (!username || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(username)}/videos?limit=${GRID_PAGE}&cursor=${encodeURIComponent(nextCursor)}`);
      if (res.ok) {
        const data = await res.json();
        setReels((list) => [...list, ...data.items.filter((r: Reel) => !list.some((x) => x._id === r._id))]);
        setNextCursor(data.nextCursor);
      }
    } finally {
      setLoadingMore(false);
    }
  };

  const stats = [
    { label: "Reels", value: totals.videos, icon: Film, color: "bg-primary" },
    { label: "Likes", value: totals.likes, icon: Heart, color: "bg-pop-pink" },
    { label: "Comments", value: totals.comments, icon: MessageCircle, color: "bg-pop-blue" },
  ];

  if (status === "loading") {
    return (
      <>
        <Navbar />
        <ProfileSkeleton />
      </>
    );
  }

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Profile header */}
        <section className="mb-10 overflow-hidden rounded border-2 bg-card shadow-lg">
          <div
            className="bg-dots h-24 border-b-2 bg-pop-blue bg-cover bg-center sm:h-32"
            style={images.bannerUrl ? { backgroundImage: `url("${profileImageUrl(images.bannerUrl, 2400, 400)}")` } : undefined}
          />
          <div className="flex flex-col gap-5 px-5 pb-5 sm:flex-row sm:items-end sm:justify-between sm:px-6">
            <div className="flex min-w-0 items-end gap-4">
              <UserAvatar
                username={handle}
                src={images.avatarUrl}
                className="-mt-10 size-20 shadow-md sm:-mt-12 sm:size-24"
                fallbackClassName="bg-primary text-3xl sm:text-4xl"
                px={192}
              />
              <div className="min-w-0 pb-1">
                <h1 className="truncate text-2xl sm:text-3xl">@{handle || "you"}</h1>
                <p className="truncate text-sm text-muted-foreground">{email}</p>
                <p className="mt-1.5 flex gap-4 text-sm">
                  <span>
                    <span className="font-head">{loading ? "–" : formatCount(follows.followers)}</span>{" "}
                    <span className="text-muted-foreground">{follows.followers === 1 ? "Follower" : "Followers"}</span>
                  </span>
                  <span>
                    <span className="font-head">{loading ? "–" : formatCount(follows.following)}</span>{" "}
                    <span className="text-muted-foreground">Following</span>
                  </span>
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <Button asChild>
                <Link href="/upload">
                  <Plus strokeWidth={3} /> Upload
                </Link>
              </Button>
              <Button variant="outline" onClick={() => setEditing(true)} disabled={loading}>
                <Pencil /> Edit profile
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-3 border-t-2">
            {stats.map((s, i) => (
              <div key={s.label} className={cn("flex min-w-0 items-center gap-3 px-3 py-4 sm:px-6", i > 0 && "border-l-2")}>
                <span className={cn("hidden size-10 items-center justify-center rounded border-2 shadow-sm sm:flex", s.color)}>
                  <s.icon className="size-5" />
                </span>
                <div>
                  <p className="font-head text-xl leading-none sm:text-2xl">{loading ? "–" : formatCount(s.value)}</p>
                  <p className="text-xs text-muted-foreground sm:text-sm">{s.label}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Reels */}
        <div className="mb-5 flex items-center gap-3">
          <h2 className="text-2xl sm:text-3xl">Your reels</h2>
          {!loading && <Badge className="h-auto px-2 py-0.5 text-sm">{totals.videos}</Badge>}
        </div>

        {loading ? (
          <ReelGridSkeleton />
        ) : reels.length === 0 ? (
          <Empty className="py-16 shadow-md">
            <EmptyHeader>
              <EmptyMedia className="rounded border-2 bg-pop-pink p-4 shadow-md">
                <Film className="size-10" />
              </EmptyMedia>
              <EmptyTitle className="font-head text-2xl">No reels yet</EmptyTitle>
              <EmptyDescription className="text-base">Your uploads will show up here.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild size="lg">
                <Link href="/upload">Upload your first reel</Link>
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="space-y-6">
            <ReelGrid reels={reels} />
            {nextCursor && (
              <div className="flex justify-center">
                <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore && <Spinner />} Load more
                </Button>
              </div>
            )}
          </div>
        )}
      </main>
      <EditProfileDialog
        open={editing}
        onOpenChange={setEditing}
        profile={{ username: handle, ...images }}
        onSaved={(p: EditableProfile) => setImages({ avatarUrl: p.avatarUrl, bannerUrl: p.bannerUrl })}
      />
    </>
  );
}
