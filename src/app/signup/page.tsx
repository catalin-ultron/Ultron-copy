"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { AlertCircle, ArrowRight, ArrowUp, Eye, EyeOff } from "lucide-react";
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

      <div className="relative z-10 w-full max-w-[440px] sm:max-w-[600px] flex flex-col items-center">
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
            <div className="flex items-center gap-3 sm:gap-5 mb-10 sm:mb-14">
              <Image src="/logo.png" alt="Ultron" width={40} height={40} className="rounded-xl flex-shrink-0 sm:hidden" />
              <Image src="/logo.png" alt="Ultron" width={72} height={72} className="rounded-2xl flex-shrink-0 hidden sm:block" />
              <h1 className="text-white text-[1.65rem] sm:text-5xl font-semibold whitespace-nowrap" style={{ fontFamily: "Outfit, sans-serif" }}>
                Create your account
              </h1>
            </div>

            {error && (
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 mb-5 w-full">
                <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
                <p className="text-xs text-red-300">{error}</p>
              </div>
            )}

            {/* Breadcrumb — desktop only */}
            {step !== "name" && (
              <button
                type="button"
                onClick={goBack}
                className="hidden sm:block text-xs text-white/50 hover:text-white/80 transition-colors mb-3 self-start"
              >
                {step === "password" ? `${fullName} — ${email}` : fullName}
              </button>
            )}

            {/* Name step */}
            {step === "name" && (
              <form onSubmit={handleNameNext} className="w-full">
                <div className="relative bg-[#0c0c0c] rounded-full border border-[#1a1a1a] pl-4 sm:pl-6 pr-2 sm:pr-3 py-2 sm:py-3 flex items-center gap-2">
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="flex-1 bg-transparent text-sm sm:text-base text-white placeholder:text-white/40 outline-none"
                    placeholder="Full name"
                    required
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white flex items-center justify-center hover:bg-white/90 transition-colors flex-shrink-0"
                  >
                    <ArrowUp className="w-4 h-4 text-black" />
                  </button>
                </div>
              </form>
            )}

            {/* Email step */}
            {step === "email" && (
              <form onSubmit={handleEmailNext} className="w-full">
                <div className="relative bg-[#0c0c0c] rounded-full border border-[#1a1a1a] pl-4 sm:pl-6 pr-2 sm:pr-3 py-2 sm:py-3 flex items-center gap-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="flex-1 bg-transparent text-sm sm:text-base text-white placeholder:text-white/40 outline-none"
                    placeholder="Email"
                    required
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white flex items-center justify-center hover:bg-white/90 transition-colors flex-shrink-0"
                  >
                    <ArrowUp className="w-4 h-4 text-black" />
                  </button>
                </div>
              </form>
            )}

            {/* Password step */}
            {step === "password" && (
              <form onSubmit={handleSubmit} className="w-full">
                <div className="relative bg-[#0c0c0c] rounded-full border border-[#1a1a1a] pl-4 sm:pl-6 pr-2 sm:pr-3 py-2 sm:py-3 flex items-center gap-2">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="flex-1 bg-transparent text-sm sm:text-base text-white placeholder:text-white/40 outline-none"
                    placeholder="Password (min 8 characters)"
                    required
                    minLength={8}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-white/25 hover:text-white/50 transition-colors flex-shrink-0"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white flex items-center justify-center hover:bg-white/90 transition-colors flex-shrink-0 disabled:opacity-40"
                  >
                    {loading ? (
                      <div className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                    ) : (
                      <ArrowUp className="w-4 h-4 text-black" />
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Divider */}
            <div className="relative my-6 w-full">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/[0.08]" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="px-3 text-white/80 sm:text-sm bg-[#0A0A0A]">or</span>
              </div>
            </div>

            {/* Google */}
            <button
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="max-w-[240px] sm:max-w-[320px] mx-auto bg-[#0c0c0c] rounded-full border border-[#1a1a1a] py-2.5 sm:py-3 px-6 text-sm sm:text-base font-medium text-white/90 flex items-center justify-center gap-2.5 disabled:opacity-40 hover:bg-[#111] hover:border-[#222] transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="white" fillOpacity="0.9" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="white" fillOpacity="0.7" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="white" fillOpacity="0.5" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="white" fillOpacity="0.6" />
              </svg>
              Continue with Google
            </button>

            <p className="text-center text-sm sm:text-base text-white/70 mt-5 sm:mt-6">
              Already have an account?{" "}
              <Link href="/login" className="text-white hover:text-white/80 transition-colors font-medium">
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
