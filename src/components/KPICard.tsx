"use client";

import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

type KPICardProps = {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: { value: number; label: string };
  accent?: "primary" | "secondary" | "success" | "warning";
};

const accentStyles = {
  primary: {
    iconBg: "bg-primary/10 border-primary/20",
    iconColor: "text-primary",
    glow: "glow-primary",
  },
  secondary: {
    iconBg: "bg-secondary/10 border-secondary/20",
    iconColor: "text-secondary",
    glow: "glow-secondary",
  },
  success: {
    iconBg: "bg-success/10 border-success/20",
    iconColor: "text-success",
    glow: "glow-success",
  },
  warning: {
    iconBg: "bg-warning/10 border-warning/20",
    iconColor: "text-warning",
    glow: "",
  },
};

export default function KPICard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  accent = "primary",
}: KPICardProps) {
  const style = accentStyles[accent];

  return (
    <div className="glass-card rounded-xl p-5 transition-all duration-300">
      <div className="flex items-start justify-between mb-4">
        <div className={cn("p-2.5 rounded-lg border", style.iconBg, style.glow)}>
          <Icon className={cn("w-5 h-5", style.iconColor)} />
        </div>
        {trend && (
          <span
            className={cn(
              "text-xs font-medium px-2 py-1 rounded-full",
              trend.value >= 0
                ? "bg-success/10 text-success"
                : "bg-danger/10 text-danger"
            )}
          >
            {trend.value >= 0 ? "+" : ""}
            {trend.value}% {trend.label}
          </span>
        )}
      </div>
      <div>
        <h3 className="text-2xl font-heading font-bold text-text-primary">{value}</h3>
        <p className="text-sm text-text-secondary mt-1">{title}</p>
        {subtitle && (
          <p className="text-xs text-text-tertiary mt-0.5">{subtitle}</p>
        )}
      </div>
    </div>
  );
}
