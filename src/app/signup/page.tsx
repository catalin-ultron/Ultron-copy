"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { AlertCircle, ArrowUp, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import AuthPageBackground from "@/components/AuthPageBackground";

function GoogleIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className}>
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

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
        const headers = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${signUpData.session.access_token}`,
        };
        await fetch("/api/onboarding", {
          method: "PATCH",
          headers,
          body: JSON.stringify({ full_name: fullName || null }),
        });
        await fetch("/api/onboarding", { method: "POST", headers });
        window.location.href = "/dashboard/chat";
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

  return (
    <div className="h-screen h-[100dvh] bg-[#0A0A0A] relative overflow-hidden">
      <AuthPageBackground />

      <div
        className="absolute left-1/2 -translate-x-1/2 z-10 w-full max-w-[560px] px-4 sm:px-6"
        style={{ top: "58%" }}
      >
        <div className="flex flex-col gap-3">
          {emailSent ? (
            <>
              <span className="self-start inline-flex items-center px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[12px] sm:text-[13px] text-white/70 font-medium" style={{ fontFamily: "Outfit, sans-serif" }}>
                Check your email
              </span>

              <p className="text-sm sm:text-base text-white/70 leading-relaxed px-1">
                We sent a confirmation link to{" "}
                <span className="text-white font-medium">{email}</span>. Click
                the link, then sign in.
              </p>

              <div className="flex items-center justify-end mt-1 px-2">
                <Link
                  href="/login"
                  className="text-[13px] text-white/60 hover:text-white/90 transition-colors"
                >
                  <span className="text-white font-medium">Go to sign in</span>
                </Link>
              </div>
            </>
          ) : (
            <>
              <span className="self-start inline-flex items-center px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[12px] sm:text-[13px] text-white/70 font-medium" style={{ fontFamily: "Outfit, sans-serif" }}>
                Create your account
              </span>

              {error && (
                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20">
                  <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
                  <p className="text-xs text-red-300">{error}</p>
                </div>
              )}

              {step === "name" && (
                <form onSubmit={handleNameNext}>
                  <div className="flex items-center rounded-full border border-[#1a1a1a] bg-[#0c0c0c] p-1 pl-5 gap-2">
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      style={{ fontSize: "16px" }}
                      className="w-[60%] min-w-0 bg-transparent py-2 text-white placeholder:text-white/40 outline-none"
                      placeholder="Full name"
                      required
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={loading}
                      className="ml-auto shrink-0 flex items-center justify-center gap-2 h-10 px-5 rounded-full bg-white hover:bg-white/90 text-black text-sm font-medium transition-colors disabled:opacity-40"
                    >
                      <GoogleIcon className="w-4 h-4" />
                      Google
                    </button>
                  </div>
                </form>
              )}

              {step === "email" && (
                <form onSubmit={handleEmailNext}>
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
                      className="shrink-0 w-10 h-10 rounded-full bg-white hover:bg-white/90 text-black flex items-center justify-center transition-colors"
                      aria-label="Continue"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {step === "password" && (
                <form onSubmit={handleSubmit}>
                  <div className="flex items-center rounded-full border border-[#1a1a1a] bg-[#0c0c0c] p-1 pl-5 gap-2">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      style={{ fontSize: "16px" }}
                      className="flex-1 min-w-0 bg-transparent py-2 text-white placeholder:text-white/40 outline-none"
                      placeholder="Password (min 8 characters)"
                      required
                      minLength={8}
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
                      className="shrink-0 w-10 h-10 rounded-full bg-white hover:bg-white/90 text-black flex items-center justify-center disabled:opacity-40 transition-colors"
                      aria-label="Create account"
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

              <div className="flex items-center justify-end mt-1 px-2">
                <Link href="/login" className="text-[13px] text-white/60 hover:text-white/90 transition-colors">
                  Already have an account?{" "}
                  <span className="text-white font-medium">Sign in</span>
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
