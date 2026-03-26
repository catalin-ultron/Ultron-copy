"use client";

import { cn } from "@/lib/utils";

const PLATFORM_META: Record<string, { label: string; color: string; icon: string }> = {
  instagram: { label: "Instagram", color: "#E1306C", icon: "IG" },
  linkedin: { label: "LinkedIn", color: "#0A66C2", icon: "in" },
  x: { label: "X", color: "#ffffff", icon: "𝕏" },
  twitter: { label: "X", color: "#ffffff", icon: "𝕏" },
  facebook: { label: "Facebook", color: "#1877F2", icon: "f" },
  tiktok: { label: "TikTok", color: "#00f2ea", icon: "TT" },
  youtube: { label: "YouTube", color: "#FF0000", icon: "YT" },
  reddit: { label: "Reddit", color: "#FF4500", icon: "R" },
  pinterest: { label: "Pinterest", color: "#E60023", icon: "P" },
  threads: { label: "Threads", color: "#ffffff", icon: "@" },
  bluesky: { label: "Bluesky", color: "#0085FF", icon: "BS" },
  mastodon: { label: "Mastodon", color: "#6364FF", icon: "M" },
  discord: { label: "Discord", color: "#5865F2", icon: "D" },
  telegram: { label: "Telegram", color: "#26A5E4", icon: "TG" },
  slack: { label: "Slack", color: "#4A154B", icon: "S" },
};

export function getPlatformMeta(provider: string) {
  return PLATFORM_META[provider.toLowerCase()] || { label: provider, color: "#666", icon: provider.charAt(0).toUpperCase() };
}

export function PlatformIcon({
  provider,
  size = "sm",
  className,
}: {
  provider: string;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const meta = getPlatformMeta(provider);
  const sizeClasses = {
    xs: "w-5 h-5 text-[8px]",
    sm: "w-7 h-7 text-[10px]",
    md: "w-9 h-9 text-xs",
  };

  return (
    <div
      className={cn(
        "rounded-full flex items-center justify-center font-bold shrink-0",
        sizeClasses[size],
        className,
      )}
      style={{ backgroundColor: `${meta.color}20`, color: meta.color }}
      title={meta.label}
    >
      {meta.icon}
    </div>
  );
}

export function PlatformBadge({ provider, className }: { provider: string; className?: string }) {
  const meta = getPlatformMeta(provider);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium",
        className,
      )}
      style={{ backgroundColor: `${meta.color}15`, color: meta.color }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
      {meta.label}
    </span>
  );
}

export const SUPPORTED_PLATFORMS = Object.keys(PLATFORM_META);
