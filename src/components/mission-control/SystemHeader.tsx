"use client";

import { useEffect, useState } from "react";
import { Radio, Users } from "lucide-react";

interface SystemHeaderProps {
  agentCount: number;
  activeCount: number;
}

export function SystemHeader({ agentCount, activeCount }: SystemHeaderProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const timeStr = time.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-2xl font-heading font-bold text-white whitespace-nowrap">
          Command Center
        </h1>
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] shrink-0">
          <div className="w-1.5 h-1.5 rounded-full bg-[#34C759] animate-pulse" />
          <span className="text-[10px] font-heading text-[rgba(255,255,255,0.4)] uppercase tracking-wider">
            SYS: NOMINAL
          </span>
        </div>
      </div>
      <div className="flex items-center gap-4 shrink-0">
        <div className="flex items-center gap-2">
          <Users className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
          <span className="text-xs font-heading text-[rgba(255,255,255,0.5)]">
            {activeCount}/{agentCount} agents
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Radio className="w-3.5 h-3.5 text-[#DA4E24]" />
          <span className="font-heading text-sm text-white tabular-nums tracking-wider">
            {timeStr}
          </span>
        </div>
      </div>
    </div>
  );
}
