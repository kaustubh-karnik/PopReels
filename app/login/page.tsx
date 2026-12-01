"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { AuthShell, FormAlert, FormField, PasswordField } from "../components/AuthShell";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  // Return to the page that sent the user here (e.g. a shared reel link). Same-site paths only.
  const callbackUrl = searchParams.get("callbackUrl") ?? "";
  const redirectTo = callbackUrl.startsWith("/") && !callbackUrl.startsWith("//") ? callbackUrl : "/home";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const result = await signIn("credentials", { email, password, redirect: false });
      if (result?.error) {
        setError("Invalid email or password");
      } else {
        // Full page load, not router.push: the client router may hold a "go to /login" answer for
        // /home that it prefetched while you were logged out. A real navigation asks the server fresh.
        window.location.assign(redirectTo);
      }
    } catch (err) {
      console.error("Login error:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back!"
      subtitle="Log in to catch up on the latest reels."
      footer={
        <>
          New to PopReels?{" "}
          <Link href="/register" className="font-head underline underline-offset-4 hover:text-muted-foreground">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && <FormAlert kind="error">{error}</FormAlert>}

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
        <PasswordField
          id="password"
          label="Password"
          placeholder="Your password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
          {isLoading ? (
            <>
              <Spinner /> Logging in…
            </>
          ) : (
            <>
              Log in <ArrowRight />
            </>
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
