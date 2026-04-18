"use client";

import React from "react";
import { motion } from "framer-motion";

const fundingAreas = [
  { title: "Distribution", desc: "Expand the content engine, account network, and traffic systems that drive top-of-funnel growth" },
  { title: "Product", desc: "Improve core product quality, add more use cases, and strengthen the execution layer across GTM and operations" },
  { title: "Capacity", desc: "Support engineering, product iteration, and the systems required to handle increased usage and customer demand" },
];

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.1 } } };
const fadeUp = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] as const } } };

export default function DealCTA() {
  return (
    <div className="flex flex-col items-center text-center">
      <motion.p initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4 }}
        className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#DA4E24]">
        The Ask
      </motion.p>

      <motion.h2 initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.08 }}
        className="mx-auto max-w-3xl font-[430] font-season text-[clamp(1.75rem,4vw,2.75rem)] text-white leading-[110%] tracking-[-0.02em]">
        Raising $1.5M at a $7M pre-money valuation.
      </motion.h2>

      <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-60px" }}
        className="mt-14 grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
        {fundingAreas.map((area) => (
          <motion.div key={area.title} variants={fadeUp}
            className="rounded-xl border border-white/[0.06] bg-white/[0.015] p-6 text-left transition-colors hover:bg-white/[0.03]">
            <h3 className="text-[14px] font-season font-medium text-white/80">{area.title}</h3>
            <p className="mt-3 text-[13px] font-season leading-relaxed text-white/35">{area.desc}</p>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}
