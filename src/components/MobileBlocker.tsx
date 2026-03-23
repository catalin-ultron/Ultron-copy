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
    <div className="fixed inset-0 z-[9999] bg-[#0A0A0A] flex items-center justify-center px-6">
      <div className="w-full max-w-[400px] text-center space-y-8">
        {/* Logo */}
        <Image
          src="/logo.png"
          alt="Ultron"
          width={56}
          height={56}
          className="mx-auto rounded-2xl"
        />

        {/* Icon */}
        <div className="flex justify-center">
          <div className="w-14 h-14 rounded-xl bg-[rgba(255,255,255,0.06)] flex items-center justify-center">
            <Monitor className="w-7 h-7 text-white" />
          </div>
        </div>

        {/* Message */}
        <div className="space-y-3">
          <h1 className="text-2xl font-semibold text-white">
            Ultron is built for serious work
          </h1>
          <p className="text-sm text-[rgba(255,255,255,0.5)] leading-relaxed">
            For the best experience, open Ultron on your desktop.
            Your account is ready and waiting.
          </p>
        </div>

        {/* Copy link */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 justify-center px-4 py-3 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.1)]">
            <code className="text-sm font-mono text-white">{APP_URL}</code>
            <button
              onClick={handleCopy}
              className="p-1.5 rounded-lg border border-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
            >
              {copied ? (
                <Check className="w-4 h-4 text-white" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
          {copied && (
            <p className="text-xs text-[rgba(255,255,255,0.6)]">Link copied</p>
          )}
        </div>
      </div>
    </div>
  );
}
