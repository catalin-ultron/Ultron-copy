"use client";

import React from "react";
import { motion } from "framer-motion";
import { CheckCircle, FileText, AlertCircle } from "lucide-react";
import InsightsSection from "./shared/InsightsSection";
import { cn } from "@/lib/utils";
import { brand, text, tpl } from "./shared/tokens";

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
  recommendations?: string[];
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
          className={tpl.metaPill}
        >
          <span className={cn(text.detail, "font-medium")}>{entry.label}</span>
          <span className={text.detail}>{entry.value}</span>
        </span>
      ))}
    </motion.div>
  );
}

function SectionBlock({ section, index }: { section: Section; index: number }) {
  const type = section.type || "text";

  const wrapperClasses = cn(
    "rounded-lg",
    type === "highlight" && cn(tpl.cardEmphasis, "p-4"),
    type === "callout" && cn(tpl.callout, "rounded-l-none"),
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut", delay: 0.15 + index * 0.05 }}
    >
      {/* Heading with accent bar */}
      <div className="mb-3 flex items-center gap-3">
        <div className={tpl.accentBar} />
        <h3 className={text.title}>{section.heading}</h3>
      </div>

      {/* Content */}
      <div className={wrapperClasses}>
        {type === "callout" && (
          <div className="mb-1.5 flex items-center gap-1.5">
            <AlertCircle className={cn("h-3.5 w-3.5 opacity-60", brand.text)} />
            <span className={cn(text.micro, brand.text, "opacity-60")}>
              Note
            </span>
          </div>
        )}

        <p className={text.body}>{section.content}</p>

        {type === "list" && section.items && section.items.length > 0 && (
          <ul className="mt-3 space-y-2">
            {section.items.map((item, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400/70" />
                <span className={text.bodySecondary}>{item}</span>
              </li>
            ))}
          </ul>
        )}

        {type !== "list" && section.items && section.items.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {section.items.map((item, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-white/30" />
                <span className={text.bodySecondary}>{item}</span>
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
  recommendations,
}: StructuredDocProps) {
  return (
    <div className="w-full">
      {/* ---- Title Section ---- */}
      <div className="mb-5">
        <div className="flex items-center gap-2.5 mb-3">
          <div className={tpl.iconBox}>
            <FileText className={cn("w-4 h-4", brand.text)} />
          </div>
          <div>
            <motion.h2
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className={text.titleLg}
            >
              {title}
            </motion.h2>
            {subtitle && (
              <motion.p
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: "easeOut", delay: 0.05 }}
                className={text.detail}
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
      <div className={cn(tpl.divider, "mb-5")} />

      {/* ---- Sections ---- */}
      <div className="space-y-5">
        {sections.map((section, i) => (
          <React.Fragment key={i}>
            <SectionBlock section={section} index={i} />
            {i < sections.length - 1 && (
              <div className={tpl.divider} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* ---- Insights ---- */}
      <InsightsSection insights={insights || []} recommendations={recommendations} />
    </div>
  );
}
