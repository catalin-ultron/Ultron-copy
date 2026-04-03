"use client";

import React from "react";
import { Carousel, Card, CardData } from "@/components/ui/apple-cards-carousel";

// ---------------------------------------------------------------------------
// SVG card backgrounds — abstract generative + Ultron UI fragments
// ---------------------------------------------------------------------------

/** Card 1 — Agent swarm network */
function AgentNetworkBg() {
  return (
    <svg viewBox="0 0 185 250" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <defs>
        <radialGradient id="anBg" cx="50%" cy="85%" r="65%">
          <stop offset="0%" stopColor="#1c0800" />
          <stop offset="100%" stopColor="#0A0A0A" />
        </radialGradient>
      </defs>
      <rect width="185" height="250" fill="url(#anBg)" />
      {/* Spoke lines from orchestrator */}
      <line x1="92" y1="200" x2="30" y2="148" stroke="#DA4E24" strokeOpacity="0.22" strokeWidth="1" />
      <line x1="92" y1="200" x2="155" y2="142" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />
      <line x1="92" y1="200" x2="52" y2="100" stroke="#DA4E24" strokeOpacity="0.14" strokeWidth="1" strokeDasharray="3 5" />
      <line x1="92" y1="200" x2="140" y2="88" stroke="#DA4E24" strokeOpacity="0.12" strokeWidth="1" strokeDasharray="3 5" />
      <line x1="92" y1="200" x2="88" y2="72" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />
      {/* Cross-links between agents */}
      <line x1="30" y1="148" x2="52" y2="100" stroke="#DA4E24" strokeOpacity="0.07" strokeWidth="0.5" />
      <line x1="155" y1="142" x2="140" y2="88" stroke="#DA4E24" strokeOpacity="0.07" strokeWidth="0.5" />
      {/* Agent node — research */}
      <circle cx="30" cy="148" r="5" fill="#DA4E24" fillOpacity="0.85" />
      <circle cx="30" cy="148" r="11" fill="#DA4E24" fillOpacity="0.07" />
      <text x="44" y="151" fill="#DA4E24" fillOpacity="0.4" fontSize="5.5" fontFamily="monospace">research</text>
      {/* Agent node — outreach */}
      <circle cx="155" cy="142" r="5" fill="#DA4E24" fillOpacity="0.65" />
      <circle cx="155" cy="142" r="11" fill="#DA4E24" fillOpacity="0.06" />
      {/* Agent node — content */}
      <circle cx="52" cy="100" r="4" fill="#DA4E24" fillOpacity="0.5" />
      <text x="60" y="103" fill="#DA4E24" fillOpacity="0.35" fontSize="5.5" fontFamily="monospace">content</text>
      {/* Agent node — pipeline */}
      <circle cx="140" cy="88" r="4" fill="#DA4E24" fillOpacity="0.45" />
      {/* Agent node — ops */}
      <circle cx="88" cy="72" r="5" fill="#DA4E24" fillOpacity="0.6" />
      <text x="97" y="75" fill="#DA4E24" fillOpacity="0.35" fontSize="5.5" fontFamily="monospace">ops</text>
      {/* Central orchestrator */}
      <circle cx="92" cy="200" r="11" fill="#DA4E24" fillOpacity="0.9" />
      <circle cx="92" cy="200" r="19" fill="#DA4E24" fillOpacity="0.07" stroke="#DA4E24" strokeOpacity="0.18" strokeWidth="1" />
      <circle cx="92" cy="200" r="27" fill="none" stroke="#DA4E24" strokeOpacity="0.06" strokeWidth="1" />
    </svg>
  );
}

