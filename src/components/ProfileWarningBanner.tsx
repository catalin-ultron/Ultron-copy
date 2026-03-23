"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { X } from "lucide-react";

export default function ProfileWarningBanner() {
  const [show, setShow] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    async function check() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("business_name, business_description, icp_template, voice_tone, industry, strategy, platforms, competitors, company_size, company_stage, icp_description")
        .eq("id", session.user.id)
        .single();

      if (!profile) return;

      const fields = [
        profile.business_name,
        profile.business_description,
        profile.icp_template,
        profile.voice_tone,
        profile.industry,
        profile.strategy,
      ];
      const filled = fields.filter(Boolean).length;
      const completeness = Math.round((filled / fields.length) * 100);

      if (completeness < 50) {
        setShow(true);
      }
    }
    check();
  }, []);

  if (!show || dismissed) return null;

  return (
    <div className="relative flex items-center gap-3 px-4 py-2 border-b border-[rgba(255,255,255,0.06)]">
      <p className="text-xs text-[rgba(255,255,255,0.45)] flex-1">
        Ultron works better when it knows your business.{" "}
        <Link
          href="/dashboard/settings"
          className="text-white hover:text-[rgba(255,255,255,0.7)] font-medium underline underline-offset-2"
        >
          Complete your profile
        </Link>
      </p>
      <button
        onClick={() => setDismissed(true)}
        className="p-1 text-[rgba(255,255,255,0.2)] hover:text-white transition-colors shrink-0"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
}
