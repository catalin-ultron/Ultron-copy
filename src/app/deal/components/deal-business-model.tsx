"use client";

import React from "react";
import { motion } from "framer-motion";

const tiers = [
  { tag: "Entry", value: "$19", unit: "/mo", desc: "Low-friction entry into the Ultron product and distribution ecosystem" },
  { tag: "Usage", value: "5%", unit: " fee", desc: "On consumed API tokens. Revenue scales with actual execution volume." },
  { tag: "Expansion", value: "Custom", unit: "", desc: "Operational builds for companies with larger internal automation needs" },
];

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.1 } } };
const fadeUp = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] as const } } };

export default function DealBusinessModel() {
  return (
    <div className="flex flex-col items-center text-center">
      <motion.p initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4 }}
        className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#DA4E24]">
        Business Model
      </motion.p>

      <motion.h2 initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.08 }}
        className="mx-auto max-w-3xl font-[430] font-season text-[clamp(1.75rem,4vw,2.75rem)] text-white leading-[110%] tracking-[-0.02em]">
        Simple entry point, usage aligned with value.
      </motion.h2>

      <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-60px" }}
        className="mt-14 grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
        {tiers.map((tier) => (
          <motion.div key={tier.tag} variants={fadeUp}
            className="rounded-xl border border-white/[0.06] bg-white/[0.015] p-6 text-left transition-colors hover:bg-white/[0.03]">
            <p className="mb-4 text-[11px] font-medium uppercase tracking-[0.15em] text-white/25 font-season">{tier.tag}</p>
            <p className="font-season text-[clamp(1.75rem,3vw,2.5rem)] font-[430] tracking-[-0.02em] text-white leading-none">
              {tier.value}<span className="text-[14px] text-white/25">{tier.unit}</span>
            </p>
            <p className="mt-4 text-[13px] font-season leading-relaxed text-white/35">{tier.desc}</p>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}
