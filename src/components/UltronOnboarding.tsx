"use client";

import React from "react";
import Image from "next/image";
import { Carousel, Card, CardData } from "@/components/ui/apple-cards-carousel";

// ---------------------------------------------------------------------------
// SVG backgrounds — pure geometric, no text, brand orange on dark
// ---------------------------------------------------------------------------

/** Card 1: Agent swarm — orchestrator + spoke agents */
function AgentNetworkBg() {
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <defs>
        <radialGradient id="an1" cx="50%" cy="85%" r="60%">
          <stop offset="0%" stopColor="#220d00" />
          <stop offset="100%" stopColor="#0D0D0D" />
        </radialGradient>
      </defs>
      <rect width="190" height="240" fill="url(#an1)" />
      {/* Spokes */}
      <line x1="95" y1="198" x2="32" y2="148" stroke="#DA4E24" strokeOpacity="0.22" strokeWidth="1" />
      <line x1="95" y1="198" x2="158" y2="142" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />
      <line x1="95" y1="198" x2="55" y2="100" stroke="#DA4E24" strokeOpacity="0.14" strokeWidth="1" strokeDasharray="4 5" />
      <line x1="95" y1="198" x2="142" y2="90" stroke="#DA4E24" strokeOpacity="0.12" strokeWidth="1" strokeDasharray="4 5" />
      <line x1="95" y1="198" x2="92" y2="76" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />
      {/* Cross-links */}
      <line x1="32" y1="148" x2="55" y2="100" stroke="#DA4E24" strokeOpacity="0.06" strokeWidth="0.5" />
      <line x1="158" y1="142" x2="142" y2="90" stroke="#DA4E24" strokeOpacity="0.06" strokeWidth="0.5" />
      {/* Agent nodes */}
      <circle cx="32" cy="148" r="5" fill="#DA4E24" fillOpacity="0.85" />
      <circle cx="32" cy="148" r="11" fill="#DA4E24" fillOpacity="0.07" />
      <circle cx="158" cy="142" r="5" fill="#DA4E24" fillOpacity="0.6" />
      <circle cx="158" cy="142" r="11" fill="#DA4E24" fillOpacity="0.06" />
      <circle cx="55" cy="100" r="4" fill="#DA4E24" fillOpacity="0.5" />
      <circle cx="142" cy="90" r="4" fill="#DA4E24" fillOpacity="0.45" />
      <circle cx="92" cy="76" r="5" fill="#DA4E24" fillOpacity="0.6" />
      {/* Orchestrator */}
      <circle cx="95" cy="198" r="12" fill="#DA4E24" fillOpacity="0.88" />
      <circle cx="95" cy="198" r="21" fill="#DA4E24" fillOpacity="0.07" stroke="#DA4E24" strokeOpacity="0.15" strokeWidth="1" />
      <circle cx="95" cy="198" r="30" fill="none" stroke="#DA4E24" strokeOpacity="0.05" strokeWidth="1" />
    </svg>
  );
}

/** Card 2: Parallel streams — horizontal lines with racing dots */
function ParallelStreamsBg() {
  const streams = [
    { y: 108, dotX: 145, lineOp: 0.28, dotOp: 0.9 },
    { y: 126, dotX: 88,  lineOp: 0.20, dotOp: 0.7 },
    { y: 144, dotX: 166, lineOp: 0.32, dotOp: 1.0 },
    { y: 162, dotX: 54,  lineOp: 0.17, dotOp: 0.6 },
    { y: 180, dotX: 118, lineOp: 0.13, dotOp: 0.5 },
  ];
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <defs>
        <linearGradient id="ps1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#150900" />
          <stop offset="55%" stopColor="#0D0D0D" />
        </linearGradient>
      </defs>
      <rect width="190" height="240" fill="url(#ps1)" />
      {/* Bracket */}
      <line x1="4" y1="105" x2="4" y2="183" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />
      <line x1="4" y1="105" x2="9" y2="105" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />
      <line x1="4" y1="183" x2="9" y2="183" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />
      {streams.map((s, i) => (
        <g key={i}>
          <line x1="10" y1={s.y} x2="180" y2={s.y} stroke="#DA4E24" strokeOpacity={s.lineOp} strokeWidth="0.75" />
          <circle cx={s.dotX} cy={s.y} r="3.5" fill="#DA4E24" fillOpacity={s.dotOp} />
          <circle cx={s.dotX} cy={s.y} r="7" fill="#DA4E24" fillOpacity={s.dotOp * 0.1} />
        </g>
      ))}
    </svg>
  );
}

