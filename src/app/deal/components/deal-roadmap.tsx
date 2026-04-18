"use client";

import React, { useState, useRef, useEffect } from "react";
import { Linkedin, ChevronDown } from "lucide-react";
import {
  CURRENT_MILESTONE_INDEX,
  ROADMAP_MILESTONES,
  ROADMAP_TEAM,
} from "./roadmap/roadmap-data";

export default function DealRoadmap() {
  const [selectedIdx, setSelectedIdx] = useState(CURRENT_MILESTONE_INDEX);
  const [teamOpen, setTeamOpen] = useState(false);
  const timelineRef = useRef<HTMLDivElement>(null);
  const dotRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const hasMounted = useRef(false);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setTeamOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const dot = dotRefs.current[selectedIdx];
    if (dot && timelineRef.current) {
      const container = timelineRef.current;
      const dotLeft = dot.offsetLeft;
      const dotWidth = dot.offsetWidth;
      const scrollTarget = dotLeft - container.clientWidth / 2 + dotWidth / 2;
      container.scrollTo({ left: scrollTarget, behavior: hasMounted.current ? "smooth" : "instant" });
      hasMounted.current = true;
    }
  }, [selectedIdx]);

  const selected = ROADMAP_MILESTONES[selectedIdx];

  return (
    <div className="w-full">
      {/* ── Header — aligned to 960px inner column ── */}
      <div className="mx-auto max-w-[960px] px-5 lg:px-0">
        <span className="font-season text-[12px] uppercase tracking-[0.15em] text-white/60">
          Our path of progress
        </span>
        <h2 className="mt-4 font-season text-[36px] font-[430] leading-[105%] tracking-[-0.02em] text-white sm:text-[44px] lg:text-[52px]">
          Our path of progress
        </h2>

        {/* Team pill + agents subtitle row */}
        <div className="mt-5 flex items-center gap-4">
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setTeamOpen(!teamOpen)}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-4 font-season text-[13px] text-white/60 transition-colors hover:border-white/20 hover:bg-white/[0.07]"
            >
              Team
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${teamOpen ? "rotate-180" : ""}`} />
            </button>
            {teamOpen && (
              <div className="absolute left-0 top-full z-20 mt-2 w-[240px] rounded-xl border border-white/10 bg-[#141414] p-2 shadow-2xl">
                {ROADMAP_TEAM.map((member, i) => (
                  <a
                    key={i}
                    href={member.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-lg px-3 py-2.5 font-season text-[13px] text-white/80 transition-colors hover:bg-white/[0.06]"
                  >
                    <span className="text-white">{member.name}</span>
                    <Linkedin className="h-3.5 w-3.5 text-white/30" />
                  </a>
                ))}
              </div>
            )}
          </div>
          <span className="font-season text-[14px] text-white/50">50 Agents and internal workflows</span>
        </div>
      </div>

      {/* ── Timeline — full width with horizontal scroll ── */}
      <div className="mt-16 sm:mt-20">
        <div
          ref={timelineRef}
          className="overflow-x-auto scrollbar-none scroll-smooth touch-pan-x"
        >
          <div className="relative min-w-[1100px] px-10 pb-6">
            {/* Month labels */}
            <div className="flex">
              {ROADMAP_MILESTONES.map((m, i) => (
                <div key={i} className="flex-1 text-center">
                  <span className={`font-season text-[11px] uppercase tracking-[0.15em] ${
                    i === selectedIdx
                      ? "text-white"
                      : m.status === "past"
                      ? "text-white/60"
                      : "text-white/35"
                  }`}>
                    {m.month}
                  </span>
                </div>
              ))}
            </div>

            {/* Tick marks */}
            <div className="mt-3 flex">
              {ROADMAP_MILESTONES.map((_, i) => (
                <div key={i} className="flex-1 flex justify-center">
                  <div className="w-px h-5 bg-white/[0.12]" />
                </div>
              ))}
            </div>

            {/* Horizontal line + dots */}
            <div className="relative h-px bg-white/[0.12]">
              <div className="absolute inset-0 flex">
                {ROADMAP_MILESTONES.map((m, i) => {
                  const isSelected = i === selectedIdx;
                  const isPast = m.status === "past" || i <= CURRENT_MILESTONE_INDEX;

                  return (
                    <div key={i} className="flex-1 flex justify-center">
                      <button
                        ref={(el) => { dotRefs.current[i] = el; }}
                        type="button"
                        onClick={() => setSelectedIdx(i)}
                        className="relative -top-[5px] group p-1"
                        aria-label={`${m.date} — ${m.title}`}
                      >
                        {isSelected ? (
                          <span className="flex h-[22px] w-[22px] items-center justify-center rounded-[3px] border border-[#C8A050]">
                            <span className="h-[6px] w-[6px] rounded-full bg-white" />
                          </span>
                        ) : (
                          <span className={`block h-[8px] w-[8px] rounded-full transition-all ${
                            isPast
                              ? "bg-white/80 group-hover:bg-white"
                              : "bg-white/30 group-hover:bg-white/50"
                          }`} />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Selected milestone content — aligned to 960px ── */}
      <div className="mx-auto max-w-[960px] px-5 lg:px-0">
        <div className="mt-10 max-w-[480px]">
          <p className="font-season text-[11px] uppercase tracking-[0.15em] text-white/50">
            {selected.date}
          </p>
          <h3 className="mt-3 font-season text-[22px] font-[430] leading-[1.25] tracking-[-0.01em] text-white sm:text-[24px]">
            {selected.title}
          </h3>
          <p className="mt-3 font-season text-[15px] leading-[1.7] tracking-[0.01em] text-white/65">
            {selected.description}
          </p>
        </div>
      </div>
    </div>
  );
}
