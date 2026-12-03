"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Check, Film, Heart, MessageCircle, Plus, UserX } from "lucide-react";
import { toast } from "sonner";
import Navbar from "../../components/Navbar";
import { ReelGrid, ReelGridSkeleton } from "../../components/reels/ReelGrid";
import { ProfileSkeleton } from "../../components/ProfileSkeleton";
import { UserAvatar } from "../../components/messages/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { formatCount, profileImageUrl, type Reel } from "@/lib/video";
import { cn } from "@/lib/utils";

const GRID_PAGE = 18;

type Profile = {
  _id: string;
  username: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  followersCount: number;
  followingCount: number;
  followedByMe: boolean;
};

/** Anyone's public profile: header, follow button and their reels. Your own handle redirects to /profile. */
export default function UserProfilePage() {
  const params = useParams<{ username: string }>();
  const username = decodeURIComponent(params.username ?? "").toLowerCase();
  const router = useRouter();
  const { data: session, status } = useSession();
  const myUsername = session?.user?.username?.toLowerCase();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [reels, setReels] = useState<Reel[]>([]);
  const [totals, setTotals] = useState({ videos: 0, likes: 0, comments: 0 });
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const followInFlight = useRef(false);

  const isMe = !!myUsername && myUsername === username;

  useEffect(() => {
    if (isMe) router.replace("/profile");
  }, [isMe, router]);

  useEffect(() => {
    if (!username || status === "loading" || isMe) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    fetch(`/api/users/${encodeURIComponent(username)}/videos?limit=${GRID_PAGE}`)
      .then(async (r) => {
        if (r.status === 404) {
          if (!cancelled) setNotFound(true);
          return;
        }
        if (!r.ok) throw new Error();
        const data = await r.json();
        if (cancelled) return;
        setProfile(data.user);
        setReels(data.items);
        setNextCursor(data.nextCursor);
        if (data.stats) setTotals(data.stats);
      })
      .catch(() => !cancelled && toast.error("Couldn't load this profile"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [username, status, isMe]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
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

  const toggleFollow = async () => {
    if (!profile || followInFlight.current) return;
    followInFlight.current = true;
    const flip = (p: Profile): Profile => ({
      ...p,
      followedByMe: !p.followedByMe,
      followersCount: Math.max(0, p.followersCount + (p.followedByMe ? -1 : 1)),
    });
    setProfile((p) => p && flip(p));
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(profile.username)}/follow`, { method: "POST" });
      if (!res.ok) throw new Error();
      const { following, followersCount } = await res.json();
      setProfile((p) => p && { ...p, followedByMe: following, followersCount });
    } catch {
      setProfile((p) => p && flip(p));
      toast.error("Couldn't update follow");
    } finally {
      followInFlight.current = false;
    }
  };

  const stats = [
    { label: "Reels", value: totals.videos, icon: Film, color: "bg-primary" },
    { label: "Likes", value: totals.likes, icon: Heart, color: "bg-pop-pink" },
    { label: "Comments", value: totals.comments, icon: MessageCircle, color: "bg-pop-blue" },
  ];

  if (notFound) {
    return (
      <>
        <Navbar />
        <main className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <Empty className="py-16 shadow-md">
            <EmptyHeader>
              <EmptyMedia className="rounded border-2 bg-pop-pink p-4 shadow-md">
                <UserX className="size-10" />
              </EmptyMedia>
              <EmptyTitle className="font-head text-2xl">User not found</EmptyTitle>
              <EmptyDescription className="text-base">There&apos;s nobody called @{username} on PopReels.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild size="lg">
                <Link href="/home">Back to the feed</Link>
              </Button>
            </EmptyContent>
          </Empty>
        </main>
      </>
    );
  }

  // First load (or redirecting to /profile): page-shaped placeholder instead of an empty header
  if (isMe || (loading && !profile)) {
    return (
      <>
        <Navbar />
        <ProfileSkeleton />
      </>
    );
  }

  const handle = profile?.username ?? username;

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Profile header */}
        <section className="mb-10 overflow-hidden rounded border-2 bg-card shadow-lg">
          <div
            className="bg-dots h-24 border-b-2 bg-pop-blue bg-cover bg-center sm:h-32"
            style={profile?.bannerUrl ? { backgroundImage: `url("${profileImageUrl(profile.bannerUrl, 2400, 400)}")` } : undefined}
          />
          <div className="flex flex-col gap-5 px-5 pb-5 sm:flex-row sm:items-end sm:justify-between sm:px-6">
            <div className="flex min-w-0 items-end gap-4">
              <UserAvatar
                username={handle}
                src={profile?.avatarUrl}
                className="-mt-10 size-20 shadow-md sm:-mt-12 sm:size-24"
                fallbackClassName="text-3xl sm:text-4xl"
                px={192}
              />
              <div className="min-w-0 pb-1">
                <h1 className="truncate text-2xl sm:text-3xl">@{handle}</h1>
                <p className="mt-1.5 flex gap-4 text-sm">
                  <span>
                    <span className="font-head">{loading || !profile ? "–" : formatCount(profile.followersCount)}</span>{" "}
                    <span className="text-muted-foreground">{profile?.followersCount === 1 ? "Follower" : "Followers"}</span>
                  </span>
                  <span>
                    <span className="font-head">{loading || !profile ? "–" : formatCount(profile.followingCount)}</span>{" "}
                    <span className="text-muted-foreground">Following</span>
                  </span>
                </p>
              </div>
            </div>
            {profile && (
              <div className="flex gap-3">
                <Button
                  variant={profile.followedByMe ? "outline" : "default"}
                  onClick={toggleFollow}
                  aria-pressed={profile.followedByMe}
                  className="rounded-full"
                >
                  {profile.followedByMe ? <Check /> : <Plus strokeWidth={3} />}
                  {profile.followedByMe ? "Following" : "Follow"}
                </Button>
              </div>
            )}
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
          <h2 className="text-2xl sm:text-3xl">Reels</h2>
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
              <EmptyDescription className="text-base">@{handle} hasn&apos;t uploaded anything yet.</EmptyDescription>
            </EmptyHeader>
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
    </>
  );
}
