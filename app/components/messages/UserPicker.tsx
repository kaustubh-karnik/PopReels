"use client";

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import type { ChatUser } from "@/lib/messaging-types";
import { cn } from "@/lib/utils";
import { UserAvatar } from "./UserAvatar";

export type PickedUser = Pick<ChatUser, "_id" | "username">;

/** Search users by username and pick one or more. Results come from the server (no client filtering). */
export function UserPicker({
  selected,
  onChange,
  exclude = [],
  max,
  placeholder = "Search by username…",
}: {
  selected: PickedUser[];
  onChange: (users: PickedUser[]) => void;
  exclude?: string[];
  max?: number;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ChatUser[]>([]);
  const [loading, setLoading] = useState(false);

  // Debounced server search
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }
    setLoading(true);
    const controller = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/users/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then((data: ChatUser[]) => setResults(data))
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 200);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [query]);

  const isSelected = (id: string) => selected.some((u) => u._id === id);
  const toggle = (user: PickedUser) => {
    if (isSelected(user._id)) onChange(selected.filter((u) => u._id !== user._id));
    else if (!max || selected.length < max) onChange([...selected, { _id: user._id, username: user.username }]);
  };

  const visible = results.filter((u) => !exclude.includes(u._id));

  return (
    <div className="space-y-3">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((u) => (
            <Badge key={u._id} className="h-auto gap-1.5 py-1 pr-1 pl-2.5 text-sm">
              @{u.username}
              <button
                type="button"
                onClick={() => toggle(u)}
                className="rounded p-0.5 hover:bg-black/15"
                aria-label={`Remove ${u.username}`}
              >
                <X className="size-3.5!" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      <Command shouldFilter={false} className="rounded border-2 bg-card shadow-sm">
        <CommandInput value={query} onValueChange={setQuery} placeholder={placeholder} autoFocus />
        <CommandList className="max-h-64">
          {query.trim() && !loading && <CommandEmpty>No users found</CommandEmpty>}
          {loading && (
            <div className="flex justify-center py-6">
              <Spinner className="size-5" />
            </div>
          )}
          {!loading && visible.length > 0 && (
            <CommandGroup>
              {visible.map((u) => (
                <CommandItem key={u._id} value={u._id} onSelect={() => toggle(u)} className="gap-3 py-2">
                  <UserAvatar username={u.username} src={u.avatarUrl} online={u.online} className="size-9" />
                  <span className="font-medium">@{u.username}</span>
                  <span
                    className={cn(
                      "ml-auto flex size-5 items-center justify-center rounded border-2",
                      isSelected(u._id) ? "bg-primary" : "bg-card"
                    )}
                  >
                    {isSelected(u._id) && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {!query.trim() && <p className="px-4 py-6 text-center text-sm text-muted-foreground">Type a username to find people</p>}
        </CommandList>
      </Command>
    </div>
  );
}
