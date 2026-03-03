"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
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
  Coins,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { CreditTransaction } from "@/lib/supabase";
import { Globe } from "lucide-react";

export default function SettingsPage() {
  const searchParams = useSearchParams();
  const [profile, setProfile] = useState<Partial<Profile>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [email, setEmail] = useState("");
  const [channels, setChannels] = useState<ChannelConnection[]>([]);
  const [copied, setCopied] = useState(false);
  const [upgradeLoading, setUpgradeLoading] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [showUpgradeSuccess, setShowUpgradeSuccess] = useState(false);
  const [showCreditsSuccess, setShowCreditsSuccess] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [creditBalance, setCreditBalance] = useState(0);
  const [creditLoading, setCreditLoading] = useState<number | null>(null);
  const [creditTransactions, setCreditTransactions] = useState<CreditTransaction[]>([]);
  const [showUsageHistory, setShowUsageHistory] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState<string | null>(null);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  useEffect(() => {
    if (searchParams.get("upgraded") === "true") {
      setShowUpgradeSuccess(true);
      // Optimistically set plan to max while webhook propagates
      setProfile((prev) => ({ ...prev, plan: "max" }));
      window.history.replaceState({}, "", "/dashboard/settings");
      setTimeout(() => setShowUpgradeSuccess(false), 5000);
      // Re-fetch profile AND credit balance after delay to confirm webhook update
      setTimeout(async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          const [profileRes, creditsRes] = await Promise.all([
            fetch("/api/profile", {
              headers: { Authorization: `Bearer ${session.access_token}` },
            }),
            fetch("/api/credits/balance", {
              headers: { Authorization: `Bearer ${session.access_token}` },
            }),
          ]);
          if (profileRes.ok) {
            const data = await profileRes.json();
            if (data.profile) setProfile(data.profile);
          }
          if (creditsRes.ok) {
            const data = await creditsRes.json();
            setCreditBalance(data.balance ?? 0);
          }
        }
      }, 3000);
    }
    if (searchParams.get("credits") === "added") {
      setShowCreditsSuccess(true);
      window.history.replaceState({}, "", "/dashboard/settings");
      setTimeout(() => setShowCreditsSuccess(false), 5000);
      // Re-fetch credit balance after delay to confirm webhook update
      setTimeout(async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          const res = await fetch("/api/credits/balance", {
            headers: { Authorization: `Bearer ${session.access_token}` },
          });
          if (res.ok) {
            const data = await res.json();
            setCreditBalance(data.balance ?? 0);
          }
        }
      }, 3000);
    }
  }, [searchParams]);

  useEffect(() => {
    async function fetchData() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      setEmail(session.user.email || "");
      setAccessToken(session.access_token);

      const [profileRes, channelsRes, creditsRes, txRes] = await Promise.all([
        fetch("/api/profile", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }).then(r => r.ok ? r.json() : { profile: null }),
        supabase.from("channel_connections").select("*").eq("user_id", session.user.id),
        fetch("/api/credits/balance", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }).then(r => r.ok ? r.json() : { balance: 0 }),
        supabase.from("credit_transactions").select("*").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(20),
      ]);

      if (profileRes.profile) setProfile(profileRes.profile);
      if (channelsRes.data) setChannels(channelsRes.data);
      setCreditBalance(creditsRes.balance ?? 0);
      if (txRes.data) setCreditTransactions(txRes.data);
      setLoading(false);
    }
    fetchData();
  }, []);

  async function handleSave() {
    setSaving(true);
    if (!accessToken) { setSaving(false); return; }

    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        full_name: profile.full_name || null,
        business_name: profile.business_name || null,
        website_url: profile.website_url || null,
        business_description: profile.business_description || null,
        icp_description: profile.icp_description || null,
        platforms: profile.platforms || null,
        voice_tone: profile.voice_tone || null,
        updated_at: new Date().toISOString(),
      }),
    });

    if (res.ok) {
      const { profile: updated } = await res.json();
      if (updated) setProfile(updated);
    } else {
      console.error("Profile save error:", await res.text());
    }

    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function handleUpgrade() {
    setUpgradeLoading(true);
    setUpgradeError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        console.error("Checkout error:", data.error);
        setUpgradeError(data.error || "Checkout failed");
        setUpgradeLoading(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("Checkout error:", err);
      setUpgradeError(msg);
      setUpgradeLoading(false);
    }
  }

  async function handleManageSubscription() {
    setPortalLoading(true);
    setPortalError(null);
    try {
      const res = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        console.error("Portal error:", data.error);
        setPortalError(data.error || "Could not open subscription portal");
        setPortalLoading(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("Portal error:", err);
      setPortalError(msg);
      setPortalLoading(false);
    }
  }

  async function handleBuyCredits(amount: number) {
    setCreditLoading(amount);
    try {
      const res = await fetch("/api/credits/buy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ amount }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        console.error("Credits checkout error:", data.error);
        setCreditLoading(null);
      }
    } catch (err) {
      console.error("Credits checkout error:", err);
      setCreditLoading(null);
    }
  }

  async function handleCancelSubscription() {
    if (!cancelReason) return;
    setCancelSubmitting(true);
    try {
      // Save reason
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        await supabase.from("cancellation_reasons").insert({
          user_id: session.user.id,
          reason: cancelReason,
        });
      }
      // Redirect to Stripe portal
      setShowCancelModal(false);
      await handleManageSubscription();
    } catch {
      setCancelSubmitting(false);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  async function handleDeleteAccount() {
    if (!confirm("Are you sure you want to delete your account? This action cannot be undone.")) {
      return;
    }
    await supabase.auth.signOut();
    window.location.href = "/login";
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

  const isMax = profile.plan === "max";
  const isFree = profile.plan === "free" || !profile.plan;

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
        <p className="text-[rgba(255,255,255,0.55)] text-sm mt-1">
          Manage your account and business profile
        </p>
      </div>

      {/* Credits added success toast */}
      {showCreditsSuccess && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.12)]">
          <Check className="w-5 h-5 text-white flex-shrink-0" />
          <p className="text-sm font-medium text-white">Credits added to your account!</p>
        </div>
      )}

      {/* Upgrade success toast */}
      {showUpgradeSuccess && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.12)]">
          <Check className="w-5 h-5 text-white flex-shrink-0" />
          <p className="text-sm font-medium text-white">Welcome to Max! You now have full access.</p>
        </div>
      )}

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
            <Building2 className="w-5 h-5 text-white" />
            <h3 className="text-sm font-heading font-semibold text-white">Business Profile</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                <Globe className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
                Website URL
              </label>
              <input
                type="url"
                value={profile.website_url || ""}
                onChange={(e) => setProfile({ ...profile, website_url: e.target.value })}
                className="input-field w-full"
                placeholder="https://yoursite.com"
              />
            </div>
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
                        : "bg-transparent text-[rgba(255,255,255,0.5)] border-[rgba(255,255,255,0.08)] hover:text-[rgba(255,255,255,0.5)]"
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
          <CreditCard className="w-5 h-5 text-white" />
          <h2 className="text-base font-heading font-semibold text-white">Plan & Billing</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Free plan card */}
          <div
            className={cn(
              "rounded-xl p-5 border transition-all",
              isFree
                ? "border-[rgba(218,78,36,0.3)] bg-[rgba(218,78,36,0.05)]"
                : "border-[rgba(255,255,255,0.08)]"
            )}
          >
            <div className="flex items-center gap-2 mb-3">
              <Zap className={cn("w-5 h-5", isFree ? "text-[#DA4E24]" : "text-[rgba(255,255,255,0.3)]")} />
              <h3 className="font-heading font-semibold text-white">Starter (Free)</h3>
            </div>
            <div className="mb-4">
              <span className="text-2xl font-heading font-bold text-white">$0</span>
            </div>
            <ul className="space-y-2 mb-4">
              {["Telegram & WhatsApp access", "5 conversations per day", "Web dashboard", "BYOK (Bring Your Own AI Key)"].map((f) => (
                <li key={f} className="flex items-center gap-2 text-sm text-[rgba(255,255,255,0.5)]">
                  <Check className="w-3.5 h-3.5 text-white flex-shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
            {isFree && <span className="badge-primary">Current plan</span>}
          </div>

          {/* Max plan card */}
          <div
            className={cn(
              "rounded-xl p-5 border transition-all",
              isMax
                ? "border-[rgba(218,78,36,0.3)] bg-[rgba(218,78,36,0.05)]"
                : "border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.12)]"
            )}
          >
            <div className="flex items-center gap-2 mb-3">
              <Crown className={cn("w-5 h-5", isMax ? "text-[#DA4E24]" : "text-[rgba(255,255,255,0.3)]")} />
              <h3 className="font-heading font-semibold text-white">Max</h3>
              {isMax && (
                <span className="ml-auto text-xs px-2 py-0.5 rounded-full bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.7)] border border-[rgba(255,255,255,0.1)]">
                  Active
                </span>
              )}
            </div>
            <div className="mb-4">
              <span className="text-2xl font-heading font-bold text-white">$19</span>
              <span className="text-sm text-[rgba(255,255,255,0.5)]">/mo per user</span>
            </div>
            <ul className="space-y-2 mb-4">
              {["Everything in Free", "Execution & deployment", "Access all 5 departments", "Unlimited conversations"].map((f) => (
                <li key={f} className="flex items-center gap-2 text-sm text-[rgba(255,255,255,0.5)]">
                  <Check className="w-3.5 h-3.5 text-white flex-shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
            {isMax ? (
              <>
                <div className="flex items-center gap-3">
                  <span className="badge-primary">Current plan</span>
                  <button
                    onClick={handleManageSubscription}
                    disabled={portalLoading}
                    className="text-xs text-[rgba(255,255,255,0.55)] hover:text-white transition-colors"
                  >
                    {portalLoading ? "Loading..." : "Manage subscription"}
                  </button>
                </div>
                {portalError && (
                  <p className="text-xs text-red-400 mt-2">{portalError}</p>
                )}
              </>
            ) : (
              <>
                <button
                  onClick={handleUpgrade}
                  disabled={upgradeLoading}
                  className="w-full text-sm py-2 rounded-xl bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-all font-medium flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  {upgradeLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    "Upgrade"
                  )}
                </button>
                {upgradeError && (
                  <p className="text-xs text-[rgba(255,255,255,0.5)] mt-2">{upgradeError}</p>
                )}
              </>
            )}
          </div>
        </div>

        {isMax && (
          <div className="mt-4 pt-4 border-t border-[rgba(255,255,255,0.06)]">
            <button
              onClick={() => setShowCancelModal(true)}
              className="text-sm text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
            >
              {portalLoading ? "Loading..." : "Cancel subscription"}
            </button>
          </div>
        )}
      </section>

      {/* Section 2.5: AI Credits */}
      <section className="border border-[rgba(255,255,255,0.08)] rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <Coins className="w-5 h-5 text-white" />
          <h2 className="text-base font-heading font-semibold text-white">AI Credits</h2>
        </div>

        {/* Balance display */}
        <div className="mb-6">
          <div className="text-3xl font-heading font-bold text-white mb-1">
            ${creditBalance.toFixed(2)} <span className="text-sm font-normal text-[rgba(255,255,255,0.55)]">remaining</span>
          </div>
          <p className="text-sm text-[rgba(255,255,255,0.55)]">
            Approximately {Math.floor(creditBalance / 0.03)} messages remaining
          </p>
        </div>

        {/* Buy buttons — paid plans only */}
        {isMax ? (
          <>
            <div className="grid grid-cols-3 gap-3 mb-4">
              {[10, 25, 50].map((amount) => (
                <button
                  key={amount}
                  onClick={() => handleBuyCredits(amount)}
                  disabled={creditLoading !== null}
                  className="py-3 px-4 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(255,255,255,0.06)] hover:border-[rgba(255,255,255,0.15)] transition-all text-center disabled:opacity-40"
                >
                  {creditLoading === amount ? (
                    <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                  ) : (
                    <>
                      <div className="text-lg font-heading font-bold text-white">${amount}</div>
                      <div className="text-xs text-[rgba(255,255,255,0.55)]">Add credits</div>
                    </>
                  )}
                </button>
              ))}
            </div>

            <p className="text-xs text-[rgba(255,255,255,0.5)] mb-4">
              Credits power Ultron&apos;s AI. Each message costs approximately $0.01–0.05 depending on complexity. Credits never expire.
            </p>
          </>
        ) : (
          <div className="mb-4 p-4 rounded-xl bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.08)]">
            <p className="text-sm text-[rgba(255,255,255,0.6)]">
              Upgrade to <span className="font-medium text-white">Pro</span> or <span className="font-medium text-white">Max</span> to purchase AI credits.
            </p>
            <button
              onClick={handleUpgrade}
              disabled={upgradeLoading}
              className="mt-3 text-sm px-4 py-2 rounded-xl bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-all font-medium flex items-center gap-2 disabled:opacity-40"
            >
              {upgradeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Upgrade to Pro"}
            </button>
          </div>
        )}

        {/* Usage History */}
        <div className="border-t border-[rgba(255,255,255,0.06)] pt-4">
          <button
            onClick={() => setShowUsageHistory(!showUsageHistory)}
            className="flex items-center gap-2 text-sm text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
          >
            {showUsageHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            Usage History
          </button>

          {showUsageHistory && (
            <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
              {creditTransactions.length === 0 ? (
                <p className="text-xs text-[rgba(255,255,255,0.5)]">No transactions yet</p>
              ) : (
                creditTransactions.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div>
                      <p className="text-xs text-white">{tx.description || tx.type}</p>
                      <p className="text-[10px] text-[rgba(255,255,255,0.5)]">
                        {new Date(tx.created_at).toLocaleDateString()} {new Date(tx.created_at).toLocaleTimeString()}
                      </p>
                    </div>
                    <span className={cn(
                      "text-sm font-mono font-medium",
                      tx.amount > 0 ? "text-white" : "text-[rgba(255,255,255,0.5)]"
                    )}>
                      {tx.amount > 0 ? "+" : ""}{tx.amount < 0 ? "-" : ""}${Math.abs(tx.amount).toFixed(4)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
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
                {copied ? <Check className="w-4 h-4 text-white" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-[rgba(255,255,255,0.55)]">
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
                    <span className="text-xs text-[rgba(255,255,255,0.5)]">Not connected</span>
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
      <section className="rounded-xl p-6 border border-[rgba(255,255,255,0.08)]">
        <div className="flex items-center gap-3 mb-4">
          <AlertTriangle className="w-5 h-5 text-[rgba(255,255,255,0.5)]" />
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
            className="px-4 py-2 rounded-lg bg-[rgba(255,255,255,0.04)] text-[rgba(255,255,255,0.5)] border border-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.08)] transition-colors text-sm font-medium"
          >
            Delete account
          </button>
        </div>
      </section>

      {/* Cancel subscription reason modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setShowCancelModal(false)}>
          <div className="w-full max-w-md bg-[#0A0A0A] border border-[rgba(255,255,255,0.1)] rounded-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-heading font-semibold text-white mb-1">Before you go</h3>
            <p className="text-sm text-[rgba(255,255,255,0.5)] mb-5">What&apos;s the main reason you&apos;re cancelling?</p>

            <div className="space-y-2 mb-6">
              {[
                "Too expensive",
                "Not using it enough",
                "Missing features",
                "Switching to another tool",
                "Other",
              ].map((reason) => (
                <button
                  key={reason}
                  onClick={() => setCancelReason(reason)}
                  className={cn(
                    "w-full text-left px-4 py-2.5 rounded-lg border text-sm transition-colors",
                    cancelReason === reason
                      ? "border-[rgba(218,78,36,0.4)] bg-[rgba(218,78,36,0.08)] text-white"
                      : "border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.6)] hover:border-[rgba(255,255,255,0.15)] hover:text-white"
                  )}
                >
                  {reason}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleCancelSubscription}
                disabled={!cancelReason || cancelSubmitting}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.12)] transition-colors disabled:opacity-40"
              >
                {cancelSubmitting ? "Redirecting..." : "Continue to cancel"}
              </button>
              <button
                onClick={() => { setShowCancelModal(false); setCancelReason(null); }}
                className="px-4 py-2 rounded-lg text-sm text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
              >
                Never mind
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
