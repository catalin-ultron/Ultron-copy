"use client";

import { Cpu } from "lucide-react";

export default function OpsPage() {
  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-white">Ops Kernel</h1>
        <p className="text-[rgba(255,255,255,0.4)] text-sm mt-1">Workflow automation engine</p>
      </div>

      <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
        <div className="w-12 h-12 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center mx-auto mb-4">
          <Cpu className="w-6 h-6 text-[rgba(255,255,255,0.3)]" />
        </div>
        <h2 className="font-heading font-semibold text-white text-lg mb-2">Coming Soon</h2>
        <p className="text-sm text-[rgba(255,255,255,0.4)] max-w-md mx-auto">
          The Ops Kernel will automate agent workflows with proposals, missions, and execution steps.
          Stay tuned.
        </p>
      </div>
    </div>
  );
}
