"use client";

import React, { lazy, Suspense, useState, useEffect } from "react";
import { usePostHog } from 'posthog-js/react';

const UltronHeroCanvas = lazy(() => import("@/components/landing/UltronHeroCanvas"));
const ChatInterface = lazy(() => import("@/components/landing/ChatInterface"));

function ClientOnly({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <>{fallback}</>;
  return <>{children}</>;
}

type HeroVariant = "deal" | "enterprise" | "founders" | "home";

const CONFIGS: Record<HeroVariant, {
  titleLines: string[];
  titleMode: "word" | "heading";
  chatPlaceholder: string;
  announcementLabel: string;
  announcementHref: string;
  navCTAs: { label: string; href: string; hideOnMobile?: boolean }[];
}> = {
  home: {
    titleLines: ["ultron"],
    titleMode: "word",
    chatPlaceholder: "From zero to autonomous company in one command",
    announcementLabel: "",
    announcementHref: "",
    navCTAs: [
      { label: "Try Ultron", href: "/login" },
      { label: "Learn More", href: "https://work.51ultron.com", hideOnMobile: true },
    ],
  },
  deal: {
    titleLines: ["ultron"],
    titleMode: "word",
    chatPlaceholder: "Message Ultron or type / to assign agents",
    announcementLabel: "Investment Deck",
    announcementHref: "https://www.nexitynetwork.org/company/deck?tab=deck",
    navCTAs: [
      { label: "Try Ultron", href: "/login" },
      { label: "Schedule a Call", href: "https://calendly.com/catalinfetean/30min", hideOnMobile: true },
    ],
  },
  enterprise: {
    titleLines: ["Delegate 70% of GTM Work to Ultron", "within 6 weeks"],
    titleMode: "heading",
    chatPlaceholder: "Hire AI Employees and scale GTM results without scaling headcount",
    announcementLabel: "Schedule a Call",
    announcementHref: "https://cal.com",
    navCTAs: [
      { label: "Try Ultron", href: "/login" },
    ],
  },
  founders: {
    titleLines: ["The Growth Engine Behind", "100x Founder-Led Businesses"],
    titleMode: "heading",
    chatPlaceholder: "Go from zero to autonomous company in one command.",
    announcementLabel: "Schedule a Call",
    announcementHref: "https://cal.com",
    navCTAs: [
      { label: "Try Ultron", href: "/login" },
    ],
  },
};

export default function HeroSection({ variant }: { variant: HeroVariant }) {
  const config = CONFIGS[variant];
  const posthog = usePostHog();

  const handleNavClick = (label: string, href: string) => {
    posthog.capture('hero_nav_clicked', {
      label,
      href,
      variant,
      url: window.location.pathname,
    });
  };

  const handleAnnouncementClick = () => {
    posthog.capture('hero_announcement_clicked', {
      label: config.announcementLabel,
      href: config.announcementHref,
      variant,
      url: window.location.pathname,
    });
  };
    <div className="min-h-screen bg-[#0C0C0C]">
      <nav className="fixed inset-x-0 top-0 z-50 flex h-[56px] items-center justify-between px-5 text-sm text-white lg:px-20">
        <a href="/" aria-label="Ultron home">
          <img src="/newlogo.png" alt="Ultron" width={36} height={36} className="h-[36px] w-[36px] rounded-md" />
        </a>
        <div className="flex items-center gap-3">
          {config.navCTAs.map((cta) => (
            <a
              key={cta.label}
              href={cta.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`${cta.hideOnMobile ? "hidden sm:inline-flex" : "inline-flex"} h-[36px] items-center rounded-full border border-white/60 px-5 font-season text-[12px] font-medium uppercase tracking-[0.15em] text-white transition-colors hover:bg-white/10`}
              onClick={() => handleNavClick(cta.label, cta.href)}
            >
              {cta.label}
            </a>
          ))}
        </div>
      </nav>

      <section className="relative h-dvh h-screen overflow-hidden bg-[#0C0C0C]">
        <div className="absolute inset-0 z-0">
          <ClientOnly fallback={<div className="h-full w-full bg-[#0C0C0C]" />}>
            <Suspense fallback={<div className="h-full w-full bg-[#0C0C0C]" />}>
              <UltronHeroCanvas titleLines={config.titleLines} titleMode={config.titleMode} />
            </Suspense>
          </ClientOnly>
        </div>

        <div className="absolute inset-x-0 bottom-16 sm:bottom-20 z-10 mx-auto w-[92vw] sm:w-[62vw] max-w-[880px] px-4 sm:px-[1.4vw]">
          <Suspense fallback={<div className="aspect-[1116/549] w-full rounded bg-[#0C0C0C]" />}>
            <ChatInterface placeholder={config.chatPlaceholder} />
          </Suspense>
        </div>

        {config.announcementLabel && (
        <div className="absolute inset-x-0 bottom-0 z-10 px-5 py-4 lg:px-20">
          <div className="hidden sm:flex items-center justify-between">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="shrink-0 text-white/70"><path d="M8 2v12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/><path d="M3 9l5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            {config.announcementLabel && (
              <a
                href={config.announcementHref}
                target={config.announcementHref.startsWith("http") ? "_blank" : undefined}
                rel={config.announcementHref.startsWith("http") ? "noopener noreferrer" : undefined}
                className="inline-flex h-[36px] shrink-0 items-center rounded-full border border-white/60 px-5 font-season text-[12px] font-medium uppercase tracking-[0.15em] text-white transition-colors hover:bg-white/10"
                onClick={handleAnnouncementClick}
              >
                {config.announcementLabel}
              </a>
            )}
          </div>
        </div>
        )}
      </section>
    </div>
  );
}
