import type { Metadata } from "next";
import { martianMono } from "./fonts/martian-mono";
import "./globals.css";
import { PostHogProvider } from "@/components/PostHogProvider";

export const metadata: Metadata = {
  metadataBase: new URL("https://app.51ultron.com"),
  title: "Ultron - AI Business Operating System",
  description: "Run your entire business with AI agents. Sales, content, and operations on autopilot.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${martianMono.variable} bg-background text-text-primary font-body antialiased min-h-screen`}>
        <PostHogProvider>
          {children}
        </PostHogProvider>
      </body>
    </html>
  );
}
