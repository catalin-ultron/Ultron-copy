"use client";

import React from "react";
import { motion } from "framer-motion";
import { BarChart3, ArrowDown, Quote, TrendingUp, Percent, Zap, DollarSign, Activity, Target, Users, Heart, Compass, Star } from "lucide-react";
import InsightsSection from "./shared/InsightsSection";
import { cn } from "@/lib/utils";
import { brand, text, tpl } from "./shared/tokens";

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
  recommendations?: string[];
}

// ---------------------------------------------------------------------------
// Icon mapping - resolve string names to Lucide components
// ---------------------------------------------------------------------------

const ICON_MAP: Record<string, React.ElementType> = {
  "trending-up": TrendingUp,
  "trend-up": TrendingUp,
  percent: Percent,
  zap: Zap,
  "dollar-sign": DollarSign,
  activity: Activity,
  target: Target,
  users: Users,
  heart: Heart,
  compass: Compass,
  star: Star,
  quote: Quote,
};

function resolveIcon(name?: string): React.ElementType | null {
  if (!name) return null;
  return ICON_MAP[name.toLowerCase()] || null;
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
            "flex flex-col items-center justify-center p-4 text-center",
            item.highlight
              ? cn("rounded-xl border", brand.border, brand.bg)
              : tpl.card,
          )}
        >
          {(() => {
            const IconComp = resolveIcon(item.icon);
            return IconComp ? <IconComp className={cn("mb-2 h-5 w-5", item.highlight ? brand.text : "text-white/50")} /> : null;
          })()}
          <span
            className={cn(
              text.valueLg,
              item.highlight && brand.text,
            )}
          >
            {item.value || item.label}
          </span>
          {item.value && (
            <span className={cn("mt-1", text.detail)}>{item.label}</span>
          )}
          {item.detail && (
            <span className={cn("mt-1", text.detail)}>{item.detail}</span>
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
            "flex items-start gap-3 p-3",
            item.highlight
              ? cn("rounded-lg border", brand.border, brand.bg)
              : tpl.cardSubtle,
          )}
        >
          {/* Number badge or icon */}
          {(() => {
            const IconComp = resolveIcon(item.icon);
            return (
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-md",
                  item.highlight
                    ? cn(brand.bg, brand.text)
                    : "bg-white/[0.06] text-white/60",
                )}
              >
                {IconComp ? <IconComp className="h-3.5 w-3.5" /> : <span className="text-[10px] font-bold">{i + 1}</span>}
              </span>
            );
          })()}
          <div className="min-w-0 flex-1">
            <span className={cn(text.bodySecondary, "font-medium")}>{item.label}</span>
            {item.value && (
              <span className={cn("ml-2", text.bodySecondary, "font-semibold")}>{item.value}</span>
            )}
            {item.detail && (
              <p className={cn("mt-0.5", text.detail)}>{item.detail}</p>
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
            "p-4",
            item.highlight
              ? cn("rounded-xl border", brand.border, brand.bg)
              : tpl.card,
          )}
        >
          {(() => {
            const IconComp = resolveIcon(item.icon);
            return IconComp ? <IconComp className="mb-2 h-4 w-4 text-white/60" /> : null;
          })()}
          <div className="text-sm font-semibold font-heading text-white">{item.label}</div>
          {item.value && (
            <div className={cn("mt-1", text.body, "font-medium")}>{item.value}</div>
          )}
          {item.detail && (
            <p className={cn("mt-1.5", text.detail, "leading-relaxed")}>{item.detail}</p>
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
              "w-full max-w-md p-4 text-center",
              item.highlight
                ? cn("rounded-xl border", brand.border, brand.bg)
                : tpl.card,
            )}
          >
            {(() => {
              const IconComp = resolveIcon(item.icon);
              return IconComp ? <IconComp className="mb-1 h-4 w-4 text-white/60 mx-auto" /> : null;
            })()}
            <div className="text-sm font-semibold font-heading text-white">{item.label}</div>
            {item.value && (
              <div className={cn("mt-1", text.body, "font-medium")}>{item.value}</div>
            )}
            {item.detail && (
              <p className={cn("mt-1", text.detail, "leading-relaxed")}>{item.detail}</p>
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
          className={cn("relative p-5", tpl.cardEmphasis)}
        >
          <Quote className="mb-2 h-4 w-4 text-white/15" />
          <p className="text-sm font-medium font-body italic leading-relaxed text-white/90">
            {item.label}
          </p>
          {(item.value || item.detail) && (
            <p className={cn("mt-2", text.detail)}>
              {item.value && <span className="font-medium">{item.value}</span>}
              {item.value && item.detail && " - "}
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
  recommendations,
}: InfographicProps) {
  return (
    <div className="w-full">
      {/* ---- Title Section ---- */}
      <div className="mb-5">
        <div className="flex items-center gap-2.5 mb-2">
          <div className={tpl.iconBox}>
            <BarChart3 className={cn("w-4 h-4", brand.text)} />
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

        {/* Decorative accent line */}
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.1 }}
          className={cn("h-0.5 w-12 origin-left rounded-full", brand.line)}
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
                <span className={text.sectionLabel}>
                  {section.heading}
                </span>
              </div>

              <SectionContent section={section} delay={sectionDelay} />

              {/* Subtle divider between sections */}
              {i < sections.length - 1 && (
                <div className={cn("mt-6", tpl.divider)} />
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
          className={cn("mt-5", text.faint)}
        >
          Source: {source}
        </motion.p>
      )}

      {/* ---- Insights ---- */}
      <InsightsSection insights={insights || []} recommendations={recommendations} />
    </div>
  );
}
