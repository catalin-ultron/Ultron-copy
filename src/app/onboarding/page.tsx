"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { AlertCircle, ArrowUp } from "lucide-react";

export default function OnboardingPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState<"business" | "description">("business");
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

  function handleBusinessNext(e: React.FormEvent) {
    e.preventDefault();
    setStep("description");
  }

  async function handleFinish(e: React.FormEvent) {
    e.preventDefault();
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

  if (loading) {
    return (
      <div className="h-screen bg-[#0A0A0A] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const firstName = fullName.split(" ")[0];

  return (
    <div className="h-screen bg-[#0A0A0A] flex flex-col items-center justify-center px-4 relative overflow-hidden">
      {/* Background video */}
      <img
        src="/hero-background.png"
        alt=""
        className="sm:hidden absolute inset-0 w-full h-full object-cover"
      />
      <video
        autoPlay
        muted
        loop
        playsInline
        controls={false}
        disablePictureInPicture
        preload="auto"
        className="hidden sm:block absolute inset-0 w-full h-full object-cover pointer-events-none [&::-webkit-media-controls]:!hidden [&::-webkit-media-controls-enclosure]:!hidden [&::-webkit-media-controls-panel]:!hidden [&::-webkit-media-controls-start-playback-button]:!hidden"
        style={{ WebkitAppearance: "none" } as React.CSSProperties}
      >
        <source src="/hero-background-video.mp4" type="video/mp4" />
      </video>
      <div className="absolute inset-0 bg-black/30" />

      <div className="relative z-10 w-full max-w-[440px] sm:max-w-[600px] flex flex-col items-center">
        {/* Header */}
        <div className="flex items-center gap-3 sm:gap-5 mb-10 sm:mb-14">
          <Image src="/logo.png" alt="Ultron" width={40} height={40} className="rounded-xl flex-shrink-0 sm:hidden" />
          <Image src="/logo.png" alt="Ultron" width={72} height={72} className="rounded-2xl flex-shrink-0 hidden sm:block" />
          <h1 className="text-white text-[1.65rem] sm:text-5xl font-semibold whitespace-nowrap" style={{ fontFamily: "Outfit, sans-serif" }}>
            {firstName ? `Welcome, ${firstName}` : "Welcome"}
          </h1>
        </div>

        <p className="text-sm sm:text-base text-white/50 text-center mb-8">
          Tell me a bit about your business so I can tailor everything to your needs.
        </p>

        {error && (
          <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 mb-5 w-full">
            <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
            <p className="text-xs text-red-300">{error}</p>
          </div>
        )}

        {step === "business" && (
          <form onSubmit={handleBusinessNext} className="w-full">
            <div className="relative bg-[#0c0c0c] rounded-full border border-[#1a1a1a] pl-4 sm:pl-6 pr-2 sm:pr-3 py-2 sm:py-3 flex items-center gap-2">
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="flex-1 bg-transparent text-base text-white placeholder:text-white/50 outline-none"
                placeholder="Business name"
                autoFocus
              />
              <button
                type="submit"
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white flex items-center justify-center hover:bg-white/90 transition-colors flex-shrink-0"
              >
                <ArrowUp className="w-4 h-4 text-black" />
              </button>
            </div>
          </form>
        )}

        {step === "description" && (
          <form onSubmit={handleFinish} className="w-full">
            <div className="relative bg-[#0c0c0c] rounded-2xl border border-[#1a1a1a] pl-4 sm:pl-6 pr-2 sm:pr-3 py-3 sm:py-4 flex items-end gap-2">
              <textarea
                value={businessDescription}
                onChange={(e) => setBusinessDescription(e.target.value)}
                className="flex-1 bg-transparent text-base text-white placeholder:text-white/50 outline-none resize-none min-h-[60px]"
                placeholder="What does your business do?"
                autoFocus
                rows={2}
              />
              <button
                type="submit"
                disabled={saving}
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white flex items-center justify-center hover:bg-white/90 transition-colors flex-shrink-0 disabled:opacity-40 mb-0.5"
              >
                {saving ? (
                  <div className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                ) : (
                  <ArrowUp className="w-4 h-4 text-black" />
                )}
              </button>
            </div>
          </form>
        )}

        <p className="text-xs sm:text-sm text-white/40 text-center mt-6">
          You can always update this later in your profile settings.
        </p>
      </div>
    </div>
  );
}