/** Card 2 — Parallel execution streams */
function ParallelStreamsBg() {
  const streams = [
    { y: 108, label: "agent_01", dotX: 145, opacity: 0.9, lineOp: 0.3 },
    { y: 126, label: "agent_02", dotX: 90,  opacity: 0.7, lineOp: 0.22 },
    { y: 144, label: "agent_03", dotX: 165, opacity: 1.0, lineOp: 0.35 },
    { y: 162, label: "agent_04", dotX: 55,  opacity: 0.6, lineOp: 0.18 },
    { y: 180, label: "agent_05", dotX: 120, opacity: 0.5, lineOp: 0.14 },
  ];
  return (
    <svg viewBox="0 0 185 250" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="185" height="250" fill="#0A0A0A" />
      <defs>
        <linearGradient id="psBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#130800" />
          <stop offset="60%" stopColor="#0A0A0A" />
        </linearGradient>
      </defs>
      <rect width="185" height="250" fill="url(#psBg)" />
      {streams.map((s) => (
        <g key={s.y}>
          <text x="8" y={s.y - 3} fill="#DA4E24" fillOpacity={s.lineOp * 1.1} fontSize="5.5" fontFamily="monospace">{s.label}</text>
          <line x1="8" y1={s.y} x2="177" y2={s.y} stroke="#DA4E24" strokeOpacity={s.lineOp} strokeWidth="0.75" />
          <circle cx={s.dotX} cy={s.y} r="3" fill="#DA4E24" fillOpacity={s.opacity} />
          <circle cx={s.dotX} cy={s.y} r="6" fill="#DA4E24" fillOpacity={s.opacity * 0.12} />
        </g>
      ))}
      {/* Bracket showing simultaneous */}
      <line x1="3" y1="105" x2="3" y2="183" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="1" />
      <line x1="3" y1="105" x2="7" y2="105" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="1" />
      <line x1="3" y1="183" x2="7" y2="183" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="1" />
    </svg>
  );
}

/** Card 3 — Integration hub (250+ spokes) */
function IntegrationHubBg() {
  const spokeAngles = Array.from({ length: 18 }, (_, i) => (i * 360) / 18);
  const cx = 92, cy = 195, r1 = 28, r2 = 58;
  return (
    <svg viewBox="0 0 185 250" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <defs>
        <radialGradient id="ihBg" cx="50%" cy="85%" r="60%">
          <stop offset="0%" stopColor="#160a00" />
          <stop offset="100%" stopColor="#0A0A0A" />
        </radialGradient>
      </defs>
      <rect width="185" height="250" fill="url(#ihBg)" />
      {spokeAngles.map((deg, i) => {
        const rad = (deg * Math.PI) / 180;
        const x1 = cx + r1 * Math.cos(rad);
        const y1 = cy + r1 * Math.sin(rad);
        const x2 = cx + r2 * Math.cos(rad);
        const y2 = cy + r2 * Math.sin(rad);
        const opacity = 0.12 + (i % 3) * 0.06;
        return (
          <g key={deg}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#DA4E24" strokeOpacity={opacity} strokeWidth="0.75" />
            <rect x={x2 - 3} y={y2 - 3} width="6" height="6" rx="1.5" fill="#DA4E24" fillOpacity={opacity * 1.6} />
          </g>
        );
      })}
      {/* Inner ring */}
      <circle cx={cx} cy={cy} r={r1} fill="none" stroke="#DA4E24" strokeOpacity="0.14" strokeWidth="0.75" />
      {/* Core */}
      <circle cx={cx} cy={cy} r="12" fill="#DA4E24" fillOpacity="0.85" />
      <circle cx={cx} cy={cy} r="18" fill="#DA4E24" fillOpacity="0.08" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="1" />
      {/* "250+" text */}
      <text x={cx - 8} y={cy + 2} fill="white" fillOpacity="0.9" fontSize="6" fontFamily="monospace" fontWeight="bold">250+</text>
    </svg>
  );
}

