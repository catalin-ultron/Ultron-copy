"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

const shifts = [
  { old: "Work moves between people", now: "Work is handled by specialized agents" },
  { old: "Scaling requires more headcount", now: "Scaling runs on parallel execution" },
  { old: "Knowledge is spread everywhere", now: "Knowledge becomes shared memory" },
  { old: "More tools create more confusion", now: "Tools are coordinated natively" },
  { old: "Output depends on incentives", now: "Output compounds exponentially" },
];

const matrixRows = [
  { dim: "Primary Mode", ultron: "Execution system", n8n: "Workflow builder", zapier: "Orchestration platform", gumloop: "No-code automation builder" },
  { dim: "Core User", ultron: "Founder-led GTM teams", n8n: "Technical operators", zapier: "Broad business teams", gumloop: "No-code AI operators" },
  { dim: "Product Shape", ultron: "Opinionated", n8n: "Modular", zapier: "Horizontal", gumloop: "Visual builder" },
  { dim: "Best Fit", ultron: "Output, distribution, and execution in one layer", n8n: "Deep workflow control", zapier: "Automating across many apps", gumloop: "Building AI workflows without code" },
];

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const fadeUp = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] as const } } };

export default function DealCompetitive() {
  const [showMatrix, setShowMatrix] = useState(false);

  return (
    <div className="flex flex-col items-center text-center">
      <motion.p initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4 }}
        className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#DA4E24]">
        Competition
      </motion.p>

      <motion.h2 initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.08 }}
        className="mx-auto max-w-3xl font-[430] font-season text-[clamp(1.75rem,4vw,2.75rem)] text-white leading-[110%] tracking-[-0.02em]">
        We are living through the final cycle of the corporate machine.
      </motion.h2>

      {/* Old → New — left-aligned table layout for proper alignment */}
      <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-60px" }}
        className="mt-14 w-full max-w-2xl">
        <div className="space-y-3">
          {shifts.map((s, i) => (
            <motion.div key={i} variants={fadeUp} className="grid grid-cols-[1fr_24px_1fr] items-center gap-3">
              <span className="text-right text-[14px] font-season text-white/35">{s.old}</span>
              <span className="flex justify-center">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="text-white/20">
                  <path d="M2.5 7h9M8.5 4l3 3-3 3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </span>
              <span className="text-left text-[14px] font-season text-white/80">{s.now}</span>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Toggle */}
      <motion.button
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ delay: 0.4 }}
        onClick={() => setShowMatrix(!showMatrix)}
        className="mt-10 font-season text-[13px] text-white/25 transition-colors hover:text-white/50"
      >
        {showMatrix ? "Close matrix" : "See competitive matrix"}{" "}
        <span className="inline-block transition-transform" style={{ transform: showMatrix ? "rotate(180deg)" : "none" }}>↓</span>
      </motion.button>

      <AnimatePresence>
        {showMatrix && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
            className="w-full overflow-hidden"
          >
            <div className="mx-auto mt-8 overflow-x-auto rounded-xl border border-white/[0.06]">
              <table className="w-full min-w-[640px] text-left text-[13px] font-season">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th className="px-5 py-4 text-[11px] font-medium uppercase tracking-[0.15em] text-white/20" />
                    <th className="px-5 py-4 text-[13px] font-medium text-white">Ultron</th>
                    <th className="px-5 py-4 text-[13px] font-[430] text-white/35">n8n</th>
                    <th className="px-5 py-4 text-[13px] font-[430] text-white/35">Zapier</th>
                    <th className="px-5 py-4 text-[13px] font-[430] text-white/35">Gumloop</th>
                  </tr>
                </thead>
                <tbody>
                  {matrixRows.map((row) => (
                    <tr key={row.dim} className="border-b border-white/[0.04] last:border-0">
                      <td className="px-5 py-4 text-[11px] font-medium uppercase tracking-[0.15em] text-white/20">{row.dim}</td>
                      <td className="px-5 py-4 text-white/80">{row.ultron}</td>
                      <td className="px-5 py-4 text-white/35">{row.n8n}</td>
                      <td className="px-5 py-4 text-white/35">{row.zapier}</td>
                      <td className="px-5 py-4 text-white/35">{row.gumloop}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
