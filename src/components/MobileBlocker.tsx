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
    <div className="fixed inset-0 z-[9999] bg-[#000000] flex items-center justify-center px-6">
      <div className="w-full max-w-[400px] text-center space-y-8">
        {/* Logo */}
        <Image
          src="/logo.png"
          alt="Ultron"
          width={56}
          height={56}
          className="mx-auto"
        />

        {/* Icon */}
        <div className="flex justify-center">
          <div className="w-16 h-16 rounded-2xl bg-[rgba(218,78,36,0.1)] border border-[rgba(218,78,36,0.2)] flex items-center justify-center">
            <Monitor className="w-8 h-8 text-[#DA4E24]" />
          </div>
        </div>

        {/* Message */}
        <div className="space-y-3">
          <h1 className="text-2xl font-heading font-bold text-white">
            Ultron is built for serious work
          </h1>
          <p className="text-sm text-[rgba(255,255,255,0.4)] leading-relaxed">
            For the best experience, open Ultron on your desktop.
            Your account is ready and waiting.
          </p>
        </div>

        {/* Copy link */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 justify-center px-4 py-3 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)]">
            <code className="text-sm font-mono text-[#DA4E24]">{APP_URL}</code>
            <button
              onClick={handleCopy}
              className="p-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
            >
              {copied ? (
                <Check className="w-4 h-4 text-[#DA4E24]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
          {copied && (
            <p className="text-xs text-[#DA4E24]">Link copied!</p>
          )}
        </div>
      </div>
    </div>
  );
}
