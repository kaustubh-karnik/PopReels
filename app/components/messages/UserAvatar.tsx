import { Users } from "lucide-react";
import { Avatar, AvatarBadge, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { avatarColor, profileImageUrl } from "@/lib/video";
import { cn } from "@/lib/utils";

/**
 * A user's profile photo, or (when they have none, or it fails to load) their initial on a
 * stable colour. Optional green "online" dot.
 */
export function UserAvatar({
  username,
  src,
  online,
  className,
  fallbackClassName,
  group,
  px = 96,
}: {
  username: string;
  src?: string | null;
  online?: boolean;
  className?: string;
  fallbackClassName?: string;
  group?: boolean;
  /** Pixel size to fetch the photo at (about 2× the rendered size) */
  px?: number;
}) {
  return (
    <Avatar className={cn("size-11 shrink-0", className)}>
      {src && !group && <AvatarImage src={profileImageUrl(src, px)} alt={`@${username}`} />}
      <AvatarFallback className={cn("font-head text-black", group ? "bg-pop-orange" : avatarColor(username), fallbackClassName)}>
        {group ? <Users className="size-5" /> : username.charAt(0).toUpperCase() || "?"}
      </AvatarFallback>
      {online && <AvatarBadge className="size-3.5! border-2 border-black bg-pop-green ring-0" aria-label="Online" />}
    </Avatar>
  );
}
