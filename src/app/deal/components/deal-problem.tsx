"use client";

import React from "react";
import { motion } from "framer-motion";

const tasks = [
  ["Find prospects", "Enrich contacts", "Personalize outreach", "Send follow-ups", "Update pipelines"],
  ["Generate content ideas", "Draft posts", "Repurpose winners", "Write captions", "Track performance"],
  ["Build workflows", "Connect tools", "Route tasks", "Generate reports", "Fix broken steps"],
];

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.04 } } };
const item = { hidden: { opacity: 0, x: -8 }, show: { opacity: 1, x: 0, transition: { duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] as const } } };

export default function DealProblem() {
  return (
    <div className="flex flex-col items-center text-center">
      <motion.p initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4 }}
        className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#DA4E24]">
        The Problem
      </motion.p>

      <motion.h2 initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.08 }}
        className="mx-auto max-w-3xl font-[430] font-season text-[clamp(1.75rem,4vw,2.75rem)] text-white leading-[110%] tracking-[-0.02em]">
        Most growing businesses are buried in work humans shouldn&apos;t do anymore.
      </motion.h2>

      <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-60px" }}
        className="mt-14 grid w-full max-w-3xl grid-cols-1 gap-x-12 gap-y-2.5 text-left sm:grid-cols-3">
        {tasks.map((col, ci) => (
          <div key={ci} className="space-y-2.5">
            {col.map((task) => (
              <motion.div key={task} variants={item} className="flex items-center gap-3">
                <span className="h-1 w-1 shrink-0 rounded-full bg-white/20" />
                <span className="text-[14px] font-season text-white/40 line-through decoration-white/15">{task}</span>
              </motion.div>
            ))}
          </div>
        ))}
      </motion.div>

      <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.6, duration: 0.5 }}
        className="mt-12 font-season text-[15px] text-white/35">
        Founders can delegate 90% of it to Ultron within 24 hours.
      </motion.p>
    </div>
  );
}
