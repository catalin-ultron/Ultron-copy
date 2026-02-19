"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  MessageCircle,
  Send,
} from "lucide-react";

const VOICE_OPTIONS = ["Professional", "Casual", "Direct", "Friendly"];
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
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1
  const [fullName, setFullName] = useState("");

  // Step 2
  const [businessName, setBusinessName] = useState("");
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
      // Only navigate on success
      window.location.href = "/dashboard";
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
          <div
            className="inline-flex items-center justify-center w-12 h-12 rounded-xl mb-4"
            style={{
              background:
                "linear-gradient(180deg, #FF8918 0%, #A22904 30%, #000000 50%, #0098F3 100%)",
            }}
          >
            <div className="w-9 h-9 rounded-lg bg-[#000000] flex items-center justify-center">
              <div className="ai-star-sm" />
            </div>
          </div>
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
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setVoiceOpen(!voiceOpen)}
                    className="w-full bg-[#000000] border border-[rgba(255,255,255,0.08)] rounded-[10px] px-4 py-2.5 text-left flex items-center justify-between outline-none transition-all duration-200 focus:border-[#DA4E24] focus:shadow-[0_0_0_3px_rgba(218,78,36,0.1)]"
                  >
                    <span
                      className={
                        voiceTone
                          ? "text-white"
                          : "text-[rgba(255,255,255,0.2)]"
                      }
                    >
                      {voiceTone || "Select a tone"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[rgba(255,255,255,0.3)] transition-transform ${voiceOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                  {voiceOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-[#0A0A0A] border border-[rgba(255,255,255,0.08)] rounded-lg overflow-hidden z-10">
                      {VOICE_OPTIONS.map((option) => (
                        <button
                          key={option}
                          onClick={() => {
                            setVoiceTone(option);
                            setVoiceOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                            voiceTone === option
                              ? "text-[#DA4E24] bg-[rgba(218,78,36,0.05)]"
                              : "text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)]"
                          }`}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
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

          {/* === STEP 3: Connect Channel === */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="text-center">
                <h2 className="text-2xl font-heading font-bold text-white mb-2">
                  Where do you want to talk to Ultron?
                </h2>
                <p className="text-sm text-[rgba(255,255,255,0.4)]">
                  Ultron works best on messaging apps. Connect one now or skip
                  and chat on the web.
                </p>
              </div>

              {/* Channel cards — same pattern as dashboard Get Started cards */}
              <div className="grid grid-cols-2 gap-3">
                {/* Telegram */}
                <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-[rgba(0,152,243,0.1)] border border-[rgba(0,152,243,0.2)] flex items-center justify-center">
                    <Send className="w-5 h-5 text-[#0098F3]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-heading font-semibold text-white">
                      Telegram
                    </h3>
                    <p className="text-xs text-[rgba(255,255,255,0.35)] mt-1">
                      Open the bot and send your connect code
                    </p>
                  </div>
                  <a
                    href="https://t.me/ultron_biz_bot"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 w-full text-xs font-medium py-2 rounded-lg bg-[rgba(0,152,243,0.1)] text-[#0098F3] border border-[rgba(0,152,243,0.2)] hover:bg-[rgba(0,152,243,0.15)] transition-colors"
                  >
                    Open Telegram
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {/* WhatsApp */}
                <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 space-y-3 opacity-50">
                  <div className="w-10 h-10 rounded-xl bg-[rgba(52,199,89,0.1)] border border-[rgba(52,199,89,0.2)] flex items-center justify-center">
                    <MessageCircle className="w-5 h-5 text-[#34C759]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-heading font-semibold text-white">
                      WhatsApp
                    </h3>
                    <p className="text-xs text-[rgba(255,255,255,0.35)] mt-1">
                      Coming soon
                    </p>
                  </div>
                  <button
                    disabled
                    className="flex items-center justify-center gap-1.5 w-full text-xs font-medium py-2 rounded-lg bg-[rgba(255,255,255,0.04)] text-[rgba(255,255,255,0.2)] border border-[rgba(255,255,255,0.06)] cursor-not-allowed"
                  >
                    Coming soon
                  </button>
                </div>
              </div>

              {/* Workspace code — same styling as dashboard + settings */}
              {workspaceCode && (
                <div className="p-4 rounded-xl bg-[rgba(218,78,36,0.05)] border border-[rgba(218,78,36,0.15)]">
                  <p className="text-xs text-[rgba(255,255,255,0.5)] mb-2">
                    Your connect code:
                  </p>
                  <div className="flex items-center gap-3 mb-3">
                    <code className="text-lg font-mono font-bold text-[#DA4E24]">
                      {workspaceCode}
                    </code>
                    <button
                      onClick={handleCopyCode}
                      className="p-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
                    >
                      {copied ? (
                        <Check className="w-4 h-4 text-[#34C759]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-[rgba(255,255,255,0.4)]">
                    Send{" "}
                    <span className="font-medium text-[rgba(255,255,255,0.6)]">
                      /connect {workspaceCode}
                    </span>{" "}
                    in the chat to link your account
                  </p>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-[rgba(255,69,58,0.08)] border border-[rgba(255,69,58,0.2)]">
                  <AlertCircle className="w-4 h-4 text-[#FF453A] flex-shrink-0" />
                  <p className="text-sm text-[#FF453A]">{error}</p>
                </div>
              )}

              <div className="space-y-3">
                <button
                  onClick={handleFinish}
                  disabled={saving}
                  className="w-full py-2.5 px-5 rounded-xl font-medium text-white transition-all duration-200 flex items-center justify-center gap-2 bg-[#DA4E24] hover:bg-[#E8622C] hover:shadow-[0_0_24px_rgba(218,78,36,0.25)] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none disabled:hover:bg-[#DA4E24]"
                >
                  {saving ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      Go to Dashboard
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
                <button
                  onClick={handleFinish}
                  disabled={saving}
                  className="w-full text-center text-sm text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)] transition-colors py-2"
                >
                  Skip, I&apos;ll chat on the web
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
