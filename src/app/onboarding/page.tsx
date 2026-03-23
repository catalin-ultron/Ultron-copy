"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { AlertCircle, ArrowRight } from "lucide-react";

export default function OnboardingPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessDescription, setBusinessDescription] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return;

      setUserId(session.user.id);

      try {
        const res = await fetch("/api/profile", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (res.ok) {
          const { profile } = await res.json();
          if (profile) {
            setFullName(profile.full_name || session.user.user_metadata?.full_name || "");
            setBusinessName(profile.business_name || "");
            setBusinessDescription(profile.business_description || "");
          } else {
            setFullName(session.user.user_metadata?.full_name || "");
          }
        } else {
          setFullName(session.user.user_metadata?.full_name || "");
        }
      } catch {
        setFullName(session.user.user_metadata?.full_name || "");
      }

      setLoading(false);
    });
  }, []);

  async function handleFinish() {
    if (!userId) return;
    setSaving(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      // Save profile fields
      await fetch("/api/onboarding", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          full_name: fullName.trim() || null,
          business_name: businessName.trim() || null,
          business_description: businessDescription.trim() || null,
        }),
      });

      // Mark onboarding complete
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers,
      });

      if (!res.ok) {
        const err = await res.json();
        setError(err.error || "Failed to complete onboarding");
        setSaving(false);
        return;
      }

      window.location.href = "/dashboard/chat";
    } catch (err) {
      console.error("Onboarding failed:", err);
      setError("Network error. Please try again.");
      setSaving(false);
    }
  }

  const inputCls = "w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-3 text-sm text-white placeholder-[rgba(255,255,255,0.3)] outline-none focus:border-[rgba(255,255,255,0.3)] transition-colors";
  const labelCls = "block text-xs font-medium text-[rgba(255,255,255,0.6)] mb-2";

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center px-4 relative">
      <div className="ambient-glow" />

      <div className="w-full max-w-[440px] relative z-10">
        {/* Logo */}
        <div className="flex justify-center mb-8">
          <Image
            src="/logo.png"
            alt="Ultron"
            width={64}
            height={64}
            className="rounded-2xl"
          />
        </div>

        {/* Card */}
        <div className="bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)] p-8">
          <h2 className="text-2xl font-semibold text-white mb-1">
            {fullName ? `Welcome, ${fullName.split(" ")[0]}` : "Welcome to Ultron"}
          </h2>
          <p className="text-sm text-[rgba(255,255,255,0.5)] mb-6">
            Tell me a bit about your business so I can tailor everything to your needs.
          </p>

          {error && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#EF4444] mb-5">
              <AlertCircle className="w-4 h-4 text-white flex-shrink-0" />
              <p className="text-sm font-medium text-white">{error}</p>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className={labelCls}>Your name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={inputCls}
                placeholder="Your full name"
                autoFocus
              />
            </div>

            <div>
              <label className={labelCls}>Business name</label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className={inputCls}
                placeholder="Your company name"
              />
            </div>

            <div>
              <label className={labelCls}>What does your business do?</label>
              <textarea
                value={businessDescription}
                onChange={(e) => setBusinessDescription(e.target.value)}
                className={`${inputCls} h-20 resize-none`}
                placeholder="e.g. We sell automation tools to marketing agencies"
              />
            </div>

            <button
              onClick={handleFinish}
              disabled={saving}
              className="w-full py-2.5 px-5 rounded-lg text-sm bg-white text-[#1a1a1a] hover:bg-[rgba(255,255,255,0.9)] transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-2"
            >
              {saving ? (
                <div className="w-4 h-4 border-2 border-[#1a1a1a]/30 border-t-[#1a1a1a] rounded-full animate-spin" />
              ) : (
                <>
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          <p className="text-xs text-[rgba(255,255,255,0.4)] text-center mt-5">
            You can always update this later in your profile settings.
          </p>
        </div>
      </div>
    </div>
  );
}
