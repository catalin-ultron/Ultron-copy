"use client";

import { cn } from "@/lib/utils";

interface UsageBarProps {
  used: number;
  allocated: number;
  warningThreshold?: number;
  showLabel?: boolean;
  size?: "sm" | "md";
}

export default function UsageBar({
  used,
  allocated,
  warningThreshold = 20,
  showLabel = true,
  size = "sm",
}: UsageBarProps) {
  const percent = allocated > 0 ? Math.min((used / allocated) * 100, 100) : 0;
  const remaining = allocated > 0 ? ((allocated - used) / allocated) * 100 : 100;
  const isWarning = remaining <= warningThreshold && remaining > 0;
  const isDepleted = allocated > 0 && used >= allocated;

  const barColor = isDepleted
    ? "bg-[#FF453A]"
    : isWarning
      ? "bg-[#FFD60A]"
      : "bg-[rgba(255,255,255,0.5)]";

  return (
    <div className="w-full">
      <div
        className={cn(
          "w-full rounded-full bg-[rgba(255,255,255,0.06)] overflow-hidden",
          size === "sm" ? "h-1.5" : "h-2.5"
        )}
      >
        <div
          className={cn("h-full rounded-full transition-all duration-300", barColor)}
          style={{ width: `${percent}%` }}
        />
      </div>
      {showLabel && (
        <div className="flex justify-between mt-1 text-[10px] text-[rgba(255,255,255,0.35)]">
          <span>
            {used.toLocaleString()} / {allocated.toLocaleString()} credits
          </span>
          {isDepleted && (
            <span className="text-[#FF453A] font-medium">Depleted</span>
          )}
          {isWarning && !isDepleted && (
            <span className="text-[#FFD60A] font-medium">Low</span>
          )}
        </div>
      )}
    </div>
  );
}
