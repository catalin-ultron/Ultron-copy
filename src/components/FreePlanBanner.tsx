"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { AlertTriangle, X } from "lucide-react";

type BannerMode = "free_tasks_exhausted" | "paid_credits_exhausted" | null;

export default function FreePlanBanner() {
  const [mode, setMode] = useState<BannerMode>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    async function check() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("plan")
        .eq("id", session.user.id)
        .single();

      if (!profile) return;

      const plan = profile.plan || "free";

      // Read credit_balance via service-role API to avoid RLS issues
      let balance = 0;
      try {
        const res = await fetch("/api/credits/balance", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          balance = data.balance ?? 0;
        }
      } catch { /* ignore */ }

      if (plan === "free") {
        // Free plan: check if 5 tasks have been used
        const { count } = await supabase
          .from("mc_tasks")
          .select("id", { count: "exact", head: true })
          .eq("user_id", session.user.id);

        if ((count || 0) >= 5) {
          setMode("free_tasks_exhausted");
        }
      } else {
        // Paid plan: check if credits have run out
        if (balance <= 0) {
          setMode("paid_credits_exhausted");
        }
      }
    }
    check();
  }, []);

  if (!mode || dismissed) return null;

  return (
    <div className="relative flex items-center gap-3 px-4 py-2.5 bg-[rgba(218,78,36,0.12)] border-b border-[rgba(218,78,36,0.2)]">
      <AlertTriangle className="w-4 h-4 text-[#DA4E24] shrink-0" />
      <p className="text-xs text-[rgba(255,255,255,0.7)] flex-1">
        {mode === "free_tasks_exhausted" ? (
          <>
            <span className="font-medium text-white">{"You've used your 5 free tasks."}</span>{" "}
            Upgrade to Pro to keep your agents running.{" "}
            <Link
              href="/dashboard/settings"
              className="text-[#DA4E24] hover:text-[#E8622C] font-medium underline underline-offset-2"
            >
              Upgrade to Pro
            </Link>
          </>
        ) : (
          <>
            <span className="font-medium text-white">{"You've used all your AI credits."}</span>{" "}
            Top up to keep your agents running.{" "}
            <Link
              href="/dashboard/settings"
              className="text-[#DA4E24] hover:text-[#E8622C] font-medium underline underline-offset-2"
            >
              Buy Credits
            </Link>
          </>
        )}
      </p>
      <button
        onClick={() => setDismissed(true)}
        className="p-1 text-[rgba(255,255,255,0.3)] hover:text-white transition-colors shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
