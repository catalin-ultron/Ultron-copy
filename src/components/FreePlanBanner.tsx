"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { AlertTriangle, X } from "lucide-react";

export default function FreePlanBanner() {
  const [show, setShow] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    async function check() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("plan, credit_balance")
        .eq("id", session.user.id)
        .single();

      if (!profile) return;

      const balance = profile.credit_balance ?? 0;
      const plan = profile.plan || "free";

      if (plan !== "free" || balance > 0) return;

      // Count total user messages to determine if free trial is exhausted
      const { data: convs } = await supabase
        .from("conversations")
        .select("id")
        .eq("user_id", session.user.id);

      if (convs && convs.length > 0) {
        const convIds = convs.map((c: { id: string }) => c.id);
        const { count } = await supabase
          .from("messages")
          .select("id", { count: "exact", head: true })
          .in("conversation_id", convIds)
          .eq("role", "user");

        // Only show banner after 5 free messages are used up
        if ((count || 0) >= 5) {
          setShow(true);
        }
      }
    }
    check();
  }, []);

  if (!show || dismissed) return null;

  return (
    <div className="relative flex items-center gap-3 px-4 py-2.5 bg-[rgba(218,78,36,0.12)] border-b border-[rgba(218,78,36,0.2)]">
      <AlertTriangle className="w-4 h-4 text-[#DA4E24] shrink-0" />
      <p className="text-xs text-[rgba(255,255,255,0.7)] flex-1">
        <span className="font-medium text-white">Free trial limit reached.</span>{" "}
        Add AI credits to continue using chat and agent features.{" "}
        <Link
          href="/dashboard/settings"
          className="text-[#DA4E24] hover:text-[#E8622C] font-medium underline underline-offset-2"
        >
          Go to Settings
        </Link>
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
