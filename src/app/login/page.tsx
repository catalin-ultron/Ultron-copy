"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { AlertCircle, ArrowUp, Eye, EyeOff, HelpCircle } from "lucide-react";
import Link from "next/link";
import AuthPageBackground from "@/components/AuthPageBackground";
import { track } from "@/lib/analytics/track";
import { Events } from "@/lib/analytics/events";

export default function LoginPage() {
  const [step, setStep] = useState<"email" | "password">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleEmailNext(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStep("password");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      track(Events.LOGIN_SUBMITTED, { method: "email" });
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;
      track(Events.LOGIN_COMPLETED, { method: "email" });
      window.location.href = "/dashboard/chat";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setLoading(true);
    setError(null);
    try {
      track(Events.LOGIN_SUBMITTED, { method: "google" });
      const { error: googleError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/api/auth/callback` },
      });
      if (googleError) throw googleError;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed");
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
          <span
            className="self-start inline-flex items-center px-3 py-1 rounded-full bg-white/[0.05] border border-white/[0.10] text-[12px] sm:text-[13px] text-white font-medium"
            style={{ fontFamily: "Outfit, sans-serif" }}
          >
            Log into your account
          </span>

          {error && (
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20">
              <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
              <p className="text-xs text-red-300">{error}</p>
            </div>
          )}

          {step === "email" && (
            <div className="flex items-center gap-2">
              <form onSubmit={handleEmailNext} className="flex-1 min-w-0">
                <div className="flex items-center rounded-full border border-white/10 bg-[#0c0c0c] pl-5 pr-1.5 py-1.5 gap-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    style={{ fontSize: "16px" }}
                    className="flex-1 min-w-0 bg-transparent py-1.5 text-white placeholder:text-white/35 outline-none"
                    placeholder="Email"
                    required
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="shrink-0 w-9 h-9 rounded-full bg-white hover:bg-white/90 text-black flex items-center justify-center transition-colors"
                    aria-label="Continue"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                </div>
              </form>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="shrink-0 h-12 px-5 rounded-full border border-white/10 bg-[#0c0c0c] hover:bg-white/[0.05] text-white/80 hover:text-white flex items-center gap-2 text-sm font-medium transition-colors disabled:opacity-40"
              >
                Google
              </button>
            </div>
          )}

          {step === "password" && (
            <form onSubmit={handleSubmit}>
              <div className="flex items-center rounded-full border border-white/10 bg-[#0c0c0c] pl-5 pr-1.5 py-1.5 gap-2">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ fontSize: "16px" }}
                  className="flex-1 min-w-0 bg-transparent py-1.5 text-white placeholder:text-white/35 outline-none"
                  placeholder="Password"
                  required
                  minLength={6}
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="shrink-0 w-9 h-9 flex items-center justify-center text-white/40 hover:text-white/70 transition-colors"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="shrink-0 w-9 h-9 rounded-full bg-white hover:bg-white/90 text-black flex items-center justify-center disabled:opacity-40 transition-colors"
                  aria-label="Sign in"
                >
                  {loading ? (
                    <div className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  ) : (
                    <ArrowUp className="w-4 h-4" />
                  )}
                </button>
              </div>
            </form>
          )}

          <div className="flex items-center justify-between px-1">
            <Link
              href="/forgot-password"
              aria-label="Forgot password"
              className="w-8 h-8 flex items-center justify-center rounded-full text-white/40 hover:text-white/70 hover:bg-white/[0.04] transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
            </Link>
            <Link href="/signup" className="text-[13px] text-white/60 hover:text-white/90 transition-colors">
              Don&apos;t have an account?{" "}
              <span className="text-white font-medium">Get started</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
