"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/lib/supabase";
// Sidebar hidden — navigation now lives inside ChatInterface
// import Sidebar from "@/components/Sidebar";
import FreePlanBanner from "@/components/FreePlanBanner";
import ProfileWarningBanner from "@/components/ProfileWarningBanner";
import MobileBlocker from "@/components/MobileBlocker";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [loading, setLoading] = useState(true);
  const isOnChat = pathname.startsWith("/dashboard/chat");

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

      {/* App content — sidebar hidden; navigation lives inside ChatInterface */}
      {/* <Sidebar /> */}
      <main className="flex-1 relative z-10 flex flex-col overflow-hidden">
        {/* Top header bar — shows on non-chat pages */}
        {!isOnChat && (
          <div className="flex items-center gap-3 px-4 py-2.5 border-b border-[rgba(255,255,255,0.06)] bg-[#0A0A0A] flex-shrink-0">
            <div className="flex items-center gap-2.5">
              <Image src="/logo.png" alt="Ultron" width={20} height={20} className="flex-shrink-0" />
            </div>
            <div className="w-px h-4 bg-[rgba(255,255,255,0.1)]" />
            <Link
              href="/dashboard/chat"
              className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-[rgba(255,255,255,0.04)] transition-colors text-[rgba(255,255,255,0.5)] hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="text-sm">Back to sessions</span>
            </Link>
          </div>
        )}
        <FreePlanBanner />
        <ProfileWarningBanner />
        <div className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {children}
        </div>
      </main>
    </div>
  );
}
