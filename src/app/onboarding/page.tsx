"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
} from "lucide-react";
const PLATFORM_OPTIONS = [
  "LinkedIn",
  "Twitter",
  "Instagram",
  "Substack",
  "Blog",
  "Email",
];

export default function OnboardingPage() {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1
  const [fullName, setFullName] = useState("");

  // Step 2
  const [businessName, setBusinessName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [businessDescription, setBusinessDescription] = useState("");
  const [icpDescription, setIcpDescription] = useState("");
  const [voiceTone, setVoiceTone] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([]);

  // Step 3
  const [workspaceCode, setWorkspaceCode] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return; // middleware will redirect

      setUserId(session.user.id);

      try {
        const res = await fetch("/api/profile", {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });
        if (res.ok) {
          const { profile } = await res.json();
          if (profile) {
            setFullName(
              profile.full_name || session.user.user_metadata?.full_name || ""
            );
            setBusinessName(profile.business_name || "");
            setWebsiteUrl(profile.website_url || "");
            setBusinessDescription(profile.business_description || "");
            setIcpDescription(profile.icp_description || "");
            setVoiceTone(profile.voice_tone || "");
            setPlatforms(profile.platforms || []);
            setWorkspaceCode(profile.workspace_code || "");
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

  async function handleStep1Continue() {
    if (!fullName.trim() || !userId) return;
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/onboarding", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: JSON.stringify({ full_name: fullName.trim() }),
      });
      if (!res.ok) {
        const err = await res.json();
        console.error("Step 1 save failed:", err.error);
      }
    } catch (err) {
      console.error("Step 1 save failed:", err);
    }
    setSaving(false);
    setStep(2);
  }

  async function handleStep2Continue() {
    if (!userId) return;
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/onboarding", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: JSON.stringify({
          business_name: businessName || null,
          website_url: websiteUrl || null,
          business_description: businessDescription || null,
          icp_description: icpDescription || null,
          voice_tone: voiceTone || null,
          platforms: platforms.length > 0 ? platforms : null,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        console.error("Step 2 save failed:", err.error);
      }
    } catch (err) {
      console.error("Step 2 save failed:", err);
    }
    setSaving(false);
    setStep(3);
  }

  async function handleFinish() {
    if (!userId) return;
    setSaving(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
      });
      if (!res.ok) {
        const err = await res.json();
        console.error("Failed to complete onboarding:", err.error);
        setError(err.error || "Failed to complete onboarding");
        setSaving(false);
        return;
      }
      // Only navigate on success — go straight to chat
      window.location.href = "/dashboard/chat";
    } catch (err) {
      console.error("Failed to complete onboarding:", err);
      setError("Network error. Please try again.");
      setSaving(false);
    }
  }

  function handleCopyCode() {
    if (!workspaceCode) return;
    navigator.clipboard.writeText(workspaceCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function togglePlatform(platform: string) {
    setPlatforms((prev) =>
      prev.includes(platform)
        ? prev.filter((p) => p !== platform)
        : [...prev, platform]
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#000000] flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-[#DA4E24] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#000000] flex items-center justify-center px-4 py-12 relative">
      <div className="ambient-glow" />

      <div className="w-full max-w-[480px] relative z-10">
        {/* Logo */}
        <div className="text-center mb-6">
          <Image
            src="/newlogo.png"
            alt="Ultron"
            width={48}
            height={48}
            className="mx-auto mb-4"
          />
        </div>

        {/* Progress bar */}
        <div className="flex items-center gap-2 mb-2 max-w-[200px] mx-auto">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1 rounded-full flex-1 transition-all duration-300 ${
                s <= step ? "bg-[#DA4E24]" : "bg-[rgba(255,255,255,0.08)]"
              }`}
            />
          ))}
        </div>
        <p className="text-center text-xs text-[rgba(255,255,255,0.25)] mb-8">
          Step {step} of 3
        </p>

        {/* Card */}
        <div className="bg-[#0A0A0A] border border-[rgba(255,255,255,0.08)] rounded-xl p-8">
          {/* === STEP 1: Welcome === */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="text-center">
                <h2 className="text-2xl font-heading font-bold text-white mb-2">
                  Welcome to Ultron
                </h2>
                <p className="text-sm text-[rgba(255,255,255,0.4)]">
                  Your AI business operating system. Let&apos;s set you up in 60
                  seconds.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                  What should we call you?
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-[#000000] border border-[rgba(255,255,255,0.08)] rounded-[10px] px-4 py-2.5 text-white placeholder-[rgba(255,255,255,0.2)] outline-none transition-all duration-200 focus:border-[#DA4E24] focus:shadow-[0_0_0_3px_rgba(218,78,36,0.1)]"
                  placeholder="Your name"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleStep1Continue();
                  }}
                />
              </div>

              <button
                onClick={handleStep1Continue}
                disabled={!fullName.trim() || saving}
                className="w-full py-2.5 px-5 rounded-xl font-medium text-white transition-all duration-200 flex items-center justify-center gap-2 bg-[#DA4E24] hover:bg-[#E8622C] hover:shadow-[0_0_24px_rgba(218,78,36,0.25)] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none disabled:hover:bg-[#DA4E24]"
              >
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    Continue
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          )}

          {/* === STEP 2: Business === */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="text-center">
                <h2 className="text-2xl font-heading font-bold text-white mb-2">
                  Tell Ultron about your business
                </h2>
                <p className="text-sm text-[rgba(255,255,255,0.4)]">
                  This helps Ultron personalize everything from outreach to
                  content to strategy.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                  Business name
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full bg-[#000000] border border-[rgba(255,255,255,0.08)] rounded-[10px] px-4 py-2.5 text-white placeholder-[rgba(255,255,255,0.2)] outline-none transition-all duration-200 focus:border-[#DA4E24] focus:shadow-[0_0_0_3px_rgba(218,78,36,0.1)]"
                  placeholder="Your company name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                  Website URL
                </label>
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  className="w-full bg-[#000000] border border-[rgba(255,255,255,0.08)] rounded-[10px] px-4 py-2.5 text-white placeholder-[rgba(255,255,255,0.2)] outline-none transition-all duration-200 focus:border-[#DA4E24] focus:shadow-[0_0_0_3px_rgba(218,78,36,0.1)]"
                  placeholder="https://yourcompany.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                  What does your business do?
                </label>
                <textarea
                  value={businessDescription}
                  onChange={(e) => setBusinessDescription(e.target.value)}
                  className="w-full bg-[#000000] border border-[rgba(255,255,255,0.08)] rounded-[10px] px-4 py-2.5 text-white placeholder-[rgba(255,255,255,0.2)] outline-none transition-all duration-200 focus:border-[#DA4E24] focus:shadow-[0_0_0_3px_rgba(218,78,36,0.1)] h-20 resize-none"
                  placeholder="e.g. We sell automation tools to marketing agencies"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                  Who is your ideal customer?
                </label>
                <textarea
                  value={icpDescription}
                  onChange={(e) => setIcpDescription(e.target.value)}
                  className="w-full bg-[#000000] border border-[rgba(255,255,255,0.08)] rounded-[10px] px-4 py-2.5 text-white placeholder-[rgba(255,255,255,0.2)] outline-none transition-all duration-200 focus:border-[#DA4E24] focus:shadow-[0_0_0_3px_rgba(218,78,36,0.1)] h-20 resize-none"
                  placeholder="e.g. Marketing agency owners doing $500K-$5M revenue"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                  What tone should Ultron use?
                </label>
                <input
                  type="text"
                  value={voiceTone}
                  onChange={(e) => setVoiceTone(e.target.value)}
                  className="w-full bg-[#000000] border border-[rgba(255,255,255,0.08)] rounded-[10px] px-4 py-2.5 text-white placeholder-[rgba(255,255,255,0.2)] outline-none transition-all duration-200 focus:border-[#DA4E24] focus:shadow-[0_0_0_3px_rgba(218,78,36,0.1)]"
                  placeholder="e.g., Professional, conversational, witty, authoritative..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                  Which platforms do you use?
                </label>
                <div className="flex flex-wrap gap-2">
                  {PLATFORM_OPTIONS.map((platform) => {
                    const isActive = platforms.includes(platform);
                    return (
                      <button
                        key={platform}
                        onClick={() => togglePlatform(platform)}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border ${
                          isActive
                            ? "bg-[rgba(218,78,36,0.1)] text-[#DA4E24] border-[rgba(218,78,36,0.2)]"
                            : "bg-transparent text-[rgba(255,255,255,0.3)] border-[rgba(255,255,255,0.08)] hover:text-[rgba(255,255,255,0.5)]"
                        }`}
                      >
                        {platform}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={handleStep2Continue}
                disabled={saving}
                className="w-full py-2.5 px-5 rounded-xl font-medium text-white transition-all duration-200 flex items-center justify-center gap-2 bg-[#DA4E24] hover:bg-[#E8622C] hover:shadow-[0_0_24px_rgba(218,78,36,0.25)] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none disabled:hover:bg-[#DA4E24]"
              >
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    Continue
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          )}

          {/* === STEP 3: Get Started === */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="text-center">
                <h2 className="text-2xl font-heading font-bold text-white mb-2">
                  Tell Ultron what your business needs
                </h2>
                <p className="text-sm text-[rgba(255,255,255,0.4)]">
                  Just describe what you need — Ultron will create tasks, assign
                  agents, and get to work automatically.
                </p>
              </div>

              {/* Example prompts */}
              <div className="space-y-2">
                {[
                  "Find me 50 leads in the SaaS space",
                  "Write a LinkedIn post about our new product launch",
                  "Research our top 3 competitors and summarize their pricing",
                  "Monitor our website uptime and alert me if it goes down",
                ].map((prompt) => (
                  <div
                    key={prompt}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)]"
                  >
                    <MessageCircle className="w-4 h-4 text-[rgba(255,255,255,0.2)] flex-shrink-0" />
                    <span className="text-sm text-[rgba(255,255,255,0.5)]">
                      &quot;{prompt}&quot;
                    </span>
                  </div>
                ))}
              </div>

              {/* Workspace code for Telegram (optional) */}
              {workspaceCode && (
                <div className="p-4 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)]">
                  <p className="text-xs text-[rgba(255,255,255,0.4)] mb-2">
                    Want to use Telegram instead? Your connect code:
                  </p>
                  <div className="flex items-center gap-3">
                    <code className="text-sm font-mono font-bold text-[#DA4E24]">
                      {workspaceCode}
                    </code>
                    <button
                      onClick={handleCopyCode}
                      className="p-1 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-white" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <a
                      href="https://t.me/ultron_biz_bot"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)] transition-colors flex items-center gap-1"
                    >
                      Open Bot
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#EF4444]">
                  <AlertCircle className="w-4 h-4 text-white flex-shrink-0" />
                  <p className="text-sm font-medium text-white">{error}</p>
                </div>
              )}

              <button
                onClick={handleFinish}
                disabled={saving}
                className="w-full py-2.5 px-5 rounded-xl font-medium text-white transition-all duration-200 flex items-center justify-center gap-2 bg-[#DA4E24] hover:bg-[#E8622C] hover:shadow-[0_0_24px_rgba(218,78,36,0.25)] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none disabled:hover:bg-[#DA4E24]"
              >
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    Open Chat
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
