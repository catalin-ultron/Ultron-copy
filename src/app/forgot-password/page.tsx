"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { AlertCircle, ArrowUp } from "lucide-react";
import Link from "next/link";
import AuthPageBackground from "@/components/AuthPageBackground";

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
    <div className="h-screen h-[100dvh] bg-[#0A0A0A] relative overflow-hidden">
      <AuthPageBackground />

      <div
        className="absolute left-1/2 -translate-x-1/2 z-10 w-full max-w-[560px] px-4 sm:px-6"
        style={{ top: "58%" }}
      >
        <div className="flex flex-col gap-3">
          {sent ? (
            <>
              <span className="self-start inline-flex items-center px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[12px] sm:text-[13px] text-white/70 font-medium" style={{ fontFamily: "Outfit, sans-serif" }}>
                Check your email
              </span>

              <p className="text-sm sm:text-base text-white/70 leading-relaxed px-1">
                We sent a password reset link to{" "}
                <span className="text-white font-medium">{email}</span>.
              </p>

              <div className="flex items-center justify-end mt-1 px-2">
                <Link
                  href="/login"
                  className="text-[13px] text-white/60 hover:text-white/90 transition-colors"
                >
                  <span className="text-white font-medium">Back to sign in</span>
                </Link>
              </div>
            </>
          ) : (
            <>
              <span className="self-start inline-flex items-center px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[12px] sm:text-[13px] text-white/70 font-medium" style={{ fontFamily: "Outfit, sans-serif" }}>
                Reset your password
              </span>

              {error && (
                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20">
                  <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
                  <p className="text-xs text-red-300">{error}</p>
                </div>
              )}

              <form onSubmit={handleSubmit}>
                <div className="flex items-center rounded-full border border-[#1a1a1a] bg-[#0c0c0c] p-1 pl-5 gap-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    style={{ fontSize: "16px" }}
                    className="flex-1 min-w-0 bg-transparent py-2 text-white placeholder:text-white/40 outline-none"
                    placeholder="Email"
                    required
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="shrink-0 w-10 h-10 rounded-full bg-white hover:bg-white/90 text-black flex items-center justify-center disabled:opacity-40 transition-colors"
                    aria-label="Send reset link"
                  >
                    {loading ? (
                      <div className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                    ) : (
                      <ArrowUp className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </form>

              <div className="flex items-center justify-end mt-1 px-2">
                <Link href="/login" className="text-[13px] text-white/60 hover:text-white/90 transition-colors">
                  <span className="text-white font-medium">Back to sign in</span>
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
