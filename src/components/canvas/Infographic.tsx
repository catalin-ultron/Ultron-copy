"use client";

import React from "react";
import { motion } from "framer-motion";
import { BarChart3, ArrowDown, Quote } from "lucide-react";
import InsightsSection from "./shared/InsightsSection";
import { cn } from "@/lib/utils";
import { surface, brand } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface InfographicItem {
  label: string;
  value?: string;
  detail?: string;
  icon?: string;
  highlight?: boolean;
}

interface InfographicSection {
  heading: string;
  type: "stat" | "list" | "comparison" | "flow" | "quote";
  items: InfographicItem[];
}

export interface InfographicProps {
  title: string;
  subtitle?: string;
  sections: InfographicSection[];
  source?: string;
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Section renderers
// ---------------------------------------------------------------------------

function StatSection({ items, delay }: { items: InfographicItem[]; delay: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {items.map((item, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.35, ease: "easeOut", delay: delay + i * 0.05 }}
          className={cn(
            "flex flex-col items-center justify-center rounded-xl border p-4 text-center",
            item.highlight
              ? cn(brand.border, brand.bg)
              : cn(surface.normal.border, surface.normal.bg),
          )}
        >
          {item.icon && <span className="mb-1 text-lg">{item.icon}</span>}
          <span
            className={cn(
              "text-3xl font-bold tabular-nums",
              item.highlight ? "text-[#DA4E24]" : "text-white/90",
            )}
          >
            {item.value || item.label}
          </span>
          {item.value && (
            <span className="mt-1 text-[11px] text-white/40">{item.label}</span>
          )}
          {item.detail && (
            <span className="mt-0.5 text-[10px] text-white/30">{item.detail}</span>
          )}
        </motion.div>
      ))}
    </div>
  );
}

function ListSection({ items, delay }: { items: InfographicItem[]; delay: number }) {
  return (
    <div className="space-y-2.5">
      {items.map((item, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3, ease: "easeOut", delay: delay + i * 0.04 }}
          className={cn(
            "flex items-start gap-3 rounded-lg border p-3",
            item.highlight
              ? cn(brand.border, brand.bg)
              : cn(surface.subtle.border, surface.subtle.bg),
          )}
        >
          {/* Number badge */}
          <span
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold",
              item.highlight
                ? "bg-[#DA4E24]/[0.12] text-[#DA4E24]"
                : "bg-white/[0.06] text-white/40",
            )}
          >
            {item.icon || i + 1}
          </span>
          <div className="min-w-0 flex-1">
            <span className="text-[12px] font-medium text-white/80">{item.label}</span>
            {item.value && (
              <span className="ml-2 text-[12px] font-semibold text-white/60">{item.value}</span>
            )}
            {item.detail && (
              <p className="mt-0.5 text-[11px] text-white/40">{item.detail}</p>
            )}
          </div>
        </motion.div>
      ))}
    </div>
  );
}

function ComparisonSection({ items, delay }: { items: InfographicItem[]; delay: number }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map((item, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut", delay: delay + i * 0.05 }}
          className={cn(
            "rounded-xl border p-4",
            item.highlight
              ? cn(brand.border, brand.bg)
              : cn(surface.normal.border, surface.normal.bg),
          )}
        >
          {item.icon && <span className="mb-2 block text-base">{item.icon}</span>}
          <div className="text-sm font-semibold text-white/80">{item.label}</div>
          {item.value && (
            <div className="mt-1 text-[12px] font-medium text-white/60">{item.value}</div>
          )}
          {item.detail && (
            <p className="mt-1.5 text-[11px] leading-relaxed text-white/40">{item.detail}</p>
          )}
        </motion.div>
      ))}
    </div>
  );
}

