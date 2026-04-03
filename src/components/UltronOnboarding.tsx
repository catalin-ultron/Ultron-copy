"use client";

import React from "react";
import { Carousel, Card, CardData } from "@/components/ui/apple-cards-carousel";

// ---------------------------------------------------------------------------
// SVG backgrounds — transparent base, brand orange geometric elements + glow
// ---------------------------------------------------------------------------

/** Shared glow ellipse at bottom of every card */
function Glow({ id, cx = 95, cy = 230 }: { id: string; cx?: number; cy?: number }) {
  return (
    <defs>
      <radialGradient id={id} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#DA4E24" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#DA4E24" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

/** Card 1: Agent swarm — orchestrator + spoke agents */
function AgentNetworkBg() {
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <Glow id="an-glow" />
      {/* Bottom glow */}
      <ellipse cx="95" cy="220" rx="80" ry="50" fill="url(#an-glow)" />
      {/* Spokes */}
      <line x1="95" y1="200" x2="32" y2="148" stroke="#DA4E24" strokeOpacity="0.3" strokeWidth="1" />
      <line x1="95" y1="200" x2="158" y2="142" stroke="#DA4E24" strokeOpacity="0.24" strokeWidth="1" />
      <line x1="95" y1="200" x2="55" y2="100" stroke="#DA4E24" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="4 5" />
      <line x1="95" y1="200" x2="142" y2="90" stroke="#DA4E24" strokeOpacity="0.14" strokeWidth="1" strokeDasharray="4 5" />
      <line x1="95" y1="200" x2="92" y2="76" stroke="#DA4E24" strokeOpacity="0.22" strokeWidth="1" />
      {/* Cross-links */}
      <line x1="32" y1="148" x2="55" y2="100" stroke="#DA4E24" strokeOpacity="0.08" strokeWidth="0.5" />
      <line x1="158" y1="142" x2="142" y2="90" stroke="#DA4E24" strokeOpacity="0.08" strokeWidth="0.5" />
      {/* Agent nodes */}
      <circle cx="32" cy="148" r="5" fill="#DA4E24" fillOpacity="0.85" />
      <circle cx="32" cy="148" r="11" fill="#DA4E24" fillOpacity="0.08" />
      <circle cx="158" cy="142" r="5" fill="#DA4E24" fillOpacity="0.65" />
      <circle cx="55" cy="100" r="4" fill="#DA4E24" fillOpacity="0.5" />
      <circle cx="142" cy="90" r="4" fill="#DA4E24" fillOpacity="0.45" />
      <circle cx="92" cy="76" r="5" fill="#DA4E24" fillOpacity="0.6" />
      {/* Orchestrator */}
      <circle cx="95" cy="200" r="13" fill="#DA4E24" fillOpacity="0.9" />
      <circle cx="95" cy="200" r="22" fill="#DA4E24" fillOpacity="0.08" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />
      <circle cx="95" cy="200" r="32" fill="none" stroke="#DA4E24" strokeOpacity="0.06" strokeWidth="1" />
    </svg>
  );
}

/** Card 2: Parallel streams */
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
      <Glow id="ps-glow" cx={95} cy={210} />
      <ellipse cx="95" cy="210" rx="90" ry="55" fill="url(#ps-glow)" />
      {/* Bracket */}
      <line x1="4" y1="105" x2="4" y2="183" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="1" />
      <line x1="4" y1="105" x2="9" y2="105" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="1" />
      <line x1="4" y1="183" x2="9" y2="183" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="1" />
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

/** Card 3: Integration hub */
function IntegrationHubBg() {
  const cx = 95, cy = 200, r1 = 26, r2 = 56, count = 18;
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <Glow id="ih-glow" />
      <ellipse cx="95" cy="220" rx="85" ry="55" fill="url(#ih-glow)" />
      {Array.from({ length: count }, (_, i) => {
        const deg = (i * 360) / count;
        const rad = (deg * Math.PI) / 180;
        const x1 = cx + r1 * Math.cos(rad);
        const y1 = cy + r1 * Math.sin(rad);
        const x2 = cx + r2 * Math.cos(rad);
        const y2 = cy + r2 * Math.sin(rad);
        const op = 0.12 + (i % 3) * 0.06;
        return (
          <g key={i}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#DA4E24" strokeOpacity={op} strokeWidth="0.75" />
            <rect x={x2 - 3} y={y2 - 3} width="6" height="6" rx="1.5" fill="#DA4E24" fillOpacity={op * 1.8} />
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r={r1} fill="none" stroke="#DA4E24" strokeOpacity="0.12" strokeWidth="0.75" />
      <circle cx={cx} cy={cy} r="13" fill="#DA4E24" fillOpacity="0.88" />
      <circle cx={cx} cy={cy} r="20" fill="#DA4E24" fillOpacity="0.08" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />
    </svg>
  );
}

/** Card 4: Activity log */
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
      <Glow id="al-glow" cx={95} cy={215} />
      <ellipse cx="95" cy="215" rx="90" ry="50" fill="url(#al-glow)" />
      <line x1="16" y1="86" x2="16" y2="210" stroke="#DA4E24" strokeOpacity="0.12" strokeWidth="0.75" />
      {rows.map((r, i) => (
        <g key={i}>
          <circle cx="16" cy={r.y} r="2.5" fill={r.active ? "#DA4E24" : "#ffffff"} fillOpacity={r.active ? 0.9 : 0.15} />
          <rect x="26" y={r.y - 4.5} width={r.w} height="8" rx="2.5"
            fill={r.active ? "#DA4E24" : "#ffffff"} fillOpacity={r.active ? 0.18 : 0.05} />
        </g>
      ))}
    </svg>
  );
}

/** Card 5: Revenue lifecycle arc */
function RevenueCycleBg() {
  const cx = 95, cy = 228, rx = 70, ry = 58;
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <Glow id="rc-glow" cx={95} cy={225} />
      <ellipse cx="95" cy="225" rx="88" ry="52" fill="url(#rc-glow)" />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#DA4E24" strokeOpacity="0.12" strokeWidth="0.75" strokeDasharray="4 4" />
      {[0, 1, 2, 3, 4].map((i) => {
        const angle = Math.PI + (i / 4) * Math.PI;
        const nx = cx + rx * Math.cos(angle);
        const ny = cy + ry * Math.sin(angle);
        const isActive = i === 2;
        return (
          <g key={i}>
            {isActive && <circle cx={nx} cy={ny} r="12" fill="#DA4E24" fillOpacity="0.1" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="1" />}
            <circle cx={nx} cy={ny} r={isActive ? 6 : 3.5} fill="#DA4E24" fillOpacity={isActive ? 0.9 : 0.4} />
          </g>
        );
      })}
    </svg>
  );
}

/** Card 6: Company mesh */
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
      <Glow id="cm-glow" />
      <ellipse cx="95" cy="220" rx="85" ry="52" fill="url(#cm-glow)" />
      {edges.map(([a, b], i) => (
        <line key={i} x1={nodes[a].x} y1={nodes[a].y} x2={nodes[b].x} y2={nodes[b].y}
          stroke="#DA4E24" strokeOpacity={0.1 + (i % 4) * 0.04} strokeWidth="0.75" />
      ))}
      {nodes.map((n, i) => (
        <g key={i}>
          <circle cx={n.x} cy={n.y} r={n.primary ? 12 : 3.5 + (i % 3) * 0.5}
            fill="#DA4E24" fillOpacity={n.primary ? 0.9 : 0.38 + (i % 3) * 0.1} />
          {n.primary && (
            <circle cx={n.x} cy={n.y} r="21" fill="#DA4E24" fillOpacity="0.08"
              stroke="#DA4E24" strokeOpacity="0.14" strokeWidth="1" />
          )}
        </g>
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Expanded body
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
    content: <SlideContent body="Not a black box. A live command center. Watch agents work as they work. Understand exactly why each action was taken, why a lead scored high-priority, why messaging shifted. Full visibility. Full control." />,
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
      {/* Heading — left-aligned, no logo */}
      <div className="mb-3 px-1">
        <h1 className="text-xl font-semibold font-heading tracking-tight text-white leading-tight">
          {firstName ? `${firstName}, what are you working on?` : "Meet Ultron."}
        </h1>
        {!firstName && (
          <p className="mt-1 text-[12px] text-white/40">
            Go from zero to autonomous company in one command.
          </p>
        )}
      </div>

      <div className="-mx-6">
        <Carousel items={cards} />
      </div>
    </div>
  );
}
