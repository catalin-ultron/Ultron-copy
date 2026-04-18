import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ultron — Investment Opportunity",
  description: "Pre-Seed investment overview for Ultron, the AI Business Operating System.",
};

export default function DealLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
