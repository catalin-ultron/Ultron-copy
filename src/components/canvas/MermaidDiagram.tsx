"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { text, surface, brand } from "./shared/tokens";
import InsightsSection from "./shared/InsightsSection";

interface MermaidDiagramProps {
  title?: string;
  code: string;
  insights?: string[];
  recommendations?: string[];
}

export default function MermaidDiagram({ title, code, insights, recommendations }: MermaidDiagramProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function render() {
      if (!containerRef.current || !code) return;

      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          theme: "dark",
          darkMode: true,
          themeVariables: {
            primaryColor: "#DA4E24",
            primaryTextColor: "rgba(255,255,255,0.9)",
            primaryBorderColor: "rgba(255,255,255,0.12)",
            lineColor: "rgba(255,255,255,0.25)",
            secondaryColor: "rgba(255,255,255,0.04)",
            tertiaryColor: "rgba(255,255,255,0.02)",
            background: "transparent",
            mainBkg: "rgba(255,255,255,0.04)",
            nodeBorder: "rgba(255,255,255,0.12)",
            clusterBkg: "rgba(255,255,255,0.02)",
            clusterBorder: "rgba(255,255,255,0.08)",
            titleColor: "rgba(255,255,255,0.9)",
            edgeLabelBackground: "rgba(0,0,0,0.6)",
            nodeTextColor: "rgba(255,255,255,0.85)",
            actorTextColor: "rgba(255,255,255,0.85)",
            actorBorder: "rgba(255,255,255,0.12)",
            actorBkg: "rgba(255,255,255,0.04)",
            signalColor: "rgba(255,255,255,0.7)",
            labelBoxBkgColor: "rgba(255,255,255,0.04)",
            labelBoxBorderColor: "rgba(255,255,255,0.08)",
            labelTextColor: "rgba(255,255,255,0.7)",
            loopTextColor: "rgba(255,255,255,0.6)",
            noteBkgColor: "rgba(218,78,36,0.08)",
            noteBorderColor: "rgba(218,78,36,0.2)",
            noteTextColor: "rgba(255,255,255,0.8)",
            sectionBkgColor: "rgba(255,255,255,0.03)",
            altSectionBkgColor: "rgba(255,255,255,0.01)",
            taskBkgColor: "#DA4E24",
            taskTextColor: "rgba(255,255,255,0.95)",
            activeTaskBkgColor: "#DA4E24",
            doneTaskBkgColor: "rgba(52,211,153,0.3)",
            critBkgColor: "rgba(248,113,113,0.3)",
            todayLineColor: "#DA4E24",
            fontFamily: "IBM Plex Sans, sans-serif",
            fontSize: "12px",
          },
          flowchart: { curve: "basis", padding: 16 },
          sequence: { actorMargin: 60, messageMargin: 40 },
          gantt: { barHeight: 24, barGap: 6, fontSize: 11 },
        });

        const id = `mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const { svg } = await mermaid.render(id, code.trim());

        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = svg;
          // Style the SVG to be responsive
          const svgEl = containerRef.current.querySelector("svg");
          if (svgEl) {
            svgEl.style.maxWidth = "100%";
            svgEl.style.height = "auto";
            svgEl.removeAttribute("height");
          }
          setRendered(true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to render diagram");
        }
      }
    }

    render();
    return () => { cancelled = true; };
  }, [code]);

  return (
    <div className="space-y-5">
      {title && (
        <div className="flex items-center gap-2.5">
          <div className={`h-4 w-0.5 rounded-full ${brand.dot}`} />
          <h3 className={text.title}>{title}</h3>
        </div>
      )}

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: rendered ? 1 : 0.3 }}
        transition={{ duration: 0.4 }}
        className={`rounded-xl border ${surface.normal.border} ${surface.normal.bg} p-5 overflow-x-auto`}
      >
        {error ? (
          <div className="flex flex-col items-center justify-center py-8 gap-2">
            <p className="text-xs text-red-400/70">Diagram rendering failed</p>
            <pre className="text-[10px] text-white/30 max-w-md overflow-x-auto">{error}</pre>
          </div>
        ) : (
          <div
            ref={containerRef}
            className="flex items-center justify-center min-h-[80px] [&_svg]:max-w-full"
          />
        )}
      </motion.div>

      <InsightsSection insights={insights || []} recommendations={recommendations || []} />
    </div>
  );
}
