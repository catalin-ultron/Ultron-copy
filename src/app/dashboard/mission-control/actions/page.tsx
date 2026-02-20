"use client";

import { ActionLog } from "@/components/mission-control/ActionLog";

export default function ActionsPage() {
  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-white">Action Log</h1>
        <p className="text-[rgba(255,255,255,0.4)] text-sm mt-1">Track agent actions, outcomes, and lessons learned</p>
      </div>

      <ActionLog />
    </div>
  );
}
