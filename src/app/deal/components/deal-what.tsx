"use client";

import React, { useState, useEffect } from "react";

export default function DealWhat() {
  return (
    <div className="flex flex-col gap-12">
      {/* Header */}
      <div className="flex flex-col gap-6">
        <span className="font-season text-[12px] uppercase tracking-[0.15em] text-white/60">
          What we built
        </span>
        <h2 className="font-season text-[36px] font-[430] leading-[105%] tracking-[-0.02em] text-white sm:text-[44px] lg:text-[52px]">
          We built the machine that builds
          <br />
          the growth<span className="hidden sm:inline"> on autopilot</span>.
        </h2>
        <p className="max-w-[640px] font-season text-[16px] leading-[150%] tracking-[0.01em] text-white/60 lg:text-[18px]">
          Shipping a product takes a weekend now.
          <br />
          Getting it to scale still takes a team. Ultron is that team.
        </p>
      </div>

      {/* Bento grid — single col mobile (no globe), 3-col desktop */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 md:grid-rows-2">
        {/* Globe — tall, spans 2 rows on left, hidden on mobile */}
        <div className="hidden md:block md:row-span-2 md:col-span-1">
          <Cell className="h-full min-h-[440px]">
            <CellVisual>
              <Globe />
            </CellVisual>
            <CellCaption title="Replacing headcount with infinite workforce." />
          </Cell>
        </div>

        {/* Parallel agents */}
        <Cell className="min-h-[260px]">
          <CellVisual>
            <ParallelAgents />
          </CellVisual>
          <CellCaption title="Five agents split the work in parallel." />
        </Cell>

        {/* One command */}
        <Cell className="min-h-[260px]">
          <CellVisual>
            <OneCommand />
          </CellVisual>
          <CellCaption title="Say the goal. Get the work." />
        </Cell>

        {/* Output velocity — spans full on mobile, 2 cols on desktop */}
        <Cell className="sm:col-span-2 min-h-[260px] sm:min-h-[220px]">
          <CellVisual>
            <OutputVelocity />
          </CellVisual>
          <CellCaption title="What a 20-person team ships at software cost." />
        </Cell>
      </div>
    </div>
  );
}

/* ----------------- Shell primitives ----------------- */

function Cell({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`group relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02] ${className}`}
    >
      {children}
    </div>
  );
}

function CellVisual({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex-1 overflow-hidden">
      {children}
    </div>
  );
}

function CellCaption({ title }: { title: string }) {
  return (
    <div className="border-t border-white/[0.06] px-5 py-4">
      <p className="font-season text-[14px] leading-[140%] tracking-[0.01em] text-white/80 lg:text-[15px]">
        {title}
      </p>
    </div>
  );
}

/* ----------------- Visuals ----------------- */

/**
 * Globe: clean wireframe sphere with continent dot-map. Two crossing
 * orbital ellipses suggest reach without clutter. No noisy meridians.
 */
function Globe() {
  const lats = [-66, -44, -22, 0, 22, 44, 66];
  const lons = [-60, -30, 0, 30, 60];

  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <svg
        viewBox="-120 -120 240 240"
        className="relative h-full w-full"
        aria-hidden
      >
        <defs>
          <clipPath id="dw-sphere-clip">
            <circle cx="0" cy="0" r="100" />
          </clipPath>
        </defs>

        <circle cx="0" cy="0" r="100" fill="rgba(18,18,22,1)" />

        <g clipPath="url(#dw-sphere-clip)">
          {lats.map((lat) => {
            const y = (lat / 90) * 100;
            const rx = Math.cos((lat * Math.PI) / 180) * 100;
            const ry = Math.max(rx * 0.18, 2);
            return (
              <ellipse
                key={`lat-${lat}`}
                cx="0"
                cy={y}
                rx={rx}
                ry={ry}
                fill="none"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="0.5"
              />
            );
          })}

          {lons.map((lon) => {
            const rx = Math.abs(Math.sin((lon * Math.PI) / 180)) * 100;
            return (
              <ellipse
                key={`lon-${lon}`}
                cx="0"
                cy="0"
                rx={Math.max(rx, 0.5)}
                ry={100}
                fill="none"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="0.5"
              />
            );
          })}
        </g>

        <circle cx="0" cy="0" r="100" fill="none"
          stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />
      </svg>
    </div>
  );
}

function ParallelAgents() {
  const agents = [
    { name: "Research", dur: "2.4s", delay: "0s", width: "82%" },
    { name: "Outreach", dur: "2.8s", delay: "0.15s", width: "65%" },
    { name: "Content", dur: "3.2s", delay: "0.3s", width: "92%" },
    { name: "Operations", dur: "2.6s", delay: "0.45s", width: "55%" },
    { name: "Intelligence", dur: "3.0s", delay: "0.6s", width: "78%" },
  ];
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-3 px-6 py-6">
      {agents.map((a) => (
        <div key={a.name} className="flex items-center gap-3">
          <span className="w-[78px] shrink-0 font-season text-[10px] uppercase tracking-[0.12em] text-white/45">
            {a.name}
          </span>
          <div className="relative h-[6px] flex-1 overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="dw-bar absolute inset-y-0 left-0 rounded-full"
              style={{
                width: a.width,
                background:
                  "linear-gradient(90deg, rgba(255,255,255,0.12), rgba(255,255,255,0.55))",
                animationDuration: a.dur,
                animationDelay: a.delay,
              }}
            />
          </div>
        </div>
      ))}
      <style>{`
        @keyframes dw-bar-fill {
          0% { transform: translateX(-100%); }
          60% { transform: translateX(0%); }
          100% { transform: translateX(0%); }
        }
        .dw-bar { animation-name: dw-bar-fill; animation-iteration-count: infinite; animation-timing-function: cubic-bezier(.2,.7,.2,1); }
        @media (prefers-reduced-motion: reduce) { .dw-bar { animation: none !important; transform: none; } }
      `}</style>
    </div>
  );
}