function FlowSection({ items, delay }: { items: InfographicItem[]; delay: number }) {
  return (
    <div className="flex flex-col items-center">
      {items.map((item, i) => (
        <React.Fragment key={i}>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut", delay: delay + i * 0.08 }}
            className={cn(
              "w-full max-w-md rounded-xl border p-4 text-center",
              item.highlight
                ? cn(brand.border, brand.bg)
                : cn(surface.normal.border, surface.normal.bg),
            )}
          >
            {item.icon && <span className="mb-1 block text-base">{item.icon}</span>}
            <div className="text-sm font-semibold text-white/80">{item.label}</div>
            {item.value && (
              <div className="mt-1 text-[11px] font-medium text-white/50">{item.value}</div>
            )}
            {item.detail && (
              <p className="mt-1 text-[11px] leading-relaxed text-white/40">{item.detail}</p>
            )}
          </motion.div>

          {/* Arrow connector */}
          {i < items.length - 1 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.25, delay: delay + i * 0.08 + 0.1 }}
              className="flex flex-col items-center py-1.5"
            >
              <div className="h-4 w-px bg-white/[0.12]" />
              <ArrowDown className="h-3 w-3 text-white/20" />
            </motion.div>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

function QuoteSection({ items, delay }: { items: InfographicItem[]; delay: number }) {
  return (
    <div className="space-y-4">
      {items.map((item, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut", delay: delay + i * 0.06 }}
          className={cn(
            "relative rounded-xl border p-5",
            surface.emphasis.border,
            surface.emphasis.bg,
          )}
        >
          <Quote className="mb-2 h-4 w-4 text-white/15" />
          <p className="text-sm font-medium italic leading-relaxed text-white/70">
            {item.label}
          </p>
          {(item.value || item.detail) && (
            <p className="mt-2 text-[11px] text-white/40">
              {item.value && <span className="font-medium">{item.value}</span>}
              {item.value && item.detail && " — "}
              {item.detail}
            </p>
          )}
        </motion.div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section dispatcher
// ---------------------------------------------------------------------------

function SectionContent({
  section,
  delay,
}: {
  section: InfographicSection;
  delay: number;
}) {
  const items = section.items || [];
  if (items.length === 0) return null;

  switch (section.type) {
    case "stat":
      return <StatSection items={items} delay={delay} />;
    case "list":
      return <ListSection items={items} delay={delay} />;
    case "comparison":
      return <ComparisonSection items={items} delay={delay} />;
    case "flow":
      return <FlowSection items={items} delay={delay} />;
    case "quote":
      return <QuoteSection items={items} delay={delay} />;
    default:
      return <ListSection items={items} delay={delay} />;
  }
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function Infographic({
  title,
  subtitle,
  sections = [],
  source,
  insights,
}: InfographicProps) {
  return (
    <div className="w-full">
      {/* ---- Title Section ---- */}
      <div className="mb-5">
        <div className="flex items-center gap-2.5 mb-2">
          <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", brand.iconBox)}>
            <BarChart3 className="w-4 h-4 text-[#DA4E24]" />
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

        {/* Decorative accent line */}
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.1 }}
          className="h-0.5 w-12 origin-left rounded-full bg-[#DA4E24]/30"
        />
      </div>

      {/* ---- Sections ---- */}
      <div className="space-y-6">
        {sections.map((section, i) => {
          const sectionDelay = 0.1 + i * 0.08;

          return (
            <motion.div
              key={i}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3, delay: sectionDelay }}
            >
              {/* Section heading */}
              <div className="mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-white/50">
                  {section.heading}
                </span>
              </div>

              <SectionContent section={section} delay={sectionDelay} />

              {/* Subtle divider between sections */}
              {i < sections.length - 1 && (
                <div className="mt-6 h-px bg-white/[0.06]" />
              )}
            </motion.div>
          );
        })}
      </div>

      {/* ---- Source attribution ---- */}
      {source && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.1 + sections.length * 0.08 + 0.1 }}
          className="mt-5 text-[10px] text-white/30"
        >
          Source: {source}
        </motion.p>
      )}

      {/* ---- Insights ---- */}
      <InsightsSection insights={insights || []} />
    </div>
  );
}
