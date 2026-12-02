"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, AtSign, Check, X } from "lucide-react";
import { AuthShell, FormAlert, FormField, PasswordField } from "../components/AuthShell";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { startNavigationProgress } from "../components/NavigationProgress";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [usernameState, setUsernameState] = useState<"idle" | "checking" | "available" | "taken" | "invalid">("idle");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const router = useRouter();

  // Live "is this username free?" check (debounced)
  useEffect(() => {
    const u = username.trim().toLowerCase();
    if (!u) return setUsernameState("idle");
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
  }, [username]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (usernameState === "taken" || usernameState === "invalid") {
      setError(usernameState === "taken" ? "That username is taken" : "Username must be 3–20 characters: letters, numbers, _ or .");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");

      setSuccess(true);
      setTimeout(() => {
        startNavigationProgress("/login");
        router.push("/login");
      }, 1500);
    } catch (err: unknown) {
      console.error("Registration error:", err);
      setError(err instanceof Error ? err.message : "Registration failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      title="Join PopReels"
      subtitle="Create a free account and post your first reel."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-head underline underline-offset-4 hover:text-muted-foreground">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && <FormAlert kind="error">{error}</FormAlert>}
        {success && <FormAlert kind="success">Account created! Taking you to login…</FormAlert>}

        <FormField
          id="email"
          label="Email"
          type="email"
          placeholder="you@example.com"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <div className="space-y-2">
          <FormField
            id="username"
            label="Username"
            placeholder="yourname"
            autoComplete="username"
            value={username}
            maxLength={20}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
            aria-invalid={usernameState === "taken" || usernameState === "invalid"}
            aria-describedby="username-hint"
            required
          />
          <p id="username-hint" className="flex items-center gap-1.5 text-xs font-medium">
            {usernameState === "idle" && (
              <span className="flex items-center gap-1 text-muted-foreground">
                <AtSign className="size-3.5" /> This is how people find and mention you.
              </span>
            )}
            {usernameState === "checking" && <span className="text-muted-foreground">Checking…</span>}
            {usernameState === "available" && (
              <span className="flex items-center gap-1 text-green-700">
                <Check className="size-3.5" strokeWidth={3} /> @{username} is available
              </span>
            )}
            {usernameState === "taken" && (
              <span className="flex items-center gap-1 text-destructive">
                <X className="size-3.5" strokeWidth={3} /> @{username} is taken
              </span>
            )}
            {usernameState === "invalid" && (
              <span className="text-destructive">3–20 characters: letters, numbers, _ or .</span>
            )}
          </p>
        </div>
        <PasswordField
          id="password"
          label="Password"
          placeholder="At least 6 characters"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <PasswordField
          id="confirmPassword"
          label="Confirm password"
          placeholder="Type it again"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />

        <Button type="submit" size="lg" className="w-full" disabled={isLoading || success}>
          {isLoading ? (
            <>
              <Spinner /> Creating account…
            </>
          ) : (
            <>
              Create account <ArrowRight />
            </>
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
