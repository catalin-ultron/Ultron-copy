"use client";

import React from "react";
import { motion } from "framer-motion";

const stats = [
  { value: "4,996", label: "Founders" },
  { value: "436.2K", label: "Tasks Executed" },
  { value: "$2.3M", label: "Value Created" },
];

const flywheelSteps = [
  "Viral content attracts founders organically",
  "Free-tier onboarding converts attention into users",
  "Product usage generates data that improves agents",
  "Better agents increase retention and expansion",
  "Happy users create more content, restarting the loop",
];

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const fadeUp = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] as const } } };

export default function DealTraction() {
  return (
    <div className="flex flex-col items-center text-center">
      <motion.p initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4 }}
        className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#DA4E24]">
        Traction
      </motion.p>

      <motion.h2 initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.08 }}
        className="mx-auto max-w-3xl font-[430] font-season text-[clamp(1.75rem,4vw,2.75rem)] text-white leading-[110%] tracking-[-0.02em]">
        Content-driven distribution engine and network effect.
      </motion.h2>

      {/* Stats row */}
      <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true }}
        className="mt-12 flex items-center justify-center gap-16">
        {stats.map((s) => (
          <motion.div key={s.label} variants={fadeUp}>
            <p className="font-season text-[clamp(1.5rem,3vw,2.25rem)] font-[430] tracking-[-0.02em] text-white">{s.value}</p>
            <p className="mt-1 text-[13px] font-season text-white/35">{s.label}</p>
          </motion.div>
        ))}
      </motion.div>

      {/* Flywheel */}
      <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-60px" }}
        className="mt-16 w-full max-w-xl text-left">
        <p className="mb-5 text-[11px] font-medium uppercase tracking-[0.15em] text-white/25 font-season">Distribution Flywheel</p>
        <div className="space-y-3">
          {flywheelSteps.map((step, i) => (
            <motion.div key={i} variants={fadeUp} className="flex items-start gap-4">
              <span className="mt-1 font-mono text-[11px] text-white/20">{String(i + 1).padStart(2, "0")}</span>
              <p className="text-[14px] font-season leading-relaxed text-white/60">{step}</p>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
