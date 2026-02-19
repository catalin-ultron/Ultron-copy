"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { AlertCircle, ArrowRight, Eye, EyeOff } from "lucide-react";
import Link from "next/link";

function generateWorkspaceCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "UTR-";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export default function SignUpPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);

  const passwordValid = password.length >= 8;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!passwordValid) {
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

      // If session exists → auto-confirmed, set up profile and go to onboarding
      if (signUpData.session) {
        const userId = signUpData.user!.id;
        // Use upsert in case DB trigger already created the profile row
        await supabase.from("profiles").upsert(
          {
            id: userId,
            full_name: fullName || null,
            plan: "free",
            workspace_code: generateWorkspaceCode(),
            onboarding_completed: false,
          },
          { onConflict: "id", ignoreDuplicates: true }
        );
        // Ensure full_name is set even if trigger already created the row
        await supabase
          .from("profiles")
          .update({ full_name: fullName || null, onboarding_completed: false })
          .eq("id", userId);
        router.push("/onboarding");
      } else {
        // Email confirmation required — show check-email state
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
          scopes:
            "email profile https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/drive",
        },
      });
      if (googleError) throw googleError;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed");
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
          {emailSent ? (
            <div className="text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[rgba(52,199,89,0.1)] border border-[rgba(52,199,89,0.2)] flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6 text-[#34C759]" />
              </div>
              <h2 className="text-xl font-heading font-semibold text-white">
                Check your email
              </h2>
              <p className="text-sm text-[rgba(255,255,255,0.4)]">
                We sent a confirmation link to{" "}
                <span className="text-white font-medium">{email}</span>
              </p>
              <p className="text-xs text-[rgba(255,255,255,0.3)]">
                Click the link in the email, then come back and sign in.
              </p>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 text-sm text-[#DA4E24] hover:text-[#E8622C] transition-colors font-medium mt-2"
              >
                Go to sign in
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
          <>
          <h2 className="text-xl font-heading font-semibold text-white mb-6">
            Create your account
          </h2>

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-[rgba(255,69,58,0.08)] border border-[rgba(255,69,58,0.2)] mb-5">
              <AlertCircle className="w-4 h-4 text-[#FF453A] flex-shrink-0" />
              <p className="text-sm text-[#FF453A]">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                Full name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full bg-[#000000] border border-[rgba(255,255,255,0.08)] rounded-[10px] px-4 py-2.5 text-white placeholder-[rgba(255,255,255,0.2)] outline-none transition-all duration-200 focus:border-[#DA4E24] focus:shadow-[0_0_0_3px_rgba(218,78,36,0.1)]"
                placeholder="Your full name"
                required
              />
            </div>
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
            <div>
              <label className="block text-sm font-medium text-[rgba(255,255,255,0.5)] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#000000] border border-[rgba(255,255,255,0.08)] rounded-[10px] px-4 py-2.5 pr-10 text-white placeholder-[rgba(255,255,255,0.2)] outline-none transition-all duration-200 focus:border-[#DA4E24] focus:shadow-[0_0_0_3px_rgba(218,78,36,0.1)]"
                  placeholder="Min 8 characters"
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)] transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {password.length > 0 && (
                <p
                  className={`text-xs mt-1.5 ${passwordValid ? "text-[#34C759]" : "text-[rgba(255,255,255,0.3)]"}`}
                >
                  {passwordValid
                    ? "Password strength: Good"
                    : `${8 - password.length} more character${8 - password.length === 1 ? "" : "s"} needed`}
                </p>
              )}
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
                  Create account
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[rgba(255,255,255,0.08)]" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-3 bg-[#0A0A0A] text-[rgba(255,255,255,0.3)]">
                or
              </span>
            </div>
          </div>

          {/* Google button */}
          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full py-2.5 px-5 rounded-xl font-medium text-white transition-all duration-200 flex items-center justify-center gap-3 bg-transparent border border-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.15)] disabled:opacity-40"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
            Continue with Google
          </button>

          <p className="text-center text-sm text-[rgba(255,255,255,0.3)] mt-6">
            Already have an account?{" "}
            <Link
              href="/login"
              className="text-[#DA4E24] hover:text-[#E8622C] transition-colors font-medium"
            >
              Sign in
            </Link>
          </p>
          </>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-[rgba(255,255,255,0.25)] mt-6 leading-relaxed">
          By creating an account, you agree to Ultron&apos;s{" "}
          <a
            href="https://51ultron.com/terms-conditions"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-[rgba(255,255,255,0.5)] transition-colors"
          >
            Terms of Service
          </a>{" "}
          and{" "}
          <a
            href="https://51ultron.com/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-[rgba(255,255,255,0.5)] transition-colors"
          >
            Privacy Policy
          </a>
        </p>
      </div>
    </div>
  );
}
