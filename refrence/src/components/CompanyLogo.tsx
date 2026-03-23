"use client";

import { useState } from "react";

// Convert company name to simple-icons slug
// Covers 90%+ of cases; edge cases handled by overrides map
function toSlug(name: string): string {
  const overrides: Record<string, string> = {
    ".net": "dotnet",
    ".env": "dotenv",
    "c++": "cplusplus",
    "c#": "csharp",
    "google sheets": "googlesheets",
    "google drive": "googledrive",
    "google cloud": "googlecloud",
    "google ads": "googleads",
    "google analytics": "googleanalytics",
    "google maps": "googlemaps",
    "google meet": "googlemeet",
    "google chrome": "googlechrome",
    "aws": "amazonaws",
    "amazon web services": "amazonaws",
    "vs code": "visualstudiocode",
    "visual studio code": "visualstudiocode",
    "visual studio": "visualstudio",
    "power bi": "powerbi",
    "ms teams": "microsoftteams",
    "microsoft teams": "microsoftteams",
    "hacker news": "ycombinator",
  };

  const lower = name.toLowerCase().trim();
  if (overrides[lower]) return overrides[lower];

  // Default: lowercase, remove non-alphanumeric
  return lower.replace(/[^a-z0-9]/g, "");
}

const CDN_BASE = "https://cdn.simpleicons.org";

export function CompanyLogo({
  name,
  size = 16,
  className = "",
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const slug = toSlug(name);

  if (failed || !name) {
    // Letter avatar fallback
    const letter = (name || "?")[0].toUpperCase();
    return (
      <span
        className={`inline-flex items-center justify-center rounded bg-[#2e2e2e] text-[#737373] font-mono font-bold flex-shrink-0 ${className}`}
        style={{ width: size, height: size, fontSize: size * 0.6, lineHeight: 1 }}
      >
        {letter}
      </span>
    );
  }

  return (
    <img
      src={`${CDN_BASE}/${slug}`}
      alt={name}
      width={size}
      height={size}
      className={`flex-shrink-0 ${className}`}
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}
