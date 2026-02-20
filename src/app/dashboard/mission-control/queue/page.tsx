"use client";

import { BuildQueue } from "@/components/mission-control/BuildQueue";

export default function QueuePage() {
  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-white">Build Queue</h1>
        <p className="text-[rgba(255,255,255,0.4)] text-sm mt-1">Track what&apos;s being built, prioritize, and ship</p>
      </div>

      <BuildQueue />
    </div>
  );
}
