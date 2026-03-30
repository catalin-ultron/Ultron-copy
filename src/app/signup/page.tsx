"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { AlertCircle, ArrowRight, Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export default function SignUpPage() {
  const [step, setStep] = useState<"name" | "email" | "password">("name");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);

  function handleNameNext(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStep("email");
  }

  function handleEmailNext(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStep("password");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data: signUpData, error: signUpError } =
        await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
      if (signUpError) throw signUpError;

      if (signUpData.session) {
        await fetch("/api/onboarding", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${signUpData.session.access_token}`,
          },
          body: JSON.stringify({ full_name: fullName || null }),
        });
        window.location.href = "/onboarding";
      } else {
        setEmailSent(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign up failed");
    } finally {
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

  function goBack() {
    setError(null);
    if (step === "password") setStep("email");
    else if (step === "email") setStep("name");
  }

  return (
    <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center px-4 relative overflow-hidden">
      {/* Background video */}
      <img
        src="/hero-background.png"
        alt=""
        className="sm:hidden absolute inset-0 w-full h-full object-cover"
      />
      <video
        autoPlay
        muted
        loop
        playsInline
        controls={false}
        disablePictureInPicture
        preload="auto"
        className="hidden sm:block absolute inset-0 w-full h-full object-cover pointer-events-none [&::-webkit-media-controls]:!hidden [&::-webkit-media-controls-enclosure]:!hidden [&::-webkit-media-controls-panel]:!hidden [&::-webkit-media-controls-start-playback-button]:!hidden"
        style={{ WebkitAppearance: "none" } as React.CSSProperties}
      >
        <source src="/hero-background-video.mp4" type="video/mp4" />
      </video>
      <div className="absolute inset-0 bg-black/30" />

      {/* Card */}
      <div
        className="relative z-10 w-full max-w-[400px] rounded-2xl p-6 sm:p-8"
        style={{
          background: "rgba(10,10,10,0.85)",
          backdropFilter: "blur(40px) saturate(120%)",
          WebkitBackdropFilter: "blur(40px) saturate(120%)",
          border: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        {emailSent ? (
          <div className="text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-white/[0.06] flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6 text-white" />
            </div>
            <h2 className="text-lg font-medium text-white" style={{ fontFamily: "Outfit, sans-serif" }}>
              Check your email
            </h2>
            <p className="text-sm text-white/70">
              We sent a confirmation link to{" "}
              <span className="text-white font-medium">{email}</span>
            </p>
            <p className="text-xs text-white/50">
              Click the link in the email, then come back and sign in.
            </p>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 text-sm text-white hover:text-white/70 transition-colors font-medium mt-2"
            >
              Go to sign in
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="flex items-center gap-3 mb-8">
              <Image src="/logo.png" alt="Ultron" width={32} height={32} className="rounded-lg" />
              <h1 className="text-white text-lg font-medium" style={{ fontFamily: "Outfit, sans-serif" }}>
                Create your account
              </h1>
            </div>

            {error && (
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 mb-5">
                <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
                <p className="text-xs text-red-300">{error}</p>
              </div>
            )}

            {/* Breadcrumb for previous steps */}
            {step !== "name" && (
              <button
                type="button"
                onClick={goBack}
                className="text-xs text-white/50 hover:text-white/80 transition-colors mb-4 block"
              >
                {step === "password" ? `${fullName} — ${email}` : fullName}
              </button>
            )}

            {step === "name" && (
              <form onSubmit={handleNameNext} className="space-y-4">
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-white/[0.06] border border-white/[0.1] rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-white/[0.3] transition-colors"
                  placeholder="Full name"
                  required
                  autoFocus
                />
                <button
                  type="submit"
                  className="w-full px-4 py-2 text-sm bg-white text-black rounded-lg font-medium hover:bg-white/90 transition-colors"
                >
                  Next
                </button>
              </form>
            )}

            {step === "email" && (
              <form onSubmit={handleEmailNext} className="space-y-4">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-white/[0.06] border border-white/[0.1] rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-white/[0.3] transition-colors"
                  placeholder="Email"
                  required
                  autoFocus
                />
                <button
                  type="submit"
                  className="w-full px-4 py-2 text-sm bg-white text-black rounded-lg font-medium hover:bg-white/90 transition-colors"
                >
                  Next
                </button>
              </form>
            )}

            {step === "password" && (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-white/[0.06] border border-white/[0.1] rounded-lg px-3 py-2.5 pr-10 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-white/[0.3] transition-colors"
                    placeholder="Password (min 8 characters)"
                    required
                    minLength={8}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/25 hover:text-white/50 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full px-4 py-2 text-sm bg-white text-black rounded-lg font-medium hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {loading ? (
                    <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin mx-auto" />
                  ) : (
                    "Create account"
                  )}
                </button>
              </form>
            )}

            {/* Divider */}
            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/[0.06]" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="px-3 text-white/30" style={{ background: "rgba(10,10,10,0.85)" }}>or</span>
              </div>
            </div>

            {/* Google */}
            <button
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full py-2.5 rounded-lg text-sm font-medium text-white/80 flex items-center justify-center gap-2.5 disabled:opacity-40 bg-white/[0.06] border border-white/[0.1] hover:bg-white/[0.1] hover:border-white/[0.2] transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="white" fillOpacity="0.9" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="white" fillOpacity="0.7" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="white" fillOpacity="0.5" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="white" fillOpacity="0.6" />
              </svg>
              Continue with Google
            </button>

            <p className="text-center text-sm text-white/35 mt-5">
              Already have an account?{" "}
              <Link href="/login" className="text-white/80 hover:text-white transition-colors font-medium">
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