const PROMPTS = [
  {
    command: "book 50 demos with SaaS founders",
    outputs: [
      { label: "Prospect list", meta: "312 contacts" },
      { label: "Outreach drafted", meta: "312 emails" },
      { label: "Calendar booked", meta: "50 demos" },
    ],
  },
  {
    command: "write and publish 10 LinkedIn posts",
    outputs: [
      { label: "Topics researched", meta: "10 angles" },
      { label: "Posts drafted", meta: "10 posts" },
      { label: "Published", meta: "3 platforms" },
    ],
  },
  {
    command: "enrich 500 leads and score them",
    outputs: [
      { label: "Data enriched", meta: "500 leads" },
      { label: "Scored & ranked", meta: "500 leads" },
      { label: "Hot leads flagged", meta: "47 leads" },
    ],
  },
  {
    command: "draft cold outreach for enterprise",
    outputs: [
      { label: "ICPs identified", meta: "86 accounts" },
      { label: "Sequences drafted", meta: "86 emails" },
      { label: "Follow-ups queued", meta: "172 emails" },
    ],
  },
];

const CYCLE_DURATION = 6000;

function OneCommand() {
  const [idx, setIdx] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setIdx((prev) => (prev + 1) % PROMPTS.length);
        setVisible(true);
      }, 400);
    }, CYCLE_DURATION);
    return () => clearInterval(interval);
  }, []);

  const current = PROMPTS[idx];

  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-3 px-5 py-6">
      <div className="flex items-center gap-2 rounded-lg border border-white/[0.10] bg-black/40 px-3 py-2.5">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#7AB0FF]" />
        <div className="relative flex-1 overflow-hidden">
          <span
            className={`block font-mono text-[11px] text-white/85 whitespace-nowrap overflow-hidden transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0"}`}
          >
            {current.command}
          </span>
        </div>
        <span className="dw-caret ml-0.5 inline-block h-[11px] w-[1.5px] bg-white/80" />
      </div>
      <div className="flex flex-col gap-1.5">
        {current.outputs.map((o, i) => (
          <div
            key={`${idx}-${i}`}
            className={`flex items-center justify-between rounded-md border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 transition-all duration-300 ${visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1"}`}
            style={{ transitionDelay: visible ? `${(i + 1) * 200}ms` : "0ms" }}
          >
            <span className="font-season text-[11px] tracking-[0.01em] text-white/85">
              {o.label}
            </span>
            <span className="font-mono text-[10px] text-white/50">{o.meta}</span>
          </div>
        ))}
      </div>
      <style>{`
        @keyframes dw-caret-blink { 0%,49% { opacity: 1 } 50%,100% { opacity: 0 } }
        .dw-caret { animation: dw-caret-blink 0.9s steps(2,end) infinite; }
        @media (prefers-reduced-motion: reduce) {
          .dw-caret { animation: none !important; }
        }
      `}</style>
    </div>
  );
}

function OutputVelocity() {
  const streams = [
    { label: "Meetings",  unit: "booked",   filled: 10, total: 312 },
    { label: "Replies",   unit: "handled",  filled: 12, total: 1840 },
    { label: "Posts",     unit: "shipped",  filled: 6,  total: 96 },
    { label: "Accounts",  unit: "enriched", filled: 13, total: 4200 },
  ];

  const CELLS = 14;

  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-3 px-5 py-6 sm:px-6">
      {streams.map((s) => (
        <div key={s.label} className="flex items-center gap-2.5 sm:gap-3">
          <div className="flex w-[68px] shrink-0 flex-col sm:w-[110px]">
            <span className="font-season text-[10px] uppercase tracking-[0.12em] text-white/70 sm:text-[11px] sm:tracking-[0.14em]">
              {s.label}
            </span>
            <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-white/35 sm:text-[9px] sm:tracking-[0.1em]">
              {s.unit}
            </span>
          </div>
          <div className="relative flex flex-1 items-center gap-[2px] overflow-hidden sm:gap-[3px]">
            {Array.from({ length: CELLS }).map((_, i) => (
              <span
                key={i}
                className="h-[12px] flex-1 rounded-[1px] sm:h-[14px]"
                style={{
                  backgroundColor: i < s.filled
                    ? `rgba(255,255,255,${0.18 - i * 0.008})`
                    : "rgba(255,255,255,0.04)",
                }}
              />
            ))}
          </div>
          <span className="w-[38px] shrink-0 text-right font-mono text-[9px] tabular-nums text-white/55 sm:w-[52px] sm:text-[10px]">
            {s.total.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}
