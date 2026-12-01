import { Users } from "lucide-react";
import { Avatar, AvatarBadge, AvatarFallback } from "@/components/ui/avatar";
import { avatarColor } from "@/lib/video";
import { cn } from "@/lib/utils";

/** Initial-letter avatar with a stable colour and optional green "online" dot. */
export function UserAvatar({
  username,
  online,
  className,
  group,
}: {
  username: string;
  online?: boolean;
  className?: string;
  group?: boolean;
}) {
  return (
    <Avatar className={cn("size-11 shrink-0", className)}>
      <AvatarFallback className={cn("font-head text-black", group ? "bg-pop-orange" : avatarColor(username))}>
        {group ? <Users className="size-5" /> : username.charAt(0).toUpperCase()}
      </AvatarFallback>
      {online && <AvatarBadge className="size-3.5! border-2 border-black bg-pop-green ring-0" aria-label="Online" />}
    </Avatar>
  );
}
