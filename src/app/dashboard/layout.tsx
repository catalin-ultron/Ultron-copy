"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Sidebar from "@/components/Sidebar";
import FreePlanBanner from "@/components/FreePlanBanner";
import ProfileWarningBanner from "@/components/ProfileWarningBanner";
import MobileBlocker from "@/components/MobileBlocker";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Middleware handles auth + onboarding server-side.
    // This is a lightweight client-side fallback.
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        router.push("/login");
        return;
      }
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        router.push("/login");
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-text-secondary text-sm">Loading workspace...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden relative">
      {/* Block mobile users after onboarding */}
      <MobileBlocker />

      {/* Ambient glow */}
      <div className="ambient-glow" />

      {/* App content */}
      <Sidebar />
      <main className="flex-1 relative z-10 flex flex-col overflow-hidden">
        <FreePlanBanner />
        <ProfileWarningBanner />
        <div className="flex-1 overflow-y-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
