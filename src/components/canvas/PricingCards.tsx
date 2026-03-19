"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Check, X, Star } from "lucide-react";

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
}

export default function PricingCards({ cards }: PricingCardsProps) {
  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(cards.length, 4)}, 1fr)` }}>
      {cards.map((card, i) => (
        <motion.div
          key={`${card.company}-${card.plan}`}
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.1 }}
          className={cn(
            "relative rounded-2xl border p-5 space-y-5 transition-all duration-300 overflow-hidden",
            card.highlighted
              ? "border-[#DA4E24]/30 bg-gradient-to-b from-[#DA4E24]/[0.06] via-[#DA4E24]/[0.02] to-transparent shadow-lg shadow-[#DA4E24]/5 scale-[1.02]"
              : "border-white/[0.06] bg-gradient-to-b from-white/[0.02] to-transparent hover:border-white/[0.1]"
          )}
        >
          {/* Highlight badge */}
          {card.highlighted && (
            <div className="absolute -top-px left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-[#DA4E24] to-transparent" />
          )}

          {card.highlighted && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-1.5 text-[9px] font-bold px-2.5 py-1 rounded-full bg-[#DA4E24]/15 text-[#DA4E24] border border-[#DA4E24]/20 w-fit uppercase tracking-wider"
            >
              <Star className="w-2.5 h-2.5 fill-current" />
              Best Value
            </motion.div>
          )}

          {/* Company + Plan */}
          <div className="space-y-1">
            <p className="text-[10px] text-white/30 uppercase tracking-widest font-semibold">{card.company}</p>
            <p className="text-base font-bold text-white">{card.plan}</p>
          </div>

          {/* Price */}
          <div className="flex items-baseline gap-1.5">
            <span className={cn("text-3xl font-black tracking-tight", card.highlighted ? "text-[#DA4E24]" : "text-white")}>
              {card.price}
            </span>
            <span className="text-xs text-white/25 font-medium">/{card.period}</span>
          </div>

          {/* Features */}
          <div className="space-y-2.5 pt-2 border-t border-white/[0.04]">
            {card.features.map((f) => (
              <div key={f.name} className="flex items-center gap-2.5">
                {f.included ? (
                  <div className="w-4 h-4 rounded-full bg-emerald-500/10 flex items-center justify-center flex-shrink-0">
                    <Check className="w-2.5 h-2.5 text-emerald-400" />
                  </div>
                ) : (
                  <div className="w-4 h-4 rounded-full bg-white/[0.03] flex items-center justify-center flex-shrink-0">
                    <X className="w-2.5 h-2.5 text-white/15" />
                  </div>
                )}
                <span className={cn("text-[11px] font-medium", f.included ? "text-white/60" : "text-white/20 line-through")}>
                  {f.name}
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      ))}
    </div>
  );
}
