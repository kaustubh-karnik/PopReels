import type React from "react";

/** A video as returned by GET /api/video. */
export interface Reel {
  _id: string;
  userId?: string;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  createdAt: string;
  authorHandle: string;
  authorAvatarUrl: string | null;
  authorFollowersCount: number;
  followingAuthor: boolean; // the viewer follows this reel's author
  likesCount: number;
  likedByMe: boolean;
  commentsCount: number;
  sharesCount: number;
}

/** A comment as returned by /api/video/[id]/comments. */
export interface ReelComment {
  _id: string;
  text: string;
  createdAt: string;
  authorHandle: string;
  authorAvatarUrl: string | null;
  isMine: boolean;
}

/**
 * ImageKit generates a thumbnail for any video at <path>/ik-thumbnail.jpg.
 * Stored URLs carry a query string (?updatedAt=…), so insert before it.
 * so-5 = frame at 5s, since the very first frame of a clip is often black.
 * `width` resizes it (w-<px>), so small tiles don't download a full 1080p frame.
 */
export function posterFor(videoUrl: string, width?: number) {
  if (!videoUrl.includes("ik.imagekit.io")) return undefined;
  const [path, query] = videoUrl.split("?");
  const tr = width ? `so-5,w-${width}` : "so-5";
  return `${path}/ik-thumbnail.jpg?tr=${tr}${query ? `&${query}` : ""}`;
}

/**
 * A profile photo / banner resized by ImageKit (cropped to fill, centred on any face), so a
 * 40px avatar never downloads a 4000px photo. Pass px already doubled for sharp screens.
 */
export function profileImageUrl(url: string | null | undefined, width: number, height = width) {
  if (!url) return undefined;
  if (!url.includes("ik.imagekit.io")) return url;
  const [path, query] = url.split("?");
  return `${path}?tr=w-${width},h-${height},c-maintain_ratio,fo-auto${query ? `&${query}` : ""}`;
}

/** Thumbnail widths per place, in CSS px × 2 for sharp screens. */
export const POSTER_WIDTH = { grid: 360, chat: 240, tiny: 96, player: 720 } as const;

/**
 * The untouched original file (ImageKit `tr=orig-true`). Used as a fallback when the optimised
 * stream fails, e.g. when the ImageKit plan's video-processing quota is used up (ELIMIT 403).
 */
export function originalVideoUrl(videoUrl: string) {
  if (!videoUrl.includes("ik.imagekit.io") || videoUrl.includes("orig-true")) return null;
  const [path, query] = videoUrl.split("?");
  return `${path}?tr=orig-true${query ? `&${query}` : ""}`;
}

/** <video onError>: switch to the original file once if the optimised one won't load. */
export function fallbackToOriginal(e: React.SyntheticEvent<HTMLVideoElement>) {
  const v = e.currentTarget;
  const original = originalVideoUrl(v.currentSrc || v.src);
  if (original && !v.dataset.fellBack) {
    v.dataset.fellBack = "1";
    const wasPlaying = !v.paused || v.autoplay;
    v.src = original;
    v.load();
    if (wasPlaying) v.play().catch(() => {});
  }
}

/** 1234 → "1.2K" */
export function formatCount(n: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** "3m", "5h", "2d", "Nov 30" */
export function timeAgo(date: string) {
  const seconds = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d`;
  return new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Shareable deep link that opens the feed scrolled to this reel. */
export function reelLink(id: string) {
  return `${window.location.origin}/home?v=${id}`;
}

const AVATAR_COLORS = ["bg-primary", "bg-pop-pink", "bg-pop-blue", "bg-pop-green", "bg-pop-orange"];

/** Stable avatar colour per handle. */
export function avatarColor(handle: string) {
  let h = 0;
  for (const ch of handle) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
