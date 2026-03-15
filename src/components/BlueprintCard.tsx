"use client";

import Link from "next/link";
import { LayoutTemplate, Rocket, ChevronRight } from "lucide-react";
import type { Blueprint } from "@/lib/supabase";
import { formatDate } from "@/lib/utils";

const approvalLabels: Record<string, string> = {
  none: "No approval",
  low: "Low sensitivity",
  high: "High sensitivity",
  all: "All actions",
};

export default function BlueprintCard({ blueprint }: { blueprint: Blueprint }) {
  return (
    <Link
      href={`/dashboard/blueprints/${blueprint.id}`}
      className="group block border border-[rgba(255,255,255,0.08)] rounded-xl p-5 bg-[rgba(255,255,255,0.02)] hover:border-[rgba(255,255,255,0.15)] transition-all duration-200"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center border"
            style={{
              backgroundColor: blueprint.color
                ? `${blueprint.color}15`
                : "rgba(218,78,36,0.1)",
              borderColor: blueprint.color
                ? `${blueprint.color}30`
                : "rgba(218,78,36,0.2)",
            }}
          >
            <LayoutTemplate
              className="w-5 h-5"
              style={{ color: blueprint.color || "#DA4E24" }}
            />
          </div>
          <div>
            <h3 className="text-sm font-heading font-semibold text-white group-hover:text-[#DA4E24] transition-colors">
              {blueprint.name}
            </h3>
            {blueprint.description && (
              <p className="text-xs text-[rgba(255,255,255,0.45)] mt-0.5 line-clamp-1">
                {blueprint.description}
              </p>
            )}
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-[rgba(255,255,255,0.15)] group-hover:text-[rgba(255,255,255,0.4)] transition-colors mt-1" />
      </div>

      <div className="flex items-center gap-4 text-xs text-[rgba(255,255,255,0.35)]">
        <span className="flex items-center gap-1">
          <Rocket className="w-3 h-3" />
          {blueprint.deployment_count} deployment{blueprint.deployment_count !== 1 ? "s" : ""}
        </span>
        <span>{approvalLabels[blueprint.approval_defaults] || blueprint.approval_defaults}</span>
        <span className="ml-auto">{formatDate(blueprint.created_at)}</span>
      </div>
    </Link>
  );
}
