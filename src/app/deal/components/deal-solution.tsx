"use client";

import React from "react";
import { motion } from "framer-motion";

const agents = [
  { name: "Research", desc: "Scans public data, news, and firmographics to build deep prospect profiles automatically." },
  { name: "Enrichment", desc: "Cross-references Apollo, HubSpot, and internal data to score and qualify every lead." },
  { name: "Outreach", desc: "Generates personalized sequences and follows up based on engagement signals." },
  { name: "Content", desc: "Creates targeted posts and lead magnets that feed the viral distribution loop." },
  { name: "Operations", desc: "Orchestrates workflows, routes tasks between agents, and keeps everything running." },
];

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const fadeUp = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] as const } } };

export default function DealSolution() {
  return (
    <div className="flex flex-col items-center text-center">
      <motion.p initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4 }}
        className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#DA4E24]">
        The Solution
      </motion.p>

      <motion.h2 initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.08 }}
        className="mx-auto max-w-3xl font-[430] font-season text-[clamp(1.75rem,4vw,2.75rem)] text-white leading-[110%] tracking-[-0.02em]">
        Built for companies that want to scale results, not headcount.
      </motion.h2>

      <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-60px" }}
        className="mt-14 w-full space-y-3 text-left">
        {agents.map((agent, i) => (
          <motion.div key={agent.name} variants={fadeUp}
            className="flex items-start gap-5 rounded-xl border border-white/[0.06] bg-white/[0.015] px-6 py-5 transition-colors hover:bg-white/[0.03]">
            <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/[0.06] font-mono text-[11px] text-white/40">
              {String(i + 1).padStart(2, "0")}
            </span>
            <div>
              <h3 className="text-[15px] font-season font-medium text-white/90">{agent.name}</h3>
              <p className="mt-1.5 text-[13px] font-season leading-relaxed text-white/40">{agent.desc}</p>
            </div>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}
