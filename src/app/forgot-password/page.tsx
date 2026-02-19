"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { AlertCircle, ArrowLeft, ArrowRight, Mail } from "lucide-react";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email,
        { redirectTo: `${window.location.origin}/api/auth/callback` }
      );
      if (resetError) throw resetError;
      setSent(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send reset link"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#000000] flex items-center justify-center px-4 relative">
      <div className="ambient-glow" />

      <div className="w-full max-w-[420px] relative z-10">
        {/* Logo */}
        <div className="text-center mb-10">
          <div
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-5"
            style={{
              background:
                "linear-gradient(180deg, #FF8918 0%, #A22904 30%, #000000 50%, #0098F3 100%)",
            }}
          >
            <div className="w-12 h-12 rounded-xl bg-[#000000] flex items-center justify-center">
              <div className="ai-star" />
            </div>
          </div>
          <h1 className="text-3xl font-heading font-bold text-white tracking-tight">
            ULTRON
          </h1>
          <p className="text-[rgba(255,255,255,0.4)] text-sm mt-2">
            The Growth Engine Behind Founder-Led Businesses
          </p>
        </div>

        {/* Card */}
        <div className="bg-[#0A0A0A] border border-[rgba(255,255,255,0.08)] rounded-xl p-8">
          {sent ? (
            <div className="text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[rgba(52,199,89,0.1)] border border-[rgba(52,199,89,0.2)] flex items-center justify-center mx-auto">
                <Mail className="w-6 h-6 text-[#34C759]" />
              </div>
              <h2 className="text-xl font-heading font-semibold text-white">
                Check your email
              </h2>
              <p className="text-sm text-[rgba(255,255,255,0.4)]">
                We sent a password reset link to{" "}
                <span className="text-white font-medium">{email}</span>
              </p>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 text-sm text-[#DA4E24] hover:text-[#E8622C] transition-colors font-medium mt-4"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to sign in
              </Link>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-heading font-semibold text-white mb-2">
                Reset your password
              </h2>
              <p className="text-sm text-[rgba(255,255,255,0.4)] mb-6">
                Enter your email and we&apos;ll send you a reset link
              </p>

              {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-[rgba(255,69,58,0.08)] border border-[rgba(255,69,58,0.2)] mb-5">
                  <AlertCircle className="w-4 h-4 text-[#FF453A] flex-shrink-0" />
                  <p className="text-sm text-[#FF453A]">{error}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-[#000000] border border-[rgba(255,255,255,0.08)] rounded-[10px] px-4 py-2.5 text-white placeholder-[rgba(255,255,255,0.2)] outline-none transition-all duration-200 focus:border-[#DA4E24] focus:shadow-[0_0_0_3px_rgba(218,78,36,0.1)]"
                    placeholder="you@company.com"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-5 rounded-xl font-medium text-white transition-all duration-200 flex items-center justify-center gap-2 bg-[#DA4E24] hover:bg-[#E8622C] hover:shadow-[0_0_24px_rgba(218,78,36,0.25)] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none disabled:hover:bg-[#DA4E24]"
                >
                  {loading ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      Send reset link
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 text-center">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 text-sm text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)] transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to sign in
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
