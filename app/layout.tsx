import type { Metadata } from "next";
import { Archivo_Black, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { Toaster } from "sonner";
import Providers from "./components/Providers";
import Footer from "./components/Footer";

// Neobrutalism fonts: Archivo Black for headings, Space Grotesk for body text
const archivoBlack = Archivo_Black({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-head",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const ICON_VERSION = "2";

export const metadata: Metadata = {
  title: {
    default: "PopReels — short videos, loud vibes",
    template: "%s · PopReels",
  },
  description: "Upload, share and binge short-form vertical videos on PopReels.",
  metadataBase: new URL("https://popreels.kaustubhkarnik.dev"),
  // Link previews (LinkedIn, X, Slack...). Image is 2400x1254: 1.91:1, the 1200x627 LinkedIn recommends, at 2x for sharpness.
  openGraph: {
    type: "website",
    url: "/",
    siteName: "PopReels",
    title: "PopReels — short videos, loud vibes",
    description: "Upload, share and binge short-form vertical videos on PopReels.",
    images: [{ url: "/og-image.png?v=3", width: 2400, height: 1254, alt: "PopReels — short videos, loud vibes" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/og-image.png?v=3"],
  },
  // Icons live in public/ and are linked with a version query so browsers that cached the old
  // default favicon fetch the new one. Bump ICON_VERSION whenever the icon files change.
  icons: {
    icon: [
      { url: `/favicon.ico?v=${ICON_VERSION}`, sizes: "any" },
      { url: `/icon.png?v=${ICON_VERSION}`, type: "image/png", sizes: "512x512" },
    ],
    shortcut: `/favicon.ico?v=${ICON_VERSION}`,
    apple: { url: `/apple-icon.png?v=${ICON_VERSION}`, sizes: "180x180" },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${archivoBlack.variable} ${spaceGrotesk.variable} flex min-h-screen flex-col overflow-x-clip`}>
        <Providers>
          <div className="flex flex-1 flex-col">{children}</div>
          <Footer />
        </Providers>
        <Toaster
          position="bottom-right"
          toastOptions={{
            unstyled: true,
            classNames: {
              toast:
                "flex w-full items-start gap-3 rounded border-2 border-black bg-card p-4 font-sans text-sm shadow-md",
              title: "font-head text-base",
              description: "text-muted-foreground",
              success: "bg-pop-green",
              error: "bg-pop-pink",
              info: "bg-pop-blue",
            },
          }}
        />
      </body>
    </html>
  );
}