/** Card 4 — Activity log / traced decisions (Ultron log UI) */
function ActivityLogBg() {
  const lines = [
    { y: 88,  w: 110, active: true,  label: "scored lead: Acme Corp  [high]" },
    { y: 104, w: 80,  active: false, label: "outreach drafted" },
    { y: 120, w: 140, active: true,  label: "pipeline updated  +3 stages" },
    { y: 136, w: 65,  active: false, label: "content published" },
    { y: 152, w: 95,  active: false, label: "follow-up scheduled" },
    { y: 168, w: 120, active: true,  label: "workflow trigger  fired" },
    { y: 184, w: 55,  active: false, label: "memory stored" },
    { y: 200, w: 100, active: false, label: "agent_02 complete" },
  ];
  return (
    <svg viewBox="0 0 185 250" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="185" height="250" fill="#0A0A0A" />
      {lines.map((l) => (
        <g key={l.y}>
          {/* timestamp dot */}
          <circle cx="14" cy={l.y} r="2" fill={l.active ? "#DA4E24" : "#ffffff"} fillOpacity={l.active ? 0.9 : 0.15} />
          {/* log bar */}
          <rect x="22" y={l.y - 4} width={l.w} height="7" rx="2" fill={l.active ? "#DA4E24" : "#ffffff"} fillOpacity={l.active ? 0.14 : 0.04} />
          {/* log text */}
          <text x="25" y={l.y + 1.5} fill={l.active ? "#DA4E24" : "#ffffff"} fillOpacity={l.active ? 0.5 : 0.2} fontSize="5" fontFamily="monospace">{l.label}</text>
        </g>
      ))}
      {/* Vertical timeline */}
      <line x1="14" y1="84" x2="14" y2="204" stroke="#DA4E24" strokeOpacity="0.1" strokeWidth="0.75" />
    </svg>
  );
}

