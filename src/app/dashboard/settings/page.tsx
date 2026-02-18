"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Profile } from "@/lib/supabase";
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
  Rocket,
} from "lucide-react";

export default function SettingsPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Partial<Profile>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [email, setEmail] = useState("");

  useEffect(() => {
    async function fetchProfile() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      setEmail(session.user.email || "");

      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .single();

      if (data) setProfile(data);
      setLoading(false);
    }
    fetchProfile();
  }, []);

  async function handleSave() {
    setSaving(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    await supabase
      .from("profiles")
      .upsert({
        id: session.user.id,
        full_name: profile.full_name,
        business_name: profile.business_name,
        business_description: profile.business_description,
        icp_description: profile.icp_description,
        platforms: profile.platforms,
        voice_tone: profile.voice_tone,
        updated_at: new Date().toISOString(),
      });

    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function handleDeleteAccount() {
    if (!confirm("Are you sure you want to delete your account? This action cannot be undone.")) {
      return;
    }
    await supabase.auth.signOut();
    router.push("/login");
  }

  const plans = [
    {
      name: "Free",
      price: "$0",
      features: ["All 3 departments", "5 conversations per day", "Responses truncated at 500 chars"],
      icon: Zap,
      current: profile.plan === "free" || !profile.plan,
    },
    {
      name: "Max",
      price: "$19",
      period: "/mo",
      features: ["All 3 departments", "Unlimited conversations", "Full-length responses", "Execution capabilities"],
      icon: Crown,
      current: profile.plan === "max",
      recommended: true,
    },
    {
      name: "Custom",
      price: "Contact us",
      features: ["Everything in Max", "Priority support", "Team seats", "Custom integrations"],
      icon: Rocket,
      current: profile.plan === "custom",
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

      {/* Account info */}
      <section className="border border-[rgba(255,255,255,0.08)] rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <User className="w-5 h-5 text-[#DA4E24]" />
          <h2 className="text-base font-heading font-semibold text-white">Account</h2>
        </div>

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
      </section>

      {/* Business profile */}
      <section className="border border-[rgba(255,255,255,0.08)] rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <Building2 className="w-5 h-5 text-[#0098F3]" />
          <h2 className="text-base font-heading font-semibold text-white">Business Profile</h2>
        </div>

        <div className="space-y-4">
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

      {/* Plans & billing */}
      <section className="border border-[rgba(255,255,255,0.08)] rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <CreditCard className="w-5 h-5 text-[#FFD60A]" />
          <h2 className="text-base font-heading font-semibold text-white">Plan & Billing</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                  <span className="badge-primary">Current plan</span>
                ) : (
                  <button className="w-full text-sm py-2 rounded-xl border border-[rgba(255,255,255,0.08)] text-white hover:bg-[rgba(255,255,255,0.04)] transition-all font-medium">
                    Upgrade
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Danger zone */}
      <section className="rounded-xl p-6 border border-[rgba(255,69,58,0.2)] bg-[rgba(255,69,58,0.03)]">
        <div className="flex items-center gap-3 mb-4">
          <AlertTriangle className="w-5 h-5 text-[#FF453A]" />
          <h2 className="text-base font-heading font-semibold text-white">Danger Zone</h2>
        </div>
        <p className="text-sm text-[rgba(255,255,255,0.45)] mb-4">
          Permanently delete your account and all associated data. This action cannot be undone.
        </p>
        <button
          onClick={handleDeleteAccount}
          className="px-4 py-2 rounded-lg bg-[rgba(255,69,58,0.1)] text-[#FF453A] border border-[rgba(255,69,58,0.2)] hover:bg-[rgba(255,69,58,0.15)] transition-colors text-sm font-medium"
        >
          Delete account
        </button>
      </section>
    </div>
  );
}
