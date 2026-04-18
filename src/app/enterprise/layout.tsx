import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ultron — Enterprise",
  description: "Delegate 70% of GTM work to AI. Scale results without scaling headcount.",
};

export default function EnterpriseLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
