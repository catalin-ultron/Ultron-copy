"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { RevenueTracker } from "@/components/mission-control/RevenueTracker";
import { SeedButton } from "@/components/mission-control/SeedButton";

export default function RevenuePage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) setUserId(session.user.id);
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-56" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-20 bg-[rgba(255,255,255,0.04)] rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="p-6 lg:p-8">
        <p className="text-[rgba(255,255,255,0.4)] text-sm">
          Please sign in to view revenue data.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">
            Revenue Tracker
          </h1>
          <p className="text-[rgba(255,255,255,0.4)] text-sm mt-1">
            Stripe revenue sync and analytics
          </p>
        </div>
        <SeedButton userId={userId} />
      </div>

      <RevenueTracker userId={userId} />
    </div>
  );
}
