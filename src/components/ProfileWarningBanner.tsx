"use client";

import { useEffect, useState } from "react";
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

      // Core onboarding fields — only show banner if none of the key fields are filled
      const coreFields = [
        profile.business_name,
        profile.industry,
        profile.strategy,
        profile.icp_template,
      ];
      const filled = coreFields.filter(Boolean).length;

      // Only show if user hasn't started profile at all (0-1 core fields)
      if (filled <= 1) {
        setShow(true);
      }
    }
    check();
  }, []);

  if (!show || dismissed) return null;

  return (
    <div className="relative flex items-center gap-3 px-4 py-2 border-b border-[rgba(255,255,255,0.06)]">
      <p className="text-sm text-[rgba(255,255,255,0.6)] flex-1">
        Ultron works better when it knows your business.{" "}
        <button
          onClick={() => window.dispatchEvent(new CustomEvent("open-profile-modal"))}
          className="text-white hover:text-[rgba(255,255,255,0.7)] font-medium underline underline-offset-2"
        >
          Complete your profile
        </button>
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