/** Card 5 — Revenue lifecycle arc */
function RevenueCycleBg() {
  const stages = ["Research", "Score", "Outreach", "Pipeline", "Close"];
  const cx = 92, cy = 220, rx = 68, ry = 55;
  return (
    <svg viewBox="0 0 185 250" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <defs>
        <radialGradient id="rcBg" cx="50%" cy="90%" r="70%">
          <stop offset="0%" stopColor="#160a00" />
          <stop offset="100%" stopColor="#0A0A0A" />
        </radialGradient>
      </defs>
      <rect width="185" height="250" fill="url(#rcBg)" />
      {/* Arc path — upper half of ellipse */}
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#DA4E24" strokeOpacity="0.12" strokeWidth="1" strokeDasharray="4 3" />
      {stages.map((label, i) => {
        const angle = Math.PI + (i / (stages.length - 1)) * Math.PI;
        const nx = cx + rx * Math.cos(angle);
        const ny = cy + ry * Math.sin(angle);
        const isActive = i === 2;
        return (
          <g key={label}>
            <circle cx={nx} cy={ny} r={isActive ? 6 : 4} fill="#DA4E24" fillOpacity={isActive ? 0.9 : 0.35} />
            {isActive && <circle cx={nx} cy={ny} r="11" fill="#DA4E24" fillOpacity="0.1" stroke="#DA4E24" strokeOpacity="0.2" strokeWidth="1" />}
            <text
              x={nx + (nx < cx ? -8 : 4)}
              y={ny - 8}
              fill="#DA4E24"
              fillOpacity={isActive ? 0.7 : 0.3}
              fontSize="5.5"
              fontFamily="monospace"
              textAnchor={nx < cx ? "end" : "start"}
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Card 6 — Autonomous company mesh network */
function CompanyMeshBg() {
  const nodes = [
    { x: 92, y: 195, r: 10, primary: true },
    { x: 35, y: 160, r: 5, primary: false },
    { x: 150, y: 155, r: 5, primary: false },
    { x: 60, y: 115, r: 4, primary: false },
    { x: 130, y: 110, r: 4, primary: false },
    { x: 92, y: 128, r: 4, primary: false },
    { x: 25, y: 95,  r: 3, primary: false },
    { x: 162, y: 92, r: 3, primary: false },
    { x: 78, y: 78,  r: 3, primary: false },
    { x: 115, y: 74, r: 3, primary: false },
    { x: 48, y: 60,  r: 2.5, primary: false },
    { x: 145, y: 58, r: 2.5, primary: false },
    { x: 92, y: 52,  r: 3, primary: false },
  ];
  const edges = [
    [0,1],[0,2],[0,5],[1,3],[2,4],[3,5],[4,5],[3,6],[4,7],[5,8],[5,9],[6,8],[7,9],[8,10],[9,11],[8,12],[9,12],
  ];
  return (
    <svg viewBox="0 0 185 250" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <defs>
        <radialGradient id="cmBg" cx="50%" cy="80%" r="70%">
          <stop offset="0%" stopColor="#1a0800" />
          <stop offset="100%" stopColor="#0A0A0A" />
        </radialGradient>
      </defs>
      <rect width="185" height="250" fill="url(#cmBg)" />
      {edges.map(([a, b], i) => (
        <line
          key={i}
          x1={nodes[a].x} y1={nodes[a].y}
          x2={nodes[b].x} y2={nodes[b].y}
          stroke="#DA4E24"
          strokeOpacity={0.1 + (i % 3) * 0.04}
          strokeWidth="0.75"
        />
      ))}
      {nodes.map((n, i) => (
        <g key={i}>
          <circle cx={n.x} cy={n.y} r={n.r} fill="#DA4E24" fillOpacity={n.primary ? 0.9 : 0.4 + (i % 3) * 0.1} />
          {n.primary && <circle cx={n.x} cy={n.y} r="18" fill="#DA4E24" fillOpacity="0.07" stroke="#DA4E24" strokeOpacity="0.15" strokeWidth="1" />}
        </g>
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Expanded card content
// ---------------------------------------------------------------------------

function SlideContent({ body }: { body: string }) {
  return <p className="text-[13px] leading-relaxed text-white/70">{body}</p>;
}

// ---------------------------------------------------------------------------
// Slide data
// ---------------------------------------------------------------------------

const slides: CardData[] = [
  {
    background: <AgentNetworkBg />,
    title: "Hire AI employees, set goals, automate jobs, and your business runs itself.",
    category: "Autonomous agents",
    content: <SlideContent body="Deploy specialized agents across research, outreach, content, and operations. Each one executes without supervision, learns from every interaction, and delivers finished results you can act on immediately." />,
  },
  {
    background: <ParallelStreamsBg />,
    title: "Multi-agent parallel execution means 20 tasks complete in the time it takes to do one.",
    category: "Parallel execution",
    content: <SlideContent body="Not a queue. A simultaneous full deployment. The moment you give a command, agents fan out across your entire operation at once. No handoffs. No waiting. The pace your business was always capable of." />,
  },
  {
    background: <IntegrationHubBg />,
    title: "250 integrations connect every tool in your stack to one intelligent operating layer.",
    category: "250+ integrations",
    content: <SlideContent body="Your CRM, email, content platforms, and automation tools all feed into Ultron and receive results back instantly. Updated leads, drafted emails, published posts, triggered workflows. Connect once and execute everywhere." />,
  },
  {
    background: <ActivityLogBg />,
    title: "Every conversation is traced and every decision is explained in plain language.",
    category: "Full transparency",
    content: <SlideContent body="Not a black box. A live command center. Watch agents work as they work. Understand exactly why each action was taken, why a lead got scored high, why messaging shifted. Full visibility. Full control." />,
  },
  {
    background: <RevenueCycleBg />,
    title: "From first touch to closed deal, every stage of the revenue cycle runs on its own.",
    category: "Full lifecycle",
    content: <SlideContent body="Prospects researched and scored. Outreach personalized and sent. Pipeline updated without input. Follow-ups triggered automatically. Your team focuses on strategy and closing. Ultron owns everything in between." />,
  },
  {
    background: <CompanyMeshBg />,
    title: "Everything you need to run an autonomous company is in one command.",
    category: "Zero to autonomous",
    content: <SlideContent body="Same team. Ten times the execution capacity. Scale from zero to 100 accounts without a single new hire. Your competitive advantage is no longer talent alone. It is velocity at machine speed." />,
  },
];

// ---------------------------------------------------------------------------
// Main component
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
      <h1 className="mb-1 text-center text-2xl font-semibold font-heading tracking-tight text-white">
        {firstName ? `${firstName}, what are you working on?` : "Meet Ultron."}
      </h1>
      {!firstName && (
        <p className="mb-2 text-center text-[13px] text-white/40">
          Go from zero to autonomous company in one command.
        </p>
      )}
      <div className="-mx-6">
        <Carousel items={cards} />
      </div>
    </div>
  );
}
