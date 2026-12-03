"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { upload } from "@imagekit/next";
import { toast } from "sonner";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { ALLOWED_IMAGE_MIME, IMAGE_MAX_BYTES, PROFILE_FOLDER, formatBytes } from "@/lib/media";
import { profileImageUrl } from "@/lib/video";
import { cn } from "@/lib/utils";
import { UserAvatar } from "../messages/UserAvatar";

export interface EditableProfile {
  username: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
}

/** What the user has done to one image: kept as it is, replaced with a new file, or removed. */
type ImageChange = { kind: "keep" } | { kind: "new"; file: File; preview: string } | { kind: "remove" };

type UsernameState = "same" | "checking" | "available" | "taken" | "invalid";

async function uploadImage(file: File) {
  const authRes = await fetch("/api/auth/imagekit-auth");
  if (!authRes.ok) throw new Error("Couldn't start the upload");
  const { token, signature, expire, publicKey } = await authRes.json();
  const res = await upload({
    file,
    fileName: file.name,
    publicKey,
    signature,
    expire,
    token,
    useUniqueFileName: true,
    folder: PROFILE_FOLDER,
  });
  if (!res.url || !res.fileId) throw new Error("Upload failed");
  return { fileId: res.fileId, url: res.url };
}

/** Change profile photo, cover image and username. Images go to ImageKit, links to MongoDB. */
export function EditProfileDialog({
  open,
  onOpenChange,
  profile,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: EditableProfile;
  onSaved: (profile: EditableProfile) => void;
}) {
  const { update } = useSession();
  const [username, setUsername] = useState(profile.username);
  const [usernameState, setUsernameState] = useState<UsernameState>("same");
  const [avatar, setAvatar] = useState<ImageChange>({ kind: "keep" });
  const [banner, setBanner] = useState<ImageChange>({ kind: "keep" });
  const [saving, setSaving] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  // Start fresh each time the dialog opens
  useEffect(() => {
    if (!open) return;
    setUsername(profile.username);
    setAvatar({ kind: "keep" });
    setBanner({ kind: "keep" });
  }, [open, profile.username]);

  // Free local previews when they're replaced or the dialog closes
  useEffect(() => () => void (avatar.kind === "new" && URL.revokeObjectURL(avatar.preview)), [avatar]);
  useEffect(() => () => void (banner.kind === "new" && URL.revokeObjectURL(banner.preview)), [banner]);

  // Live username availability (same check as the register form)
  useEffect(() => {
    const u = username.trim().toLowerCase();
    if (u === profile.username) return setUsernameState("same");
    if (!/^[a-z0-9_.]{3,20}$/.test(u)) return setUsernameState("invalid");
    setUsernameState("checking");
    const controller = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/auth/username-available?username=${encodeURIComponent(u)}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((d) => setUsernameState(d.available ? "available" : "taken"))
        .catch(() => {});
    }, 350);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [username, profile.username]);

  const pick = (file: File | undefined, set: (c: ImageChange) => void) => {
    if (!file) return;
    if (!(ALLOWED_IMAGE_MIME as readonly string[]).includes(file.type)) {
      toast.error("Unsupported image", { description: "Use a JPG, PNG, WebP or GIF." });
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      toast.error("Image too large", { description: `The limit is ${formatBytes(IMAGE_MAX_BYTES)}.` });
      return;
    }
    set({ kind: "new", file, preview: URL.createObjectURL(file) });
  };

  // A new file shows as its local preview; profileImageUrl leaves those blob: URLs untouched
  const avatarSrc = avatar.kind === "new" ? avatar.preview : avatar.kind === "remove" ? null : profile.avatarUrl;
  const bannerSrc =
    banner.kind === "new" ? banner.preview : banner.kind === "remove" ? undefined : profileImageUrl(profile.bannerUrl, 1200, 400);
  const usernameChanged = usernameState !== "same";
  const dirty = usernameChanged || avatar.kind !== "keep" || banner.kind !== "keep";
  const canSave = dirty && !saving && (usernameState === "same" || usernameState === "available");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      const [newAvatar, newBanner] = await Promise.all([
        avatar.kind === "new" ? uploadImage(avatar.file) : null,
        banner.kind === "new" ? uploadImage(banner.file) : null,
      ]);
      const body: Record<string, unknown> = {};
      if (usernameChanged) body.username = username.trim().toLowerCase();
      if (avatar.kind !== "keep") body.avatar = newAvatar;
      if (banner.kind !== "keep") body.banner = newBanner;

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.details?.field === "username") setUsernameState("taken");
        throw new Error(data.error || "Couldn't save your profile");
      }
      // Refresh the session so the navbar and @handle everywhere pick up the change
      await update();
      onSaved({ username: data.username, avatarUrl: data.avatarUrl, bannerUrl: data.bannerUrl });
      toast.success("Profile updated");
      onOpenChange(false);
    } catch (error) {
      toast.error("Couldn't save", { description: error instanceof Error ? error.message : "Please try again" });
    } finally {
      setSaving(false);
    }
  };

  const usernameHint: Record<UsernameState, string> = {
    same: "Your public handle, shown as @username.",
    checking: "Checking…",
    available: "Available!",
    taken: "That username is taken.",
    invalid: "3–20 characters: letters, numbers, _ or .",
  };

  const hasAvatar = avatar.kind === "new" || (avatar.kind === "keep" && !!profile.avatarUrl);
  const hasBanner = banner.kind === "new" || (banner.kind === "keep" && !!profile.bannerUrl);

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-head text-2xl">Edit profile</DialogTitle>
          <DialogDescription>Change your photo, cover image and username.</DialogDescription>
        </DialogHeader>

        <form onSubmit={save} className="space-y-6">
          <input
            ref={bannerInput}
            type="file"
            accept={ALLOWED_IMAGE_MIME.join(",")}
            className="hidden"
            onChange={(e) => {
              pick(e.target.files?.[0], setBanner);
              e.target.value = "";
            }}
          />
          <input
            ref={avatarInput}
            type="file"
            accept={ALLOWED_IMAGE_MIME.join(",")}
            className="hidden"
            onChange={(e) => {
              pick(e.target.files?.[0], setAvatar);
              e.target.value = "";
            }}
          />

          {/* Cover + photo preview */}
          <div>
            <div
              className={cn("bg-dots relative h-28 overflow-hidden rounded border-2 bg-pop-blue bg-cover bg-center sm:h-32")}
              style={bannerSrc ? { backgroundImage: `url("${bannerSrc}")` } : undefined}
            >
              <div className="absolute right-2 bottom-2 flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => bannerInput.current?.click()} disabled={saving}>
                  <ImagePlus /> {hasBanner ? "Change cover" : "Add cover"}
                </Button>
                {hasBanner && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="Remove cover"
                    onClick={() => setBanner(profile.bannerUrl ? { kind: "remove" } : { kind: "keep" })}
                    disabled={saving}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </div>
            <div className="-mt-10 flex items-end gap-3 px-4">
              <button
                type="button"
                onClick={() => avatarInput.current?.click()}
                disabled={saving}
                className="group relative rounded-full"
                aria-label="Change profile photo"
              >
                <UserAvatar
                  username={username || profile.username}
                  src={avatarSrc}
                  className="size-20 shadow-md"
                  fallbackClassName="text-3xl"
                  px={192}
                />
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Camera className="size-6" />
                </span>
              </button>
              <div className="flex gap-2 pb-1">
                <Button type="button" size="sm" variant="outline" onClick={() => avatarInput.current?.click()} disabled={saving}>
                  <Camera /> {hasAvatar ? "Change photo" : "Add photo"}
                </Button>
                {hasAvatar && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="Remove photo"
                    onClick={() => setAvatar(profile.avatarUrl ? { kind: "remove" } : { kind: "keep" })}
                    disabled={saving}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Username */}
          <div className="space-y-2">
            <Label htmlFor="edit-username" className="font-head text-sm">
              Username
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-head text-muted-foreground">@</span>
              <Input
                id="edit-username"
                value={username}
                maxLength={20}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
                className="h-11 pl-8 text-base"
                disabled={saving}
                aria-invalid={usernameState === "taken" || usernameState === "invalid"}
                aria-describedby="edit-username-hint"
              />
            </div>
            <p
              id="edit-username-hint"
              className={cn(
                "text-sm",
                usernameState === "taken" || usernameState === "invalid"
                  ? "text-destructive"
                  : usernameState === "available"
                    ? "text-green-700"
                    : "text-muted-foreground"
              )}
            >
              {usernameHint[usernameState]}
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSave}>
              {saving && <Spinner />} {saving ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
