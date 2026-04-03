"use client";

import React from "react";
import { Carousel, Card, CardData } from "@/components/ui/apple-cards-carousel";

// ---------------------------------------------------------------------------
// Shared glow definition
// ---------------------------------------------------------------------------

function Glow({ id }: { id: string }) {
  return (
    <defs>
      <radialGradient id={id} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#DA4E24" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#DA4E24" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

// ---------------------------------------------------------------------------
// Card 1: Agent status panel — orchestrator + worker rows
// ---------------------------------------------------------------------------
function AgentNetworkBg() {
  const agents = [
    { label: 60, status: 1.0, bar: 78, active: true },
    { label: 44, status: 0.7, bar: 52, active: true },
    { label: 52, status: 0.5, bar: 36, active: false },
    { label: 38, status: 0.4, bar: 61, active: false },
  ];
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <Glow id="an-glow" />
      <ellipse cx="95" cy="228" rx="88" ry="48" fill="url(#an-glow)" />

      {/* Orchestrator card */}
      <rect x="14" y="202" width="162" height="26" rx="6"
        fill="#DA4E24" fillOpacity="0.12" stroke="#DA4E24" strokeOpacity="0.35" strokeWidth="0.75" />
      <circle cx="27" cy="215" r="5" fill="#DA4E24" fillOpacity="0.95" />
      <rect x="37" y="212" width="56" height="5" rx="2" fill="#ffffff" fillOpacity="0.2" />
      <rect x="98" y="212" width="32" height="5" rx="2" fill="#DA4E24" fillOpacity="0.3" />
      <circle cx="148" cy="215" r="3.5" fill="#DA4E24" fillOpacity="0.7" />
      <circle cx="158" cy="215" r="3.5" fill="#DA4E24" fillOpacity="0.4" />

      {/* Connector lines */}
      <line x1="40" y1="202" x2="40" y2="196" stroke="#DA4E24" strokeOpacity="0.12" strokeWidth="0.5" />
      <line x1="95" y1="202" x2="95" y2="196" stroke="#DA4E24" strokeOpacity="0.12" strokeWidth="0.5" />
      <line x1="150" y1="202" x2="150" y2="196" stroke="#DA4E24" strokeOpacity="0.12" strokeWidth="0.5" />

      {/* Agent worker rows */}
      {agents.map((a, i) => {
        const y = 156 + i * 22;
        return (
          <g key={i}>
            <rect x="14" y={y} width="162" height="17" rx="4"
              fill="#ffffff" fillOpacity="0.025" stroke="#ffffff" strokeOpacity={a.active ? 0.08 : 0.04} strokeWidth="0.5" />
            {/* Status dot */}
            <circle cx="25" cy={y + 8.5} r="3" fill="#DA4E24" fillOpacity={a.status} />
            {/* Label bar */}
            <rect x="33" y={y + 5.5} width={a.label} height="5" rx="2" fill="#ffffff" fillOpacity="0.1" />
            {/* Progress bar bg */}
            <rect x="120" y={y + 5.5} width="42" height="5" rx="2" fill="#ffffff" fillOpacity="0.04" />
            {/* Progress fill */}
            <rect x="120" y={y + 5.5} width={a.bar * 0.42} height="5" rx="2"
              fill="#DA4E24" fillOpacity={a.active ? 0.5 : 0.22} />
          </g>
        );
      })}

      {/* Top decorative grid lines */}
      <line x1="14" y1="148" x2="176" y2="148" stroke="#DA4E24" strokeOpacity="0.06" strokeWidth="0.5" />
      <line x1="14" y1="130" x2="176" y2="130" stroke="#DA4E24" strokeOpacity="0.04" strokeWidth="0.5" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Card 2: Parallel task execution bars
// ---------------------------------------------------------------------------
function ParallelStreamsBg() {
  const tasks = [
    { fill: 92, label: 70, opacity: 1.0, accent: true },
    { fill: 67, label: 54, opacity: 0.85, accent: false },
    { fill: 100, label: 80, opacity: 1.0, accent: true },
    { fill: 41, label: 48, opacity: 0.7, accent: false },
    { fill: 78, label: 62, opacity: 0.9, accent: false },
    { fill: 55, label: 40, opacity: 0.6, accent: false },
  ];
  const trackW = 108;
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <Glow id="ps-glow" />
      <ellipse cx="95" cy="228" rx="88" ry="48" fill="url(#ps-glow)" />

      {/* Header row */}
      <rect x="14" y="118" width="36" height="7" rx="2" fill="#ffffff" fillOpacity="0.07" />
      <rect x="76" y="118" width="100" height="7" rx="2" fill="#DA4E24" fillOpacity="0.08" />
      <line x1="14" y1="131" x2="176" y2="131" stroke="#ffffff" strokeOpacity="0.05" strokeWidth="0.5" />

      {/* Task rows */}
      {tasks.map((t, i) => {
        const y = 136 + i * 18;
        const fillPx = (t.fill / 100) * trackW;
        return (
          <g key={i}>
            {/* Label pill */}
            <rect x="14" y={y + 2} width={t.label * 0.6 + 16} height="12" rx="3"
              fill="#ffffff" fillOpacity="0.04" stroke="#ffffff" strokeOpacity="0.06" strokeWidth="0.5" />
            <circle cx="22" cy={y + 8} r="2.5" fill="#DA4E24" fillOpacity={t.opacity * 0.8} />
            <rect x="28" y={y + 5.5} width={t.label * 0.4} height="4" rx="1.5"
              fill="#ffffff" fillOpacity="0.1" />

            {/* Progress track */}
            <rect x="68" y={y + 3.5} width={trackW} height="7" rx="3.5"
              fill="#ffffff" fillOpacity="0.03" stroke="#ffffff" strokeOpacity="0.05" strokeWidth="0.5" />
            {/* Fill */}
            <rect x="68" y={y + 3.5} width={fillPx} height="7" rx="3.5"
              fill="#DA4E24" fillOpacity={t.accent ? 0.55 : 0.28} />

            {/* Completion dot */}
            {t.fill === 100 && (
              <circle cx="176" cy={y + 7} r="4" fill="#DA4E24" fillOpacity="0.9" />
            )}
          </g>
        );
      })}

      {/* Bottom summary row */}
      <line x1="14" y1="248" x2="176" y2="248" stroke="#ffffff" strokeOpacity="0.04" strokeWidth="0.5" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Card 3: Integration grid connected to hub
// ---------------------------------------------------------------------------
function IntegrationHubBg() {
  // 4 columns × 3 rows of integration icon slots
  const cols = 4, rows = 3;
  const startX = 18, startY = 126, gapX = 43, gapY = 36;
  const hubX = 95, hubY = 218;

  const slots = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = startX + c * gapX;
      const y = startY + r * gapY;
      const idx = r * cols + c;
      const connected = [0, 2, 4, 7, 9, 11].includes(idx);
      slots.push({ x, y, connected, idx });
    }
  }

  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <Glow id="ih-glow" />
      <ellipse cx="95" cy="228" rx="88" ry="48" fill="url(#ih-glow)" />

      {/* Connection lines from connected icons to hub */}
      {slots.filter(s => s.connected).map((s, i) => (
        <line key={i}
          x1={s.x + 9} y1={s.y + 9}
          x2={hubX} y2={hubY}
          stroke="#DA4E24" strokeOpacity="0.1" strokeWidth="0.5" />
      ))}

      {/* Integration icon slots */}
      {slots.map((s) => (
        <g key={s.idx}>
          <rect x={s.x} y={s.y} width="18" height="18" rx="4"
            fill={s.connected ? "#DA4E24" : "#ffffff"}
            fillOpacity={s.connected ? 0.12 : 0.03}
            stroke={s.connected ? "#DA4E24" : "#ffffff"}
            strokeOpacity={s.connected ? 0.3 : 0.06}
            strokeWidth="0.5" />
          {/* Inner icon dot */}
          <rect x={s.x + 4} y={s.y + 4} width="10" height="10" rx="2"
            fill={s.connected ? "#DA4E24" : "#ffffff"}
            fillOpacity={s.connected ? 0.3 : 0.04} />
        </g>
      ))}

      {/* Hub */}
      <circle cx={hubX} cy={hubY} r="16" fill="#DA4E24" fillOpacity="0.9" />
      <circle cx={hubX} cy={hubY} r="24" fill="#DA4E24" fillOpacity="0.08" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="0.75" />
      {/* Hub inner lines */}
      <line x1={hubX - 6} y1={hubY} x2={hubX + 6} y2={hubY} stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.5" strokeLinecap="round" />
      <line x1={hubX} y1={hubY - 6} x2={hubX} y2={hubY + 6} stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.5" strokeLinecap="round" />

      {/* Count badge */}
      <rect x="138" y="118" width="38" height="14" rx="4"
        fill="#DA4E24" fillOpacity="0.15" stroke="#DA4E24" strokeOpacity="0.25" strokeWidth="0.5" />
      <rect x="142" y="122" width="22" height="5" rx="1.5" fill="#DA4E24" fillOpacity="0.5" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Card 4: Conversation trace — chat thread with agent reasoning
// ---------------------------------------------------------------------------
function ActivityLogBg() {
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <Glow id="al-glow" />
      <ellipse cx="95" cy="228" rx="88" ry="48" fill="url(#al-glow)" />

      {/* User message — right aligned bubble */}
      <rect x="80" y="120" width="96" height="22" rx="6"
        fill="#DA4E24" fillOpacity="0.18" stroke="#DA4E24" strokeOpacity="0.28" strokeWidth="0.5" />
      <rect x="88" y="127" width="52" height="4" rx="2" fill="#ffffff" fillOpacity="0.25" />
      <rect x="88" y="133" width="36" height="4" rx="2" fill="#ffffff" fillOpacity="0.15" />

      {/* Agent thinking trace */}
      <g opacity="0.7">
        <line x1="20" y1="152" x2="20" y2="200" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="0.75" strokeDasharray="2 3" />
        <circle cx="20" cy="152" r="3" fill="#DA4E24" fillOpacity="0.5" />
        <rect x="28" y="149" width="44" height="6" rx="2" fill="#DA4E24" fillOpacity="0.1" stroke="#DA4E24" strokeOpacity="0.15" strokeWidth="0.5" />
        <circle cx="20" cy="164" r="2" fill="#DA4E24" fillOpacity="0.3" />
        <rect x="28" y="161" width="68" height="5" rx="2" fill="#ffffff" fillOpacity="0.05" />
        <circle cx="20" cy="174" r="2" fill="#DA4E24" fillOpacity="0.3" />
        <rect x="28" y="171" width="52" height="5" rx="2" fill="#ffffff" fillOpacity="0.05" />
        <circle cx="20" cy="184" r="2" fill="#DA4E24" fillOpacity="0.3" />
        <rect x="28" y="181" width="80" height="5" rx="2" fill="#ffffff" fillOpacity="0.05" />
      </g>

      {/* Agent response — left aligned bubble */}
      <rect x="14" y="198" width="120" height="28" rx="6"
        fill="#ffffff" fillOpacity="0.04" stroke="#ffffff" strokeOpacity="0.08" strokeWidth="0.5" />
      <circle cx="24" cy="208" r="4" fill="#DA4E24" fillOpacity="0.85" />
      <rect x="33" y="204" width="68" height="4" rx="2" fill="#ffffff" fillOpacity="0.18" />
      <rect x="33" y="210" width="48" height="4" rx="2" fill="#ffffff" fillOpacity="0.1" />
      <rect x="33" y="216" width="58" height="4" rx="2" fill="#ffffff" fillOpacity="0.07" />

      {/* Source citation chip */}
      <rect x="140" y="204" width="36" height="14" rx="3"
        fill="#DA4E24" fillOpacity="0.12" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="0.5" />
      <rect x="144" y="208" width="20" height="4" rx="1.5" fill="#DA4E24" fillOpacity="0.4" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Card 5: Revenue pipeline — kanban columns
// ---------------------------------------------------------------------------
function RevenueCycleBg() {
  const stages = [
    { x: 14,  cards: [30, 22], accent: false },
    { x: 57,  cards: [26, 28, 18], accent: false },
    { x: 100, cards: [32, 24], accent: true },
    { x: 143, cards: [20], accent: false },
  ];
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <Glow id="rc-glow" />
      <ellipse cx="95" cy="228" rx="88" ry="48" fill="url(#rc-glow)" />

      {/* Stage column headers */}
      {stages.map((s, si) => (
        <g key={si}>
          {/* Column header */}
          <rect x={s.x} y="118" width="36" height="10" rx="3"
            fill={s.accent ? "#DA4E24" : "#ffffff"}
            fillOpacity={s.accent ? 0.18 : 0.05}
            stroke={s.accent ? "#DA4E24" : "#ffffff"}
            strokeOpacity={s.accent ? 0.3 : 0.06}
            strokeWidth="0.5" />
          <rect x={s.x + 4} y="121.5" width={s.accent ? 20 : 16} height="3" rx="1.5"
            fill={s.accent ? "#DA4E24" : "#ffffff"}
            fillOpacity={s.accent ? 0.5 : 0.12} />

          {/* Deal cards in column */}
          {s.cards.map((w, ci) => {
            const cy = 134 + ci * 22;
            return (
              <g key={ci}>
                <rect x={s.x} y={cy} width="36" height="17" rx="3.5"
                  fill="#ffffff"
                  fillOpacity={s.accent && ci === 0 ? 0.06 : 0.025}
                  stroke={s.accent && ci === 0 ? "#DA4E24" : "#ffffff"}
                  strokeOpacity={s.accent && ci === 0 ? 0.22 : 0.05}
                  strokeWidth="0.5" />
                {/* Deal value bar */}
                <rect x={s.x + 4} y={cy + 4} width={w * 0.85} height="3.5" rx="1.5"
                  fill="#ffffff" fillOpacity="0.12" />
                {/* Status dot */}
                <circle cx={s.x + 4} cy={cy + 11} r="2"
                  fill={s.accent && ci === 0 ? "#DA4E24" : "#ffffff"}
                  fillOpacity={s.accent && ci === 0 ? 0.9 : 0.2} />
                <rect x={s.x + 10} y={cy + 8.5} width={w * 0.55} height="3.5" rx="1.5"
                  fill="#ffffff" fillOpacity="0.07" />
              </g>
            );
          })}
        </g>
      ))}

      {/* Bottom total row */}
      <rect x="14" y="208" width="162" height="18" rx="4"
        fill="#DA4E24" fillOpacity="0.07" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="0.5" />
      <rect x="22" y="213" width="40" height="5" rx="2" fill="#ffffff" fillOpacity="0.1" />
      <rect x="120" y="213" width="48" height="5" rx="2" fill="#DA4E24" fillOpacity="0.35" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Card 6: Command dashboard — metrics + activity
// ---------------------------------------------------------------------------
function CompanyMeshBg() {
  const bars = [0.3, 0.6, 0.45, 0.8, 0.55, 0.9, 0.7, 0.5, 0.85, 0.65];
  const barW = 8, barGap = 11, chartX = 14, chartY = 190, chartH = 30;
  return (
    <svg viewBox="0 0 190 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <Glow id="cm-glow" />
      <ellipse cx="95" cy="228" rx="88" ry="48" fill="url(#cm-glow)" />

      {/* 3 metric cards */}
      {[
        { x: 14,  w: 48, val: 52, valW: 22, label: 28, accent: true },
        { x: 72,  w: 48, val: 36, valW: 18, label: 32, accent: false },
        { x: 130, w: 46, val: 28, valW: 14, label: 24, accent: false },
      ].map((m, i) => (
        <g key={i}>
          <rect x={m.x} y="118" width={m.w} height="38" rx="5"
            fill={m.accent ? "#DA4E24" : "#ffffff"}
            fillOpacity={m.accent ? 0.1 : 0.03}
            stroke={m.accent ? "#DA4E24" : "#ffffff"}
            strokeOpacity={m.accent ? 0.28 : 0.06}
            strokeWidth="0.5" />
          {/* Metric value */}
          <rect x={m.x + 6} y="124" width={m.val * 0.65} height="8" rx="2"
            fill={m.accent ? "#DA4E24" : "#ffffff"}
            fillOpacity={m.accent ? 0.5 : 0.15} />
          {/* Label */}
          <rect x={m.x + 6} y="136" width={m.label * 0.8} height="4" rx="1.5"
            fill="#ffffff" fillOpacity="0.08" />
          {/* Trend dot */}
          <circle cx={m.x + m.w - 10} cy="124" r="3"
            fill="#DA4E24" fillOpacity={m.accent ? 0.9 : 0.3} />
        </g>
      ))}

      {/* Divider */}
      <line x1="14" y1="164" x2="176" y2="164" stroke="#ffffff" strokeOpacity="0.05" strokeWidth="0.5" />

      {/* Activity row */}
      {[0, 1, 2].map(i => (
        <g key={i}>
          <circle cx="22" cy={172 + i * 12} r="3" fill="#DA4E24" fillOpacity={[0.9, 0.5, 0.3][i]} />
          <rect x="30" cy={172 + i * 12 - 2} y={172 + i * 12 - 2} width={[80, 60, 96][i]} height="4" rx="1.5"
            fill="#ffffff" fillOpacity="0.08" />
          <rect x={120} y={172 + i * 12 - 2} width="28" height="4" rx="1.5"
            fill="#DA4E24" fillOpacity={[0.25, 0.15, 0.1][i]} />
        </g>
      ))}

      {/* Bar chart */}
      {bars.map((h, i) => {
        const bh = h * chartH;
        return (
          <g key={i}>
            <rect
              x={chartX + i * barGap}
              y={chartY + chartH - bh}
              width={barW}
              height={bh}
              rx="2"
              fill="#DA4E24"
              fillOpacity={i === 6 ? 0.7 : 0.22 + h * 0.15}
            />
          </g>
        );
      })}
      {/* Chart baseline */}
      <line x1={chartX} y1={chartY + chartH} x2={chartX + bars.length * barGap} y2={chartY + chartH}
        stroke="#ffffff" strokeOpacity="0.06" strokeWidth="0.5" />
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
      {/* Heading */}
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
