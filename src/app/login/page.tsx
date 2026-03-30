"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { AlertCircle, ArrowRight, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";

const ParticleBackground = dynamic(
  () => import("@/components/ParticleBackground"),
  { ssr: false }
);

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) throw signInError;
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
      const { error: googleError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/api/auth/callback`,
        },
      });
      if (googleError) throw googleError;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed");
      setLoading(false);
    }
  }

  const inputCls =
    "w-full bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.08)] rounded-xl px-4 py-3 text-sm text-white placeholder-[rgba(255,255,255,0.25)] outline-none focus:border-[rgba(255,255,255,0.2)] focus:bg-[rgba(255,255,255,0.05)] transition-all duration-200";
  const labelCls =
    "block text-xs font-medium text-[rgba(255,255,255,0.5)] mb-2 tracking-wide uppercase";

  return (
    <div className="min-h-screen bg-[#030308] flex flex-col items-center justify-center px-4 relative overflow-hidden">
      <ParticleBackground />

      {/* ULTRON title — volumetric 3D text with light interaction */}
      <div className="relative z-10 mb-10 select-none pointer-events-none">
        {/* Glow layer behind text */}
        <div
          className="absolute inset-0 blur-[80px] opacity-30"
          style={{
            background: "radial-gradient(ellipse at 60% 40%, rgba(140,170,255,0.4) 0%, transparent 70%)",
          }}
        />
        <h1
          className="relative text-[clamp(4.5rem,14vw,11rem)] font-semibold tracking-[0.2em] leading-none"
          style={{
            fontFamily: "'Inter', 'SF Pro Display', system-ui, sans-serif",
            background:
              "linear-gradient(165deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.35) 20%, rgba(200,210,230,0.5) 35%, rgba(255,255,255,0.85) 50%, rgba(255,255,255,0.95) 55%, rgba(200,215,255,0.6) 70%, rgba(140,160,200,0.25) 85%, rgba(100,120,160,0.1) 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text",
            filter: "drop-shadow(0 0 80px rgba(120,150,255,0.12)) drop-shadow(0 0 160px rgba(80,110,255,0.06))",
          }}
        >
          ULTRON
        </h1>
      </div>

      {/* Auth card — subtle glass */}
      <div className="relative z-10 w-full max-w-[400px]">
        <div
          className="rounded-2xl p-8"
          style={{
            background: "linear-gradient(145deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.015) 100%)",
            backdropFilter: "blur(60px) saturate(130%)",
            WebkitBackdropFilter: "blur(60px) saturate(130%)",
            border: "1px solid rgba(255,255,255,0.07)",
            boxShadow:
              "0 40px 100px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.05), inset 0 -1px 0 rgba(255,255,255,0.02)",
          }}
        >
          <h2 className="text-lg font-medium text-white mb-1 tracking-tight">
            Welcome back
          </h2>
          <p className="text-sm text-[rgba(255,255,255,0.4)] mb-6">
            Sign in to continue
          </p>

          {error && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 mb-5">
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
              <p className="text-sm text-red-300">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className={labelCls}>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
                placeholder="you@company.com"
                required
              />
            </div>
            <div>
              <label className={labelCls}>Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputCls} pr-10`}
                  placeholder="Enter your password"
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[rgba(255,255,255,0.25)] hover:text-[rgba(255,255,255,0.5)] transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <Link
                href="/forgot-password"
                className="text-xs text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.7)] transition-colors"
              >
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-5 rounded-xl text-sm font-medium transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                background:
                  "linear-gradient(135deg, rgba(255,255,255,0.95), rgba(255,255,255,0.85))",
                color: "#0a0a0a",
              }}
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-[#0a0a0a]/30 border-t-[#0a0a0a] rounded-full animate-spin" />
              ) : (
                <>
                  Sign in
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[rgba(255,255,255,0.06)]" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-3 text-[rgba(255,255,255,0.3)]" style={{ background: "rgba(15,15,15,0.8)" }}>
                or
              </span>
            </div>
          </div>

          {/* Google button */}
          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full py-2.5 px-5 rounded-xl text-sm font-medium text-[rgba(255,255,255,0.8)] transition-all duration-200 flex items-center justify-center gap-3 disabled:opacity-50"
            style={{
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.06)",
            }}
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                fill="white"
                fillOpacity="0.9"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="white"
                fillOpacity="0.7"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="white"
                fillOpacity="0.5"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="white"
                fillOpacity="0.6"
              />
            </svg>
            Continue with Google
          </button>

          <p className="text-center text-sm text-[rgba(255,255,255,0.35)] mt-6">
            Don&apos;t have an account?{" "}
            <Link
              href="/signup"
              className="text-[rgba(255,255,255,0.8)] hover:text-white transition-colors font-medium"
            >
              Get started
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
