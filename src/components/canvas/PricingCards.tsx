"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Check, X, Star, Lightbulb } from "lucide-react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface PricingFeature {
  name: string;
  included: boolean;
}

interface PricingCard {
  company: string;
  plan: string;
  price: string;
  period: string;
  features: PricingFeature[];
  highlighted?: boolean;
}

interface PricingCardsProps {
  cards: PricingCard[];
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function InsightsSection({ insights }: { insights: string[] }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.4 }}
      className="mt-6 rounded-xl border border-amber-500/[0.08] bg-amber-500/[0.04] p-4"
    >
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400/70">
        <Lightbulb className="h-3.5 w-3.5" />
        Key Insights
      </div>
      <ul className="space-y-2.5">
        {insights.map((insight, i) => (
          <li key={i} className="flex items-start gap-2.5">
            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400/50" />
            <span className="text-sm leading-relaxed text-white/60">
              {insight}
            </span>
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

function FeatureRow({ feature }: { feature: PricingFeature }) {
  return (
    <div className="flex items-center gap-2.5">
      {feature.included ? (
        <div className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/10">
          <Check className="h-2.5 w-2.5 text-emerald-400" />
        </div>
      ) : (
        <div className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/[0.03]">
          <X className="h-2.5 w-2.5 text-white/15" />
        </div>
      )}
      <span
        className={cn(
          "text-[11px] font-medium text-left",
          feature.included ? "text-white/60" : "text-white/20 line-through",
        )}
      >
        {feature.name}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function PricingCards({ cards, insights }: PricingCardsProps) {
  const colCount = Math.min(cards.length, 4);

  return (
    <div className="w-full">
      <div
        className="grid gap-4"
        style={{
          gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
        }}
      >
        {cards.map((card, i) => (
          <motion.div
            key={`${card.company}-${card.plan}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.4,
              ease: "easeOut",
              delay: i * 0.08,
            }}
            className={cn(
              "relative flex flex-col rounded-2xl border p-5 transition-all duration-300 overflow-hidden",
              card.highlighted
                ? "border-[#DA4E24]/30 bg-gradient-to-b from-[#DA4E24]/[0.05] via-[#DA4E24]/[0.02] to-transparent"
                : "border-white/[0.06] bg-gradient-to-b from-white/[0.02] to-transparent hover:border-white/[0.1]",
            )}
          >
            {/* Top gradient line on highlighted card */}
            {card.highlighted && (
              <div className="absolute -top-px left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#DA4E24] to-transparent" />
            )}

            {/* Best Value badge */}
            {card.highlighted && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.08 + 0.2 }}
                className="mb-4 flex w-fit items-center gap-1.5 rounded-full border border-[#DA4E24]/20 bg-[#DA4E24]/15 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-[#DA4E24]"
              >
                <Star className="h-2.5 w-2.5 fill-current" />
                Best Value
              </motion.div>
            )}

            {/* Company label */}
            <p className="text-[10px] font-semibold uppercase tracking-widest text-white/30">
              {card.company}
            </p>

            {/* Plan name */}
            <p className="mt-1.5 text-base font-bold text-white">
              {card.plan}
            </p>

            {/* Price */}
            <div className="mt-4 flex items-baseline gap-1.5">
              <span
                className={cn(
                  "text-3xl font-black tracking-tight",
                  card.highlighted ? "text-[#DA4E24]" : "text-white",
                )}
              >
                {card.price}
              </span>
              <span className="text-xs font-medium text-white/25">
                /{card.period}
              </span>
            </div>

            {/* Features */}
            <div className="mt-5 flex-1 space-y-2.5 border-t border-white/[0.04] pt-4">
              {card.features.map((f) => (
                <FeatureRow key={f.name} feature={f} />
              ))}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Insights */}
      {insights && insights.length > 0 && (
        <InsightsSection insights={insights} />
      )}
    </div>
  );
}
