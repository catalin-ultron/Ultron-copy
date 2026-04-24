import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import PostHogProvider from "@/components/analytics/PostHogProvider";
import IdentifyUser from "@/components/analytics/IdentifyUser";

export const metadata: Metadata = {
  metadataBase: new URL("https://app.51ultron.com"),
  title: "Ultron - AI Business Operating System",
  description: "Run your entire business with AI agents. Sales, content, and operations on autopilot.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-background text-text-primary font-body antialiased min-h-screen">
        <Suspense fallback={null}>
          <PostHogProvider>
            <IdentifyUser />
            {children}
          </PostHogProvider>
        </Suspense>
      </body>
    </html>
  );
}
