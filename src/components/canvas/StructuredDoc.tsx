"use client";

import React from "react";
import { motion } from "framer-motion";
import { CheckCircle, FileText, AlertCircle } from "lucide-react";
import InsightsSection from "./shared/InsightsSection";
import { cn } from "@/lib/utils";
import { surface, brand } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Section {
  heading: string;
  content: string;
  items?: string[];
  type?: "text" | "list" | "highlight" | "callout";
}

interface Metadata {
  client?: string;
  date?: string;
  version?: string;
  author?: string;
}

export interface StructuredDocProps {
  title: string;
  subtitle?: string;
  sections: Section[];
  metadata?: Metadata;
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function MetadataBar({ metadata }: { metadata: Metadata }) {
  const entries = [
    metadata.client && { label: "Client", value: metadata.client },
    metadata.date && { label: "Date", value: metadata.date },
    metadata.version && { label: "Version", value: metadata.version },
    metadata.author && { label: "Author", value: metadata.author },
  ].filter(Boolean) as { label: string; value: string }[];

  if (entries.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut", delay: 0.1 }}
      className="flex flex-wrap gap-2"
    >
      {entries.map((entry) => (
        <span
          key={entry.label}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px]",
            surface.subtle.border,
            surface.subtle.bg,
          )}
        >
          <span className="font-medium text-white/40">{entry.label}</span>
          <span className="text-white/60">{entry.value}</span>
        </span>
      ))}
    </motion.div>
  );
}

function SectionBlock({ section, index }: { section: Section; index: number }) {
  const type = section.type || "text";

  const wrapperClasses = cn(
    "rounded-lg",
    type === "highlight" && cn("border p-4", surface.emphasis.border, surface.emphasis.bg),
    type === "callout" && "border-l-2 border-l-[#DA4E24]/40 bg-[#DA4E24]/[0.03] p-4 rounded-l-none",
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut", delay: 0.15 + index * 0.05 }}
    >
      {/* Heading with accent bar */}
      <div className="mb-3 flex items-center gap-3">
        <div className="h-4 w-0.5 rounded-full bg-[#DA4E24]" />
        <h3 className="text-sm font-semibold text-white/90">{section.heading}</h3>
      </div>

      {/* Content */}
      <div className={wrapperClasses}>
        {type === "callout" && (
          <div className="mb-1.5 flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 text-[#DA4E24]/60" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#DA4E24]/50">
              Note
            </span>
          </div>
        )}

        <p className="text-[12px] leading-relaxed text-white/70">{section.content}</p>

        {type === "list" && section.items && section.items.length > 0 && (
          <ul className="mt-3 space-y-2">
            {section.items.map((item, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400/50" />
                <span className="text-[12px] leading-relaxed text-white/60">{item}</span>
              </li>
            ))}
          </ul>
        )}

        {type !== "list" && section.items && section.items.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {section.items.map((item, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-white/30" />
                <span className="text-[12px] leading-relaxed text-white/60">{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function StructuredDoc({
  title,
  subtitle,
  sections = [],
  metadata,
  insights,
}: StructuredDocProps) {
  return (
    <div className="w-full">
      {/* ---- Title Section ---- */}
      <div className="mb-5">
        <div className="flex items-center gap-2.5 mb-3">
          <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", brand.iconBox)}>
            <FileText className="w-4 h-4 text-[#DA4E24]" />
          </div>
          <div>
            <motion.h2
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="text-lg font-semibold text-white/90"
            >
              {title}
            </motion.h2>
            {subtitle && (
              <motion.p
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: "easeOut", delay: 0.05 }}
                className="text-[12px] text-white/40"
              >
                {subtitle}
              </motion.p>
            )}
          </div>
        </div>

        {/* Metadata bar */}
        {metadata && <MetadataBar metadata={metadata} />}
      </div>

      {/* ---- Divider ---- */}
      <div className="mb-5 h-px bg-white/[0.06]" />

      {/* ---- Sections ---- */}
      <div className="space-y-5">
        {sections.map((section, i) => (
          <React.Fragment key={i}>
            <SectionBlock section={section} index={i} />
            {i < sections.length - 1 && (
              <div className={cn("h-px", surface.subtle.border.replace("border-", "bg-"))} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* ---- Insights ---- */}
      <InsightsSection insights={insights || []} />
    </div>
  );
}
