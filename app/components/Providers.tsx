"use client";

import { ImageKitProvider } from "@imagekit/next";
import { SessionProvider } from "next-auth/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { NavigationProgress } from "./NavigationProgress";

const urlEndPoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT!;

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider refetchInterval={5 * 60}>
      <ImageKitProvider urlEndpoint={urlEndPoint}>
        <TooltipProvider delayDuration={300}>
          <NavigationProgress />
          {children}
        </TooltipProvider>
      </ImageKitProvider>
    </SessionProvider>
  );
}