/** Card 3: Integration hub — 18 spokes radiating from a central core */
function IntegrationHubBg() {
  const cx = 95, cy = 200, r1 = 26, r2 = 56;
  const count = 18;
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <defs>
        <radialGradient id="ih1" cx="50%" cy="88%" r="60%">
          <stop offset="0%" stopColor="#1a0d00" />
          <stop offset="100%" stopColor="#0D0D0D" />
        </radialGradient>
      </defs>
      <rect width="190" height="240" fill="url(#ih1)" />
      {Array.from({ length: count }, (_, i) => {
        const deg = (i * 360) / count;
        const rad = (deg * Math.PI) / 180;
        const x1 = cx + r1 * Math.cos(rad);
        const y1 = cy + r1 * Math.sin(rad);
        const x2 = cx + r2 * Math.cos(rad);
        const y2 = cy + r2 * Math.sin(rad);
        const op = 0.1 + (i % 3) * 0.06;
        return (
          <g key={i}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#DA4E24" strokeOpacity={op} strokeWidth="0.75" />
            <rect x={x2 - 3} y={y2 - 3} width="6" height="6" rx="1.5" fill="#DA4E24" fillOpacity={op * 1.8} />
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r={r1} fill="none" stroke="#DA4E24" strokeOpacity="0.12" strokeWidth="0.75" />
      <circle cx={cx} cy={cy} r="13" fill="#DA4E24" fillOpacity="0.88" />
      <circle cx={cx} cy={cy} r="20" fill="#DA4E24" fillOpacity="0.07" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />
    </svg>
  );
}

/** Card 4: Activity log — horizontal bars with orange highlights, no text */
function ActivityLogBg() {
  const rows = [
    { y: 90,  w: 110, active: true  },
    { y: 106, w: 78,  active: false },
    { y: 122, w: 140, active: true  },
    { y: 138, w: 62,  active: false },
    { y: 154, w: 98,  active: false },
    { y: 170, w: 122, active: true  },
    { y: 186, w: 52,  active: false },
    { y: 202, w: 90,  active: false },
  ];
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="190" height="240" fill="#0D0D0D" />
      {/* Timeline spine */}
      <line x1="16" y1="86" x2="16" y2="208" stroke="#DA4E24" strokeOpacity="0.1" strokeWidth="0.75" />
      {rows.map((r, i) => (
        <g key={i}>
          <circle cx="16" cy={r.y} r="2.5" fill={r.active ? "#DA4E24" : "#ffffff"} fillOpacity={r.active ? 0.9 : 0.12} />
          <rect x="26" y={r.y - 4.5} width={r.w} height="8" rx="2.5" fill={r.active ? "#DA4E24" : "#ffffff"} fillOpacity={r.active ? 0.16 : 0.04} />
        </g>
      ))}
    </svg>
  );
}

/** Card 5: Revenue arc — lifecycle stages on a curved path */
function RevenueCycleBg() {
  const stages = [0, 1, 2, 3, 4];
  const cx = 95, cy = 228, rx = 70, ry = 58;
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <defs>
        <radialGradient id="rc1" cx="50%" cy="95%" r="70%">
          <stop offset="0%" stopColor="#180b00" />
          <stop offset="100%" stopColor="#0D0D0D" />
        </radialGradient>
      </defs>
      <rect width="190" height="240" fill="url(#rc1)" />
      {/* Arc */}
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#DA4E24" strokeOpacity="0.1" strokeWidth="0.75" strokeDasharray="4 4" />
      {stages.map((i) => {
        const angle = Math.PI + (i / (stages.length - 1)) * Math.PI;
        const nx = cx + rx * Math.cos(angle);
        const ny = cy + ry * Math.sin(angle);
        const isActive = i === 2;
        return (
          <g key={i}>
            {isActive && <circle cx={nx} cy={ny} r="11" fill="#DA4E24" fillOpacity="0.09" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />}
            <circle cx={nx} cy={ny} r={isActive ? 6 : 3.5} fill="#DA4E24" fillOpacity={isActive ? 0.9 : 0.35} />
          </g>
        );
      })}
    </svg>
  );
}

/** Card 6: Company mesh — dense node network */
function CompanyMeshBg() {
  const nodes = [
    { x: 95,  y: 205, primary: true  },
    { x: 34,  y: 165, primary: false },
    { x: 156, y: 158, primary: false },
    { x: 60,  y: 118, primary: false },
    { x: 132, y: 112, primary: false },
    { x: 95,  y: 130, primary: false },
    { x: 24,  y: 96,  primary: false },
    { x: 163, y: 92,  primary: false },
    { x: 78,  y: 78,  primary: false },
    { x: 116, y: 74,  primary: false },
    { x: 46,  y: 58,  primary: false },
    { x: 148, y: 56,  primary: false },
    { x: 95,  y: 52,  primary: false },
  ];
  const edges = [[0,1],[0,2],[0,5],[1,3],[2,4],[3,5],[4,5],[3,6],[4,7],[5,8],[5,9],[6,8],[7,9],[8,10],[9,11],[8,12],[9,12]];
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <defs>
        <radialGradient id="cm1" cx="50%" cy="88%" r="70%">
          <stop offset="0%" stopColor="#1c0a00" />
          <stop offset="100%" stopColor="#0D0D0D" />
        </radialGradient>
      </defs>
      <rect width="190" height="240" fill="url(#cm1)" />
      {edges.map(([a, b], i) => (
        <line key={i} x1={nodes[a].x} y1={nodes[a].y} x2={nodes[b].x} y2={nodes[b].y}
          stroke="#DA4E24" strokeOpacity={0.09 + (i % 4) * 0.04} strokeWidth="0.75" />
      ))}
      {nodes.map((n, i) => (
        <g key={i}>
          <circle cx={n.x} cy={n.y} r={n.primary ? 11 : 3.5 + (i % 3) * 0.5}
            fill="#DA4E24" fillOpacity={n.primary ? 0.88 : 0.35 + (i % 3) * 0.1} />
          {n.primary && (
            <circle cx={n.x} cy={n.y} r="20" fill="#DA4E24" fillOpacity="0.07"
              stroke="#DA4E24" strokeOpacity="0.14" strokeWidth="1" />
          )}
        </g>
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Expanded card body text
// ---------------------------------------------------------------------------

function SlideContent({ body }: { body: string }) {
  return <p className="text-[13px] leading-relaxed text-white/65">{body}</p>;
}

// ---------------------------------------------------------------------------
// Slides
// ---------------------------------------------------------------------------

const slides: CardData[] = [
  {
    background: <AgentNetworkBg />,
    category: "Autonomous agents",
    title: "Hire AI employees, set goals, automate jobs, and your business runs itself.",
    content: <SlideContent body="Deploy specialized agents across research, outreach, content, and operations. Each one executes without supervision, learns from every interaction, and delivers finished results you can act on immediately." />,
  },
  {
    background: <ParallelStreamsBg />,
    category: "Parallel execution",
    title: "Multi-agent parallel execution means 20 tasks complete in the time it takes to do one.",
    content: <SlideContent body="Not a queue. A simultaneous full deployment. The moment you give a command, agents fan out across your entire operation at once. No handoffs. No waiting. The pace your business was always capable of." />,
  },
  {
    background: <IntegrationHubBg />,
    category: "250+ integrations",
    title: "250 integrations connect every tool in your stack to one intelligent operating layer.",
    content: <SlideContent body="Your CRM, email, content platforms, and automation tools all feed into Ultron and receive results back instantly. Updated leads, drafted emails, published posts, triggered workflows. Connect once and execute everywhere." />,
  },
  {
    background: <ActivityLogBg />,
    category: "Full transparency",
    title: "Every conversation is traced and every decision is explained in plain language.",
    content: <SlideContent body="Not a black box. A live command center. Watch agents work as they work. Understand exactly why each action was taken, why a lead got scored high-priority, why messaging shifted. Full visibility. Full control." />,
  },
  {
    background: <RevenueCycleBg />,
    category: "Full lifecycle",
    title: "From first touch to closed deal, every stage of the revenue cycle runs on its own.",
    content: <SlideContent body="Prospects researched and scored. Outreach personalized and sent. Pipeline updated without input. Follow-ups triggered automatically. Your team focuses on strategy and closing. Ultron owns everything in between." />,
  },
  {
    background: <CompanyMeshBg />,
    category: "Zero to autonomous",
    title: "Everything you need to run an autonomous company is in one command.",
    content: <SlideContent body="Same team. Ten times the execution capacity. Scale from zero to 100 accounts without a single new hire. Your competitive advantage is no longer talent alone. It is velocity at machine speed." />,
  },
];

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

interface UltronOnboardingProps {
  firstName?: string | null;
}

export default function UltronOnboarding({ firstName }: UltronOnboardingProps) {
  const cards = slides.map((card, index) => (
    <Card key={index} card={card} index={index} layout />
  ));

  return (
    <div className="w-full">
      {/* Header — logo inline with greeting, left-aligned */}
      <div className="mb-3 flex items-center gap-3 px-1">
        <Image
          src="/logo.png"
          alt="Ultron"
          width={28}
          height={28}
          className="animate-logo-spin flex-shrink-0 rounded-lg"
        />
        <div>
          <h1 className="text-xl font-semibold font-heading tracking-tight text-white leading-tight">
            {firstName ? `${firstName}, what are you working on?` : "Meet Ultron."}
          </h1>
          {!firstName && (
            <p className="mt-0.5 text-[12px] text-white/40">
              Go from zero to autonomous company in one command.
            </p>
          )}
        </div>
      </div>

      {/* Carousel bleeds edge-to-edge of the chat column */}
      <div className="-mx-6">
        <Carousel items={cards} />
      </div>
    </div>
  );
}
