"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Profile, ChannelConnection } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  Save,
  Loader2,
  User,
  Building2,
  CreditCard,
  AlertTriangle,
  Check,
  Zap,
  Crown,
  Send,
  MessageCircle,
  Copy,
  ExternalLink,
  LogOut,
} from "lucide-react";

export default function SettingsPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Partial<Profile>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [email, setEmail] = useState("");
  const [channels, setChannels] = useState<ChannelConnection[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function fetchData() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      setEmail(session.user.email || "");

      const [profileRes, channelsRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", session.user.id).single(),
        supabase.from("channel_connections").select("*").eq("user_id", session.user.id),
      ]);

      if (profileRes.data) setProfile(profileRes.data);
      if (channelsRes.data) setChannels(channelsRes.data);
      setLoading(false);
    }
    fetchData();
  }, []);

  async function handleSave() {
    setSaving(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setSaving(false); return; }

    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: profile.full_name || null,
        business_name: profile.business_name || null,
        business_description: profile.business_description || null,
        icp_description: profile.icp_description || null,
        platforms: profile.platforms || null,
        voice_tone: profile.voice_tone || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", session.user.id);

    if (error) {
      console.error("Profile save error:", error);
    }

    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  async function handleDeleteAccount() {
    if (!confirm("Are you sure you want to delete your account? This action cannot be undone.")) {
      return;
    }
    await supabase.auth.signOut();
    router.push("/login");
  }

  function handleCopyCode() {
    if (!profile.workspace_code) return;
    navigator.clipboard.writeText(profile.workspace_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function getChannelStatus(channel: string): "connected" | "not_connected" {
    return channels.some((c) => c.channel === channel && c.status === "connected")
      ? "connected"
      : "not_connected";
  }

  const channelDefs = [
    { key: "telegram", label: "Telegram", icon: Send, link: "https://t.me/ultron_biz_bot", linkLabel: "Open Telegram Bot" },
    { key: "whatsapp", label: "WhatsApp", icon: MessageCircle, link: "#", linkLabel: "Open WhatsApp Bot" },
  ];

  const plans = [
    {
      name: "Free (Starter)",
      price: "$0",
      features: [
        "Telegram & WhatsApp access",
        "5 conversations per day",
        "Web dashboard",
        "BYOK (Bring Your Own AI Key)",
      ],
      icon: Zap,
      current: profile.plan === "free" || !profile.plan,
    },
    {
      name: "Max",
      price: "$19",
      period: "/mo per user",
      features: [
        "Everything in Free",
        "Execution & deployment",
        "Access all 5 departments",
        "Unlimited conversations",
      ],
      icon: Crown,
      current: profile.plan === "max",
    },
  ];

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-32" />
          <div className="h-64 bg-[rgba(255,255,255,0.04)] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-heading font-bold text-white">Settings</h1>
        <p className="text-[rgba(255,255,255,0.4)] text-sm mt-1">
          Manage your account and business profile
        </p>
      </div>

      {/* Section 1: Profile */}
      <section className="border border-[rgba(255,255,255,0.08)] rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <User className="w-5 h-5 text-[#DA4E24]" />
          <h2 className="text-base font-heading font-semibold text-white">Profile</h2>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                Full name
              </label>
              <input
                type="text"
                value={profile.full_name || ""}
                onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                className="input-field w-full"
                placeholder="Your full name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                Email
              </label>
              <input
                type="email"
                value={email}
                className="input-field w-full opacity-60"
                disabled
              />
            </div>
          </div>

          <div className="flex items-center gap-3 mb-6">
            <Building2 className="w-5 h-5 text-[#0098F3]" />
            <h3 className="text-sm font-heading font-semibold text-white">Business Profile</h3>
          </div>

          <div>
            <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
              Business name
            </label>
            <input
              type="text"
              value={profile.business_name || ""}
              onChange={(e) => setProfile({ ...profile, business_name: e.target.value })}
              className="input-field w-full"
              placeholder="Your company name"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
              Business description
            </label>
            <textarea
              value={profile.business_description || ""}
              onChange={(e) => setProfile({ ...profile, business_description: e.target.value })}
              className="input-field w-full h-24 resize-none"
              placeholder="What does your business do?"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
              Ideal Customer Profile (ICP)
            </label>
            <textarea
              value={profile.icp_description || ""}
              onChange={(e) => setProfile({ ...profile, icp_description: e.target.value })}
              className="input-field w-full h-24 resize-none"
              placeholder="Describe your ideal customer: industry, company size, role, pain points..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
              Voice / Tone
            </label>
            <input
              type="text"
              value={profile.voice_tone || ""}
              onChange={(e) => setProfile({ ...profile, voice_tone: e.target.value })}
              className="input-field w-full"
              placeholder="e.g., Professional, conversational, witty, authoritative..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
              Active platforms
            </label>
            <div className="flex flex-wrap gap-2">
              {["linkedin", "twitter", "instagram", "substack", "blog", "email"].map((platform) => {
                const isActive = profile.platforms?.includes(platform);
                return (
                  <button
                    key={platform}
                    onClick={() => {
                      const current = profile.platforms || [];
                      setProfile({
                        ...profile,
                        platforms: isActive
                          ? current.filter((p) => p !== platform)
                          : [...current, platform],
                      });
                    }}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-sm font-medium capitalize transition-colors border",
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
        </div>

        <div className="flex items-center gap-3 mt-6 pt-6 border-t border-[rgba(255,255,255,0.06)]">
          <button
            onClick={handleSave}
            disabled={saving}
            className="btn-primary flex items-center gap-2 text-sm"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : saved ? (
              <Check className="w-4 h-4" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {saved ? "Saved" : "Save changes"}
          </button>
        </div>
      </section>

      {/* Section 2: Plan & Billing */}
      <section className="border border-[rgba(255,255,255,0.08)] rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <CreditCard className="w-5 h-5 text-[#FFD60A]" />
          <h2 className="text-base font-heading font-semibold text-white">Plan & Billing</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {plans.map((plan) => {
            const Icon = plan.icon;
            return (
              <div
                key={plan.name}
                className={cn(
                  "rounded-xl p-5 border transition-all",
                  plan.current
                    ? "border-[rgba(218,78,36,0.3)] bg-[rgba(218,78,36,0.05)]"
                    : "border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.12)]"
                )}
              >
                <div className="flex items-center gap-2 mb-3">
                  <Icon className={cn("w-5 h-5", plan.current ? "text-[#DA4E24]" : "text-[rgba(255,255,255,0.3)]")} />
                  <h3 className="font-heading font-semibold text-white">{plan.name}</h3>
                </div>
                <div className="mb-4">
                  <span className="text-2xl font-heading font-bold text-white">
                    {plan.price}
                  </span>
                  {plan.period && (
                    <span className="text-sm text-[rgba(255,255,255,0.3)]">{plan.period}</span>
                  )}
                </div>
                <ul className="space-y-2 mb-4">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-[rgba(255,255,255,0.5)]">
                      <Check className="w-3.5 h-3.5 text-[#34C759] flex-shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                {plan.current ? (
                  <div className="flex items-center gap-2">
                    <span className="badge-primary">Current plan</span>
                    {plan.name === "Max" && (
                      <button className="text-xs text-[rgba(255,255,255,0.35)] hover:text-white transition-colors">
                        Manage subscription
                      </button>
                    )}
                  </div>
                ) : (
                  <button className="w-full text-sm py-2 rounded-xl bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-all font-medium">
                    Upgrade
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 3: Connected Channels */}
      <section className="border border-[rgba(255,255,255,0.08)] rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <Send className="w-5 h-5 text-[#DA4E24]" />
          <h2 className="text-base font-heading font-semibold text-white">Connected Channels</h2>
        </div>

        {/* Workspace code */}
        {profile.workspace_code && (
          <div className="mb-6 p-4 rounded-xl bg-[rgba(218,78,36,0.05)] border border-[rgba(218,78,36,0.15)]">
            <p className="text-xs text-[rgba(255,255,255,0.5)] mb-2">Your workspace code:</p>
            <div className="flex items-center gap-3 mb-3">
              <code className="text-lg font-mono font-bold text-[#DA4E24]">
                {profile.workspace_code}
              </code>
              <button
                onClick={handleCopyCode}
                className="p-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
              >
                {copied ? <Check className="w-4 h-4 text-[#34C759]" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-[rgba(255,255,255,0.4)]">
              Send <span className="font-medium text-[rgba(255,255,255,0.6)]">/connect {profile.workspace_code}</span> in Telegram or WhatsApp to link your account
            </p>
          </div>
        )}

        {/* Channel status list */}
        <div className="space-y-3">
          {channelDefs.map((ch) => {
            const status = getChannelStatus(ch.key);
            const Icon = ch.icon;
            return (
              <div key={ch.key} className="flex items-center justify-between py-3 border-b border-[rgba(255,255,255,0.04)] last:border-b-0">
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4 text-[rgba(255,255,255,0.4)]" />
                  <span className="text-sm text-white">{ch.label}</span>
                </div>
                <div className="flex items-center gap-3">
                  {status === "connected" ? (
                    <span className="badge-success">Connected</span>
                  ) : (
                    <span className="text-xs text-[rgba(255,255,255,0.3)]">Not connected</span>
                  )}
                  <a
                    href={ch.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg text-[rgba(255,255,255,0.25)] hover:text-white transition-colors"
                    title={ch.linkLabel}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 4: Danger Zone */}
      <section className="rounded-xl p-6 border border-[rgba(255,69,58,0.2)] bg-[rgba(255,69,58,0.03)]">
        <div className="flex items-center gap-3 mb-4">
          <AlertTriangle className="w-5 h-5 text-[#FF453A]" />
          <h2 className="text-base font-heading font-semibold text-white">Danger Zone</h2>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleSignOut}
            className="px-4 py-2 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors text-sm font-medium flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Log out
          </button>
          <button
            onClick={handleDeleteAccount}
            className="px-4 py-2 rounded-lg bg-[rgba(255,69,58,0.1)] text-[#FF453A] border border-[rgba(255,69,58,0.2)] hover:bg-[rgba(255,69,58,0.15)] transition-colors text-sm font-medium"
          >
            Delete account
          </button>
        </div>
      </section>
    </div>
  );
}
