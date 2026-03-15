"use client";

import Link from "next/link";
import { Building2, User as UserIcon, ChevronRight } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import UsageBar from "./UsageBar";
import type { DeploymentWithBlueprint } from "@/lib/supabase";

const statusConfig: Record<string, { label: string; dot: string }> = {
  draft: { label: "Draft", dot: "bg-[rgba(255,255,255,0.3)]" },
  active: { label: "Active", dot: "bg-[#34C759]" },
  paused: { label: "Paused", dot: "bg-[#FFD60A]" },
  depleted: { label: "Depleted", dot: "bg-[#FF453A]" },
  archived: { label: "Archived", dot: "bg-[rgba(255,255,255,0.15)]" },
};

export default function DeploymentCard({
  deployment,
}: {
  deployment: DeploymentWithBlueprint;
}) {
  const status = statusConfig[deployment.status] || statusConfig.draft;

  return (
    <Link
      href={`/dashboard/deployments/${deployment.id}`}
      className="group block border border-[rgba(255,255,255,0.08)] rounded-xl p-5 bg-[rgba(255,255,255,0.02)] hover:border-[rgba(255,255,255,0.15)] transition-all duration-200"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center flex-shrink-0">
            <UserIcon className="w-5 h-5 text-[rgba(255,255,255,0.4)]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-heading font-semibold text-white truncate group-hover:text-[#DA4E24] transition-colors">
              {deployment.client_name}
            </h3>
            {deployment.client_company && (
              <p className="text-xs text-[rgba(255,255,255,0.35)] flex items-center gap-1 mt-0.5">
                <Building2 className="w-3 h-3 flex-shrink-0" />
                <span className="truncate">{deployment.client_company}</span>
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <div className={cn("w-1.5 h-1.5 rounded-full", status.dot)} />
          <span className="text-xs text-[rgba(255,255,255,0.5)]">{status.label}</span>
        </div>
      </div>

      {deployment.blueprint && (
        <div className="mb-3 text-xs text-[rgba(255,255,255,0.35)]">
          Blueprint:{" "}
          <span className="text-[rgba(255,255,255,0.55)]">
            {deployment.blueprint.name}
          </span>
        </div>
      )}

      {deployment.credits_allocated > 0 && (
        <div className="mb-3">
          <UsageBar
            used={deployment.credits_used}
            allocated={deployment.credits_allocated}
            warningThreshold={deployment.warning_threshold}
          />
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="text-[10px] text-[rgba(255,255,255,0.25)]">
          Created {formatDate(deployment.created_at)}
        </div>
        <ChevronRight className="w-4 h-4 text-[rgba(255,255,255,0.15)] group-hover:text-[rgba(255,255,255,0.4)] transition-colors" />
      </div>
    </Link>
  );
}
