"use client";

import React from "react";
import HeroSection from "@/components/landing/HeroSection";
import DealWhat from "./deal-what";
import DealReplaces from "./deal-replaces";
import DealRoadmap from "./deal-roadmap";
import DealClosing from "./deal-closing";

export default function DealPage() {
  return (
    <>
      <HeroSection variant="deal" />

      <div className="bg-[#0C0C0C]">
        <div className="mx-auto max-w-[960px] px-5 lg:px-0">
          <Section><DealWhat /></Section>
        </div>

        {/* Full-bleed constellation */}
        <DealReplaces />

        {/* Roadmap — full-bleed timeline, header/content align to 960px internally */}
        <Section><DealRoadmap /></Section>
      </div>

      <DealClosing />
    </>
  );
}

function Section({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <section className="border-b border-white/[0.06] py-24 last:border-0">
      {children}
    </section>
  );
}
