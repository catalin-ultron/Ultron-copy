"use client";

import { useState, useCallback } from "react";
import Image from "next/image";
import {
  Brain, Eye, Zap, Shield, Activity, Target,
  Globe, GitBranch, Check, ArrowUp, X,
} from "lucide-react";
import ChatInterface from "@/components/ChatInterface";

// ─── Static data for text sections ───────────────────────────────────────────

const FEATURES = [
  { Icon: Brain,     title: "Parallel agents.",           body: "Multiple AI agents execute simultaneously — research, outreach, content, and ops run without waiting for each other." },
  { Icon: Eye,       title: "Real-time visibility.",      body: "Watch multi-agent work unfold live. Every action, decision, and output is logged and surfaced as it happens." },
  { Icon: Zap,       title: "Revenue without headcount.", body: "Scale your pipeline, content, and operations without adding a single employee." },
  { Icon: GitBranch, title: "Coordinated intelligence.",  body: "Agents share memory and context. They work together, not in isolation." },
  { Icon: Globe,     title: "Plug-and-play integrations.",body: "Connect LinkedIn, email, GitHub, Slack, and more. Ultron operates across your entire stack." },
  { Icon: Check,     title: "Always on.",                 body: "Your business runs 24/7. Scheduled tasks, automations, and agents fire on your timeline." },
];

// ─── Unlock modal ─────────────────────────────────────────────────────────────

function UnlockModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[999] flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div
        className="relative bg-[#141414] border border-[rgba(255,255,255,0.1)] rounded-2xl p-8 max-w-sm w-full shadow-[0_32px_80px_rgba(0,0,0,0.8)] text-center"
        onClick={e => e.stopPropagation()}
      >
        <div className="w-12 h-12 rounded-2xl bg-[rgba(218,78,36,0.12)] border border-[rgba(218,78,36,0.2)] flex items-center justify-center mx-auto mb-5">
          <Image src="/logo.png" alt="Ultron" width={28} height={28} className="rounded-lg" />
        </div>
        <h2 className="text-[18px] font-heading font-semibold text-white mb-2 leading-snug">
          Unlock Ultron&apos;s powerful engine
        </h2>
        <p className="text-[13px] text-[rgba(255,255,255,0.5)] mb-7 leading-relaxed">
          Sign in to deploy AI agents, automate your pipeline, and run your business on autopilot.
        </p>
        <a
          href="https://app.51ultron.com/login"
          className="block w-full py-2.5 rounded-xl bg-[#DA4E24] hover:bg-[#E8622C] text-white text-[13px] font-heading font-semibold transition-colors mb-3"
        >
          Sign in to Ultron
        </a>
        <a
          href="https://app.51ultron.com/signup"
          className="block w-full py-2.5 rounded-xl bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.7)] text-[13px] font-heading transition-colors border border-[rgba(255,255,255,0.08)]"
        >
          Create free account
        </a>
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-[rgba(255,255,255,0.3)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

// ─── Demo chat wrapper — real ChatInterface, click-intercepted ────────────────

function DemoChatWrapper({ onInteract }: { onInteract: () => void }) {
  return (
    <div className="relative w-full max-w-3xl mx-auto rounded-2xl overflow-hidden shadow-[0_40px_120px_rgba(0,0,0,0.75)] border border-[rgba(255,255,255,0.07)]" style={{ height: 540 }}>
      {/* Real ChatInterface — rendered visually, no pointer events so API failures are silent */}
      <div className="w-full h-full" style={{ pointerEvents: "none" }}>
        <ChatInterface
          conversationId={null}
          department="sales"
          onConversationCreated={() => {}}
          onDepartmentChange={() => {}}
          onAgentDispatched={() => {}}
          onEmptyStateChange={() => {}}
        />
      </div>
      {/* Transparent click interceptor on top */}
      <div
        className="absolute inset-0 z-20"
        style={{ cursor: "pointer" }}
        onClick={onInteract}
      />
    </div>
  );
}

// ─── Bento card ───────────────────────────────────────────────────────────────

function BentoCard({ title, body, img, imgAlt }: {
  title: string; body: string; img: string; imgAlt: string;
}) {
  return (
    <div className="rounded-2xl border border-[rgba(255,255,255,0.07)] bg-[rgba(255,255,255,0.02)] overflow-hidden flex flex-col">
      <div className="p-7 pb-0">
        <h3 className="text-[17px] font-heading font-semibold text-white mb-2">{title}</h3>
        <p className="text-[13px] text-[rgba(255,255,255,0.47)] leading-relaxed">{body}</p>
      </div>
      <div className="flex-1 flex items-end justify-center px-6 pt-6 overflow-hidden">
        <Image
          src={img}
          alt={imgAlt}
          width={520}
          height={300}
          className="rounded-t-xl border border-[rgba(255,255,255,0.09)] object-cover object-top shadow-[0_-16px_48px_rgba(0,0,0,0.6)]"
        />
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function LandingPage() {
  const [showModal, setShowModal] = useState(false);
  const handleInteract = useCallback(() => setShowModal(true), []);

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white">

      {/* Nav */}
      <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-6 py-4 border-b border-[rgba(255,255,255,0.05)] bg-[rgba(13,13,13,0.9)] backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <Image src="/logo.png" alt="Ultron" width={26} height={26} className="rounded-xl" />
          <span className="font-heading font-semibold text-white text-[15px]">Ultron</span>
        </div>
        <a
          href="https://app.51ultron.com/login"
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#DA4E24] hover:bg-[#E8622C] text-white text-[13px] font-heading font-semibold transition-colors"
        >
          Sign in
        </a>
      </nav>

      {/* Hero */}
      <section className="pt-28 pb-14 px-6 flex flex-col items-center text-center">
        <div className="mb-8">
          <Image
            src="/logo.png"
            alt="Ultron"
            width={72}
            height={72}
            className="rounded-[18px] animate-logo-spin mx-auto shadow-[0_0_40px_rgba(218,78,36,0.2)]"
          />
        </div>

        <h1 className="font-heading font-semibold text-white text-[40px] md:text-[52px] lg:text-[60px] leading-[1.08] tracking-tight max-w-3xl mb-5">
          Go from zero to autonomous company<br className="hidden md:block" /> in one command.
        </h1>
        <p className="text-[rgba(255,255,255,0.48)] text-[17px] max-w-xl mb-3 leading-relaxed font-body">
          Hire AI employees, set goals, automate jobs — and your business runs itself.
        </p>
        <p className="text-[rgba(255,255,255,0.3)] text-[14px] max-w-lg mb-12 leading-relaxed font-body">
          Plug Ultron into your operations for coordinated, parallel execution across your entire business.
        </p>

        {/* Real chat UI */}
        <DemoChatWrapper onInteract={handleInteract} />

        <p className="mt-7 text-[11px] text-[rgba(255,255,255,0.25)] tracking-wide font-body">
          Watch multi-agent work unfold in real-time · Scale revenue without headcount
        </p>
      </section>

      {/* Features */}
      <section className="px-6 pb-10 max-w-5xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <BentoCard
            title="Run every operation in parallel."
            body="Multiple AI agents execute simultaneously — research, outreach, content, and ops fire at the same time without waiting."
            img="/landing/card-board.webp"
            imgAlt="Multi-agent parallel execution"
          />
          <BentoCard
            title="Watch work unfold in real-time."
            body="Every action, decision, and output surfaces live. Full visibility into what your AI team is doing and why."
            img="/landing/issues.webp"
            imgAlt="Real-time agent activity feed"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-14">
          <BentoCard
            title="Plan at the speed of thought."
            body="Set a goal once. Ultron maps the execution plan, assigns agents, and delivers results — no micromanagement needed."
            img="/landing/roadmap.webp"
            imgAlt="Autonomous goal planning"
          />
          <BentoCard
            title="Make it yours."
            body="Every agent knows your ICP, industry, tone, and strategy before it starts working. Customized from day one."
            img="/landing/card-views.webp"
            imgAlt="Custom configurations"
          />
        </div>

        {/* Text feature grid */}
        <div className="border-t border-[rgba(255,255,255,0.06)] pt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-9 mb-16">
          {FEATURES.map(({ Icon, title, body }) => (
            <div key={title}>
              <div className="flex items-center gap-2 mb-2">
                <Icon className="w-3.5 h-3.5 text-[rgba(255,255,255,0.35)]" />
                <span className="text-[13px] font-heading font-semibold text-white">{title}</span>
              </div>
              <p className="text-[13px] text-[rgba(255,255,255,0.42)] leading-relaxed font-body">{body}</p>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="relative rounded-2xl border border-[rgba(218,78,36,0.18)] bg-[rgba(218,78,36,0.03)] p-10 text-center overflow-hidden mb-4">
          <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(ellipse at 50% 100%, rgba(218,78,36,0.08) 0%, transparent 70%)" }} />
          <h2 className="font-heading font-semibold text-white text-[26px] md:text-[32px] mb-3 leading-[1.1] relative">
            Integrate the operating layer that turns<br className="hidden md:block" /> a single command into company-wide execution.
          </h2>
          <p className="text-[rgba(255,255,255,0.42)] text-[14px] mb-8 relative max-w-lg mx-auto font-body leading-relaxed">
            Join founders, operators, and growth teams running their business on Ultron.
          </p>
          <a
            href="https://app.51ultron.com/signup"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#DA4E24] hover:bg-[#E8622C] text-white text-[14px] font-heading font-semibold transition-colors relative"
          >
            Start for free
            <ArrowUp className="w-4 h-4 rotate-45" />
          </a>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[rgba(255,255,255,0.05)] px-6 py-8">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Image src="/logo.png" alt="Ultron" width={20} height={20} className="rounded-lg" />
            <span className="text-[13px] text-[rgba(255,255,255,0.35)] font-heading">Ultron · 51ultron.com</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="https://app.51ultron.com/login" className="text-[13px] text-[rgba(255,255,255,0.38)] hover:text-white transition-colors font-body">Sign in</a>
            <a href="https://app.51ultron.com/signup" className="text-[13px] text-[rgba(255,255,255,0.38)] hover:text-white transition-colors font-body">Sign up</a>
          </div>
        </div>
      </footer>

      {/* Unlock modal */}
      {showModal && <UnlockModal onClose={() => setShowModal(false)} />}
    </div>
  );
}
