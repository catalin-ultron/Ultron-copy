"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Monitor, Copy, Check } from "lucide-react";

const APP_URL = "app.51ultron.com";

export default function MobileBlocker() {
  const [isMobile, setIsMobile] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    function check() {
      setIsMobile(window.innerWidth < 1024);
    }
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  if (!isMobile) return null;

  function handleCopy() {
    navigator.clipboard.writeText(`https://${APP_URL}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="fixed inset-0 z-[9999] bg-[#0A0A0A] flex flex-col items-center justify-center px-6 overflow-hidden">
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

      <div className="relative z-10 w-full max-w-[400px] text-center flex flex-col items-center">
        {/* Logo */}
        <Image
          src="/logo.png"
          alt="Ultron"
          width={56}
          height={56}
          className="rounded-2xl mb-6"
        />

        {/* Icon */}
        <div className="w-14 h-14 rounded-xl bg-white/[0.06] border border-white/[0.08] flex items-center justify-center mb-8">
          <Monitor className="w-7 h-7 text-white" />
        </div>

        {/* Message */}
        <h1 className="text-2xl font-semibold text-white mb-3" style={{ fontFamily: "Outfit, sans-serif" }}>
          Ultron is built for serious work
        </h1>
        <p className="text-sm text-white/50 leading-relaxed mb-8">
          For the best experience, open Ultron on your desktop.
          Your account is ready and waiting.
        </p>

        {/* Copy link */}
        <div className="bg-[#0c0c0c] rounded-full border border-[#1a1a1a] px-5 py-3 flex items-center gap-3">
          <code className="text-sm font-mono text-white">{APP_URL}</code>
          <button
            onClick={handleCopy}
            className="text-white/50 hover:text-white transition-colors"
          >
            {copied ? (
              <Check className="w-4 h-4 text-white" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>
        </div>
        {copied && (
          <p className="text-xs text-white/60 mt-2">Link copied</p>
        )}
      </div>
    </div>
  );
}
