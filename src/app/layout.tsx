import type { Metadata } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

export const metadata: Metadata = {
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
      <body className="bg-background text-text-primary font-body antialiased min-h-screen">
        {children}
        <SpeedInsights />
      </body>
    </html>
  );
}
