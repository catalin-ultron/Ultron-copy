"use client";

import React, { lazy, Suspense, useState, useEffect } from "react";

const UltronHeroCanvas = lazy(() => import("@/components/landing/UltronHeroCanvas"));
const ChatInterface = lazy(() => import("@/components/landing/ChatInterface"));

function ClientOnly({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <>{fallback}</>;
  return <>{children}</>;
}

export default function DealHero() {
  return (
    <section className="relative h-dvh h-screen overflow-hidden bg-[#0C0C0C]">
      {/* Canvas — fills entire hero */}
      <div className="absolute inset-0 z-0">
        <ClientOnly fallback={<div className="h-full w-full bg-[#0C0C0C]" />}>
          <Suspense fallback={<div className="h-full w-full bg-[#0C0C0C]" />}>
            <UltronHeroCanvas />
          </Suspense>
        </ClientOnly>
      </div>

      {/* Chat interface — overlaid near bottom */}
      <div className="absolute inset-x-0 bottom-16 sm:bottom-20 z-10 mx-auto w-[92vw] sm:w-[62vw] max-w-[880px] px-4 sm:px-[1.4vw]">
        <Suspense fallback={<div className="aspect-[1116/549] w-full rounded bg-[#0C0C0C]" />}>
          <ChatInterface />
        </Suspense>
      </div>

      {/* Announcement bar — flush bottom */}
      <div className="absolute inset-x-0 bottom-0 z-10 px-5 py-4 lg:px-20">
        {/* Desktop */}
        <div className="hidden sm:flex items-center justify-between">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="shrink-0 text-white/70"><path d="M8 2v12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/><path d="M3 9l5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          <a
            href="#"
            className="inline-flex h-[36px] shrink-0 items-center rounded-full border border-white/60 px-5 font-season text-[12px] font-medium uppercase tracking-[0.15em] text-white transition-colors hover:bg-white/10"
          >
            Read Announcement
          </a>
        </div>
      </div>
    </section>
  );
}
