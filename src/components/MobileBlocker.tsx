"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Copy, Check } from "lucide-react";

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
      {/* Background — static image only since this is mobile */}
      <img
        src="/hero-background.png"
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div className="absolute inset-0 bg-black/50" />

      <div className="relative z-10 w-full max-w-[400px] flex flex-col items-center">
        {/* Header — same pattern as auth pages */}
        <div className="flex items-center gap-3 mb-8">
          <Image src="/logo.png" alt="Ultron" width={40} height={40} className="rounded-xl flex-shrink-0" />
          <h1 className="text-white text-[1.65rem] font-semibold whitespace-nowrap" style={{ fontFamily: "Outfit, sans-serif" }}>
            Built for serious work
          </h1>
        </div>

        <p className="text-sm text-white/70 leading-relaxed text-center mb-8">
          For the best experience, open Ultron on your desktop. Your account is ready and waiting.
        </p>

        {/* Copy link — same input style as auth pages */}
        <div className="bg-[#0c0c0c] rounded-full border border-[#1a1a1a] pl-5 pr-3 py-2.5 flex items-center gap-3">
          <code className="text-sm font-mono text-white">{APP_URL}</code>
          <button
            onClick={handleCopy}
            className="w-8 h-8 rounded-full bg-white flex items-center justify-center hover:bg-white/90 transition-colors flex-shrink-0"
          >
            {copied ? (
              <Check className="w-4 h-4 text-black" />
            ) : (
              <Copy className="w-4 h-4 text-black" />
            )}
          </button>
        </div>
        {copied && (
          <p className="text-xs text-white/60 mt-3">Link copied</p>
        )}
      </div>
    </div>
  );
}
