"use client";

import { cn } from "@/lib/utils";
import { Check, X } from "lucide-react";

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
      {cards.map((card) => (
        <div
          key={`${card.company}-${card.plan}`}
          className={cn(
            "rounded-xl border p-5 space-y-4 transition-all relative",
            card.highlighted
              ? "border-[rgba(218,78,36,0.3)] bg-[rgba(218,78,36,0.04)]"
              : "border-white/[0.06] bg-white/[0.01] hover:border-white/[0.1]"
          )}
        >
          {card.highlighted && (
            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[9px] font-semibold px-2.5 py-0.5 rounded-full bg-[#DA4E24] text-white uppercase tracking-wider">
              Best Value
            </div>
          )}

          <div className="space-y-1">
            <p className="text-[10px] text-white/40 uppercase tracking-wider font-medium">{card.company}</p>
            <p className="text-sm font-semibold text-white">{card.plan}</p>
          </div>

          <div className="flex items-baseline gap-1">
            <span className={cn("text-2xl font-bold", card.highlighted ? "text-[#DA4E24]" : "text-white")}>
              {card.price}
            </span>
            <span className="text-[11px] text-white/30">/{card.period}</span>
          </div>

          <div className="border-t border-white/[0.04] pt-3 space-y-2">
            {card.features.map((f) => (
              <div key={f.name} className="flex items-center gap-2">
                {f.included ? (
                  <Check className="w-3.5 h-3.5 text-[#34C759] flex-shrink-0" />
                ) : (
                  <X className="w-3.5 h-3.5 text-white/15 flex-shrink-0" />
                )}
                <span className={cn("text-[11px]", f.included ? "text-white/60" : "text-white/25")}>
                  {f.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
