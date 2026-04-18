"use client";

import React, { useState, useEffect } from "react";

const ROLES = [
  "the SDR",
  "the Growth Agency",
  "the Marketing Agency",
  "the Copywriter",
  "the Email Marketer",
  "the Ops Manager",
  "the Content Writer",
  "the Campaign Manager",
  "the Data Analyst",
];

export default function DealReplaces() {
  return (
    <section className="relative w-full bg-[#0A0A0A] py-16 md:py-24">
      <div className="mx-auto max-w-[960px] px-5 lg:px-0">
        <div className="flex flex-col gap-6">
          <span className="font-season text-[12px] uppercase tracking-[0.15em] text-white/60">
            Why now
          </span>

          {/* Desktop heading */}
          <h2 className="hidden md:block font-season text-[44px] font-[430] leading-[105%] tracking-[-0.02em] text-white lg:text-[52px]">
            Companies are about to hire fewer people
            <br />{" "}
            for work software can do.
          </h2>

          {/* Mobile heading — cycling roles */}
          <div className="md:hidden">
            <CyclingHeadline />
          </div>
        </div>
      </div>

      <div className="relative mt-12 hidden h-[560px] w-full md:block lg:h-[640px]">
        <Constellation />
      </div>
    </section>
  );
}

function CyclingHeadline() {
  const [idx, setIdx] = useState(0);
  const [displayed, setDisplayed] = useState("");
  const [isTyping, setIsTyping] = useState(true);

  useEffect(() => {
    const role = ROLES[idx];
    if (isTyping) {
      if (displayed.length < role.length) {
        const timer = setTimeout(() => {
          setDisplayed(role.slice(0, displayed.length + 1));
        }, 60);
        return () => clearTimeout(timer);
      }
      const pause = setTimeout(() => setIsTyping(false), 2000);
      return () => clearTimeout(pause);
    }
    if (displayed.length > 0) {
      const timer = setTimeout(() => {
        setDisplayed(displayed.slice(0, -1));
      }, 30);
      return () => clearTimeout(timer);
    }
    setIdx((prev) => (prev + 1) % ROLES.length);
    setIsTyping(true);
  }, [idx, displayed, isTyping]);

  return (
    <div className="h-[160px] sm:h-[180px] flex items-start">
      <h2 className="w-full text-center font-season text-[32px] font-[430] leading-[120%] tracking-[-0.02em] text-white sm:text-[40px]">
        Ultron replaces{" "}
        <span className="text-white/40">&gt;</span>
        <br />
        <span style={{ color: "#DA7756" }}>
          {displayed}
        </span>
        <span className="dr-caret ml-0.5 inline-block h-[0.8em] w-[2px] align-middle" style={{ backgroundColor: "#DA7756" }} />
        <style>{`
          @keyframes dr-caret-blink { 0%,49% { opacity: 1 } 50%,100% { opacity: 0 } }
          .dr-caret { animation: dr-caret-blink 0.8s steps(2,end) infinite; }
        `}</style>
      </h2>
    </div>
  );
}

type Size = "lg" | "md" | "sm";

type Node = {
  label: string;
  size: Size;
  angle: number;
  dist: number;
  dim?: boolean;
};

const NODES: Node[] = [
  { label: "Growth Agency",     size: "lg", angle: -158, dist: 410 },
  { label: "SDR",               size: "lg", angle:  -90, dist: 230 },
  { label: "Marketing Agency",  size: "lg", angle:  -22, dist: 410 },
  { label: "Ops Manager",       size: "lg", angle:    8, dist: 430 },
  { label: "Senior Researcher", size: "lg", angle:  172, dist: 430 },

  { label: "Email Marketer",      size: "md", angle: -128, dist: 330 },
  { label: "BDR",                 size: "md", angle: -108, dist: 260 },
  { label: "Copywriter",          size: "md", angle:  -68, dist: 260 },
  { label: "Executive Assistant", size: "md", angle:  -48, dist: 350 },
  { label: "SEO Specialist",      size: "md", angle:  132, dist: 330 },
  { label: "Campaign Manager",    size: "md", angle:   48, dist: 350 },
  { label: "Content Writer",      size: "md", angle:   90, dist: 240 },

  { label: "Lead Qualifier",       size: "sm", angle:  -78, dist: 160, dim: true },
  { label: "Admin",                size: "sm", angle: -118, dist: 160, dim: true },
  { label: "Social Media Manager", size: "sm", angle:   68, dist: 195, dim: true },
  { label: "Data Analyst",         size: "sm", angle:  112, dist: 195 },
];

function sizeToPx(s: Size): number {
  return s === "lg" ? 22 : s === "md" ? 16 : 12;
}

function labelInset(s: Size, label: string): number {
  const fs = sizeToPx(s);
  const approxWidth = label.length * fs * 0.5;
  return 14 + approxWidth * 0.15;
}

function Constellation() {
  const W = 1280;
  const H = 600;

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
      <svg
        viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full max-w-[1400px]"
        aria-hidden
      >
        <defs>
          <radialGradient id="dr-bg-glow" cx="50%" cy="50%" r="40%">
            <stop offset="0%" stopColor="rgba(120,140,180,0.06)" />
            <stop offset="100%" stopColor="rgba(120,140,180,0)" />
          </radialGradient>
          <radialGradient id="dr-core-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(60,120,200,0.30)" />
            <stop offset="60%" stopColor="rgba(40,80,160,0.06)" />
            <stop offset="100%" stopColor="rgba(40,80,160,0)" />
          </radialGradient>
        </defs>

        <circle cx="0" cy="0" r="340" fill="url(#dr-bg-glow)" />
        <circle cx="0" cy="0" r="80" fill="url(#dr-core-glow)" />

        {NODES.map((n) => {
          const rad = (n.angle * Math.PI) / 180;
          const inset = labelInset(n.size, n.label);
          const startR = 38;
          const sx = Math.cos(rad) * startR;
          const sy = Math.sin(rad) * startR;
          const endR = n.dist - inset;
          const fx = Math.cos(rad) * endR;
          const fy = Math.sin(rad) * endR;
          return (
            <line
              key={`l-${n.label}`}
              x1={sx} y1={sy} x2={fx} y2={fy}
              stroke="rgba(255,255,255,0.10)"
              strokeWidth="0.6"
            />
          );
        })}

        <image
          href="/newlogo.png"
          x="-32" y="-32" width="64" height="64"
          preserveAspectRatio="xMidYMid meet"
        />

        {NODES.map((n) => {
          const rad = (n.angle * Math.PI) / 180;
          const ex = Math.cos(rad) * n.dist;
          const ey = Math.sin(rad) * n.dist;
          const fontSize = sizeToPx(n.size);
          const baseOpacity = n.size === "lg" ? 0.95 : n.size === "md" ? 0.78 : 0.55;
          const opacity = n.dim ? 0.4 : baseOpacity;
          const fill = `rgba(245,245,245,${opacity})`;
          const cosA = Math.cos(rad);
          const anchor = cosA < -0.2 ? "end" : cosA > 0.2 ? "start" : "middle";
          return (
            <text
              key={`t-${n.label}`}
              x={ex} y={ey}
              textAnchor={anchor}
              fill={fill}
              dominantBaseline="middle"
              className="font-season"
              style={{ fontSize: `${fontSize}px`, letterSpacing: "0.005em" }}
            >
              {n.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
