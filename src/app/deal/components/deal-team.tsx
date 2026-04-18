"use client";

import React from "react";
import { motion } from "framer-motion";
import { team } from "../data/deal-data";

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.1 } } };
const fadeUp = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] as const } } };

export default function DealTeam() {
  return (
    <div className="flex flex-col items-center text-center">
      <motion.p initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4 }}
        className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#DA4E24]">
        Team
      </motion.p>

      <motion.h2 initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.08 }}
        className="mx-auto max-w-3xl font-[430] font-season text-[clamp(1.75rem,4vw,2.75rem)] text-white leading-[110%] tracking-[-0.02em]">
        Who&apos;s building this
      </motion.h2>

      <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-60px" }}
        className="mt-14 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
        {team.map((member) => (
          <motion.div key={member.name} variants={fadeUp}
            className="rounded-xl border border-white/[0.06] bg-white/[0.015] p-6 text-left transition-colors hover:bg-white/[0.03]">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] font-season text-[13px] text-white/40">
                {member.name.charAt(0)}
              </div>
              <div>
                <p className="text-[14px] font-season font-medium text-white/80">{member.name}</p>
                <p className="text-[12px] font-season text-white/30">{member.role}</p>
              </div>
            </div>
            <p className="text-[13px] font-season leading-relaxed text-white/40">{member.bio}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {member.highlights.map((h) => (
                <span key={h} className="rounded-md border border-white/[0.06] bg-white/[0.03] px-2.5 py-1 font-season text-[11px] text-white/35">
                  {h}
                </span>
              ))}
            </div>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}
