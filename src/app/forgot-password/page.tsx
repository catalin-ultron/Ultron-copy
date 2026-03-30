"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { AlertCircle, ArrowUp } from "lucide-react";
import Image from "next/image";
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
    <div className="h-screen bg-[#0A0A0A] flex flex-col items-center justify-center px-4 relative overflow-hidden">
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
        {sent ? (
          <>
            {/* Header */}
            <div className="flex items-center gap-3 sm:gap-5 mb-8 sm:mb-10">
              <Image src="/logo.png" alt="Ultron" width={40} height={40} className="rounded-xl flex-shrink-0 sm:hidden" />
              <Image src="/logo.png" alt="Ultron" width={72} height={72} className="rounded-2xl flex-shrink-0 hidden sm:block" />
              <h1 className="text-white text-[1.65rem] sm:text-5xl font-semibold whitespace-nowrap" style={{ fontFamily: "Outfit, sans-serif" }}>
                Check your email
              </h1>
            </div>

            <p className="text-base sm:text-lg text-white/70 text-center mb-2">
              We sent a password reset link to{" "}
              <span className="text-white font-medium">{email}</span>
            </p>

            <Link
              href="/login"
              className="text-sm sm:text-base text-white/50 hover:text-white/80 transition-colors mt-4"
            >
              Back to sign in
            </Link>
          </>
        ) : (
          <>
            {/* Header */}
            <div className="flex items-center gap-3 sm:gap-5 mb-10 sm:mb-14">
              <Image src="/logo.png" alt="Ultron" width={40} height={40} className="rounded-xl flex-shrink-0 sm:hidden" />
              <Image src="/logo.png" alt="Ultron" width={72} height={72} className="rounded-2xl flex-shrink-0 hidden sm:block" />
              <h1 className="text-white text-[1.65rem] sm:text-5xl font-semibold whitespace-nowrap" style={{ fontFamily: "Outfit, sans-serif" }}>
                Reset your password
              </h1>
            </div>

            {error && (
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 mb-5 w-full">
                <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
                <p className="text-xs text-red-300">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="w-full">
              <div className="relative bg-[#0c0c0c] rounded-full border border-[#1a1a1a] pl-4 sm:pl-6 pr-2 sm:pr-3 py-2 sm:py-3 flex items-center gap-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="flex-1 bg-transparent text-base text-white placeholder:text-white/50 outline-none"
                  placeholder="Email"
                  required
                  autoFocus
                />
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

            <Link
              href="/login"
              className="text-sm sm:text-base text-white/50 hover:text-white/80 transition-colors mt-6"
            >
              Back to sign in
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
