"use client";

import { cn } from "@/lib/utils";
import { LucideIcon, TrendingUp, TrendingDown } from "lucide-react";

type KPICardProps = {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: { value: number; label: string };
  accent?: "primary" | "secondary" | "success" | "warning";
};

export default function KPICard({
  title,
  value,
  subtitle,
  trend,
}: KPICardProps) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-text-secondary mb-1">{title}</p>
          <h3 className="text-2xl font-heading font-bold text-text-primary">{value}</h3>
          {subtitle && (
            <p className="text-xs text-text-tertiary mt-1">{subtitle}</p>
          )}
        </div>
        {trend && (
          <div className={cn(
            "flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium",
            trend.value >= 0
              ? "bg-success-muted text-success"
              : "bg-danger-muted text-danger"
          )}>
            {trend.value >= 0 ? (
              <TrendingUp className="w-3 h-3" />
            ) : (
              <TrendingDown className="w-3 h-3" />
            )}
            {trend.value >= 0 ? "+" : ""}{trend.value}%
          </div>
        )}
      </div>
    </div>
  );
}
