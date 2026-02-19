"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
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
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);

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
      if (!session) {
        router.replace("/login");
        return;
      }

      setUserId(session.user.id);

      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .single();

      if (profile?.onboarding_completed) {
        router.replace("/dashboard");
        return;
      }

      if (profile) {
        setFullName(profile.full_name || session.user.user_metadata?.full_name || "");
        setBusinessName(profile.business_name || "");
        setBusinessDescription(profile.business_description || "");
        setIcpDescription(profile.icp_description || "");
        setVoiceTone(profile.voice_tone || "");
        setPlatforms(profile.platforms || []);
        setWorkspaceCode(profile.workspace_code || "");
      }

      setLoading(false);
    });
  }, [router]);

  async function handleStep1Continue() {
    if (!fullName.trim() || !userId) return;
    setSaving(true);
    await supabase
      .from("profiles")
      .update({ full_name: fullName.trim() })
      .eq("id", userId);
    setSaving(false);
    setStep(2);
  }

  async function handleStep2Continue() {
    if (!userId) return;
    setSaving(true);
    await supabase
      .from("profiles")
      .update({
        business_name: businessName || null,
        business_description: businessDescription || null,
        icp_description: icpDescription || null,
        voice_tone: voiceTone || null,
        platforms: platforms.length > 0 ? platforms : null,
      })
      .eq("id", userId);
    setSaving(false);
    setStep(3);
  }

  async function handleFinish() {
    if (!userId) return;
    setSaving(true);
    await supabase
      .from("profiles")
      .update({ onboarding_completed: true })
      .eq("id", userId);
    setSaving(false);
    router.push("/dashboard");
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
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 relative">
      <div className="ambient-glow" />

      <div className="w-full max-w-lg relative z-10">
        {/* Logo */}
        <div className="text-center mb-6">
          <div
            className="inline-flex items-center justify-center w-12 h-12 rounded-xl mb-4"
            style={{
              background:
                "linear-gradient(180deg, #FF8918 0%, #A22904 30%, #000000 50%, #0098F3 100%)",
            }}
          >
            <div className="w-9 h-9 rounded-lg bg-background flex items-center justify-center">
              <div className="ai-star-sm" />
            </div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="flex items-center gap-2 mb-8 max-w-xs mx-auto">
          {[1, 2, 3].map((s) => (
            <div key={s} className="flex-1 flex items-center gap-2">
              <div
                className={cn(
                  "h-1.5 rounded-full flex-1 transition-all duration-300",
                  s <= step
                    ? "bg-[#DA4E24]"
                    : "bg-[rgba(255,255,255,0.08)]"
                )}
              />
            </div>
          ))}
        </div>

        <div className="text-center text-xs text-[rgba(255,255,255,0.3)] mb-6">
          Step {step} of 3
        </div>

        {/* Step content */}
        <div className="card p-8">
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
                  className="input-field w-full"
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
                className="btn-primary w-full flex items-center justify-center gap-2 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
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
                  className="input-field w-full"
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
                  className="input-field w-full h-20 resize-none"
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
                  className="input-field w-full h-20 resize-none"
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
                    className="input-field w-full text-left flex items-center justify-between"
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
                      className={cn(
                        "w-4 h-4 text-[rgba(255,255,255,0.3)] transition-transform",
                        voiceOpen && "rotate-180"
                      )}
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
                          className={cn(
                            "w-full text-left px-4 py-2.5 text-sm transition-colors",
                            voiceTone === option
                              ? "text-[#DA4E24] bg-[rgba(218,78,36,0.05)]"
                              : "text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)]"
                          )}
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
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border",
                          isActive
                            ? "bg-[rgba(218,78,36,0.1)] text-[#DA4E24] border-[rgba(218,78,36,0.2)]"
                            : "bg-transparent text-[rgba(255,255,255,0.3)] border-[rgba(255,255,255,0.08)] hover:text-[rgba(255,255,255,0.5)]"
                        )}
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
                className="btn-primary w-full flex items-center justify-center gap-2 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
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

              {/* Channel cards */}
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

              {/* Workspace code */}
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

              <div className="space-y-3">
                <button
                  onClick={handleFinish}
                  disabled={saving}
                  className="btn-primary w-full flex items-center justify-center gap-2 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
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
                  className="w-full text-center text-sm text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.6)] transition-colors py-2"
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
