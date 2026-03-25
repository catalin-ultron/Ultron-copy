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

/** Strip style directives, classDefs, and emojis from mermaid code so diagrams render clean */
function cleanMermaidCode(raw: string): string {
  return raw
    // Remove style lines:  style NodeName fill:#xxx,stroke:#xxx,...
    .replace(/^\s*style\s+\S+\s+.*$/gm, "")
    // Remove classDef lines
    .replace(/^\s*classDef\s+.*$/gm, "")
    // Remove class assignment lines: class NodeName className
    .replace(/^\s*class\s+\S+\s+\S+\s*$/gm, "")
    // Remove :::className from node definitions
    .replace(/:::\w+/g, "")
    // Strip emojis from node labels (inside brackets, parens, etc.)
    // eslint-disable-next-line no-misleading-character-class
    .replace(/(?:[\u2600-\u27BF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDD00-\uDDFF\uDE00-\uDEFF]|[\uFE00-\uFE0F]|\u200D|\u20E3)+/g, "")
    // Clean up double spaces left by emoji removal
    .replace(/  +/g, " ");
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
            primaryColor: "rgba(255,255,255,0.06)",
            primaryTextColor: "rgba(255,255,255,0.85)",
            primaryBorderColor: "rgba(255,255,255,0.10)",
            lineColor: "rgba(255,255,255,0.20)",
            secondaryColor: "rgba(255,255,255,0.04)",
            tertiaryColor: "rgba(255,255,255,0.02)",
            background: "transparent",
            mainBkg: "rgba(255,255,255,0.05)",
            nodeBorder: "rgba(255,255,255,0.10)",
            clusterBkg: "rgba(255,255,255,0.02)",
            clusterBorder: "rgba(255,255,255,0.08)",
            titleColor: "rgba(255,255,255,0.85)",
            edgeLabelBackground: "rgba(0,0,0,0.6)",
            nodeTextColor: "rgba(255,255,255,0.85)",
            actorTextColor: "rgba(255,255,255,0.85)",
            actorBorder: "rgba(255,255,255,0.10)",
            actorBkg: "rgba(255,255,255,0.05)",
            signalColor: "rgba(255,255,255,0.6)",
            labelBoxBkgColor: "rgba(255,255,255,0.04)",
            labelBoxBorderColor: "rgba(255,255,255,0.08)",
            labelTextColor: "rgba(255,255,255,0.6)",
            loopTextColor: "rgba(255,255,255,0.5)",
            noteBkgColor: "rgba(255,255,255,0.04)",
            noteBorderColor: "rgba(255,255,255,0.10)",
            noteTextColor: "rgba(255,255,255,0.7)",
            sectionBkgColor: "rgba(255,255,255,0.03)",
            altSectionBkgColor: "rgba(255,255,255,0.01)",
            taskBkgColor: "rgba(255,255,255,0.08)",
            taskTextColor: "rgba(255,255,255,0.85)",
            activeTaskBkgColor: "rgba(255,255,255,0.10)",
            doneTaskBkgColor: "rgba(255,255,255,0.06)",
            critBkgColor: "rgba(255,255,255,0.06)",
            todayLineColor: "rgba(255,255,255,0.20)",
            fontFamily: "IBM Plex Sans, sans-serif",
            fontSize: "12px",
          },
          flowchart: { curve: "basis", padding: 16 },
          sequence: { actorMargin: 60, messageMargin: 40 },
          gantt: { barHeight: 24, barGap: 6, fontSize: 11 },
        });

        const id = `mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const cleanCode = cleanMermaidCode(code.trim());
        const { svg } = await mermaid.render(id, cleanCode);

        if (!cancelled && containerRef.current) {
          // Mermaid.render() produces trusted SVG — use a parser to avoid raw innerHTML
          const parser = new DOMParser();
          const doc = parser.parseFromString(svg, "image/svg+xml");
          const svgNode = doc.documentElement;
          containerRef.current.replaceChildren(svgNode);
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
