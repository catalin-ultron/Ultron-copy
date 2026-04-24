"use client";

import React, { Suspense, useCallback, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Image as ImageIcon, FileText, Check, Upload } from "lucide-react";
import SwarmCarousel, { type SwarmCarouselPayload } from "@/components/canvas/SwarmCarousel";

// ---------------------------------------------------------------------------
// Error boundary – catches render crashes in canvas components
// ---------------------------------------------------------------------------

class CanvasErrorBoundary extends React.Component<
  { type: string; children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { type: string; children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
          <p className="text-xs text-white/30">
            Failed to render <span className="font-mono text-white/50">{this.props.type}</span>
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

// ---------------------------------------------------------------------------
// Dynamic registry – every canvas type maps to a lazy-loaded component.
// SSR is disabled so heavy visualisations don't bloat the initial payload.
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const registry: Record<string, React.ComponentType<any>> = {
  comparison_table: dynamic(() => import("./ComparisonTable"), { ssr: false }),
  kanban: dynamic(() => import("./KanbanBoard"), { ssr: false }),
  score_card: dynamic(() => import("./ScoreCard"), { ssr: false }),
  content_calendar: dynamic(() => import("./ContentCalendar"), { ssr: false }),
  sequence: dynamic(() => import("./SequenceBuilder"), { ssr: false }),
  email_sequence: dynamic(() => import("./SequenceBuilder"), { ssr: false }),
  pricing_cards: dynamic(() => import("./PricingCards"), { ssr: false }),
  chart: dynamic(() => import("./Chart"), { ssr: false }),
  timeline: dynamic(() => import("./Timeline"), { ssr: false }),
  funnel: dynamic(() => import("./FunnelChart"), { ssr: false }),
  matrix: dynamic(() => import("./Matrix"), { ssr: false }),
  checklist: dynamic(() => import("./Checklist"), { ssr: false }),
  decision_tree: dynamic(() => import("./DecisionTree"), { ssr: false }),
  swot_grid: dynamic(() => import("./SwotGrid"), { ssr: false }),
  radar_chart: dynamic(() => import("./RadarChart"), { ssr: false }),
  carousel: dynamic(() => import("./Carousel"), { ssr: false }),
  metrics_dashboard: dynamic(() => import("./MetricsDashboard"), { ssr: false }),
  text_cards: dynamic(() => import("./TextCards"), { ssr: false }),
  data_table: dynamic(() => import("./DataTable"), { ssr: false }),
  structured_doc: dynamic(() => import("./StructuredDoc"), { ssr: false }),
  positioning_map: dynamic(() => import("./PositioningMap"), { ssr: false }),
  infographic: dynamic(() => import("./Infographic"), { ssr: false }),
  roi_calculator: dynamic(() => import("./RoiCalculator"), { ssr: false }),
  mermaid: dynamic(() => import("./MermaidDiagram"), { ssr: false }),
  prospect_audit: dynamic(() => import("./ProspectAudit"), { ssr: false }),
  lead_magnet: dynamic(() => import("./LeadMagnet"), { ssr: false }),
  sales_blueprint: dynamic(() => import("./SalesBlueprint"), { ssr: false }),
  post_call_blueprint: dynamic(() => import("./PostCallBlueprint"), { ssr: false }),
  // swarm_carousel: handled via inline adapter below — do NOT add dynamic() here
};

// ---------------------------------------------------------------------------
// Loading indicator – three softly pulsing dots
// ---------------------------------------------------------------------------

function LoadingDots() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="flex items-center gap-1.5">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="block h-1.5 w-1.5 rounded-full bg-white/30"
            animate={{ opacity: [0.2, 0.7, 0.2], scale: [0.85, 1.15, 0.85] }}
            transition={{
              duration: 1.4,
              repeat: Infinity,
              ease: "easeInOut",
              delay: i * 0.18,
            }}
          />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Unknown-type fallback
// ---------------------------------------------------------------------------

function UnknownBlock({ type }: { type: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <span className="inline-block rounded-full border border-amber-500/20 bg-amber-500/[0.06] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
        {type}
      </span>
      <p className="text-sm text-white/40">
        This component type is not available yet.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Export toolbar – PNG & PDF download
// ---------------------------------------------------------------------------

function ExportToolbar({
  containerRef,
  type,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  type: string;
}) {
  const [exporting, setExporting] = useState<"png" | "pdf" | "save" | null>(null);
  const [done, setDone] = useState<"png" | "pdf" | "save" | null>(null);

  const filename = type.replace(/_/g, "-");

  const capture = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return null;

    // Force all Framer Motion animations to their final state before capture.
    // Query ALL elements (not just [style]) because Framer Motion applies
    // styles via CSS-in-JS that may not have inline style attributes.
    const allElements = el.querySelectorAll("*");
    const savedStyles: { el: HTMLElement; style: string }[] = [];
    allElements.forEach((node) => {
      const htmlNode = node as HTMLElement;
      const computed = window.getComputedStyle(htmlNode);
      const hasHiddenOpacity = parseFloat(computed.opacity) < 1;
      const hasTransform = computed.transform && computed.transform !== "none";
      if (hasHiddenOpacity || hasTransform) {
        savedStyles.push({ el: htmlNode, style: htmlNode.getAttribute("style") || "" });
        if (hasHiddenOpacity) htmlNode.style.opacity = "1";
        if (hasTransform) htmlNode.style.transform = "none";
      }
    });

    const html2canvas = (await import("html2canvas")).default;
    const canvas = await html2canvas(el, {
      backgroundColor: "#0a0a0a",
      scale: 2,
      useCORS: true,
      logging: false,
      // Force a consistent desktop viewport so Tailwind responsive classes
      // (sm:grid-cols-2, sm:grid-cols-3) always render at the same breakpoint.
      windowWidth: 1280,
      windowHeight: el.scrollHeight + 200,
      // Ignore the toolbar itself so it doesn't appear in the export
      ignoreElements: (element: Element) => element.getAttribute("data-export-toolbar") === "true",
    });

    // Restore original inline styles
    savedStyles.forEach(({ el: node, style }) => {
      if (style) {
        node.setAttribute("style", style);
      } else {
        node.removeAttribute("style");
      }
    });

    return canvas;
  }, [containerRef]);

  const exportPng = useCallback(async () => {
    setExporting("png");
    try {
      const canvas = await capture();
      if (!canvas) return;
      const link = document.createElement("a");
      link.download = `${filename}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      setDone("png");
      setTimeout(() => setDone(null), 2000);
    } catch (err) {
      console.error("[CanvasBlock] PNG export failed:", err);
    } finally {
      setExporting(null);
    }
  }, [capture, filename]);

  const exportPdf = useCallback(async () => {
    setExporting("pdf");
    try {
      const canvas = await capture();
      if (!canvas) return;
      const imgData = canvas.toDataURL("image/png");
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({
        orientation: canvas.width > canvas.height ? "landscape" : "portrait",
        unit: "px",
        format: [canvas.width, canvas.height],
      });
      pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);
      pdf.save(`${filename}.pdf`);
      setDone("pdf");
      setTimeout(() => setDone(null), 2000);
    } catch (err) {
      console.error("[CanvasBlock] PDF export failed:", err);
    } finally {
      setExporting(null);
    }
  }, [capture, filename]);

  const saveToLibrary = useCallback(async () => {
    setExporting("save");
    try {
      const canvas = await capture();
      if (!canvas) return;

      // Convert to PDF blob
      const imgData = canvas.toDataURL("image/png");
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({
        orientation: canvas.width > canvas.height ? "landscape" : "portrait",
        unit: "px",
        format: [canvas.width, canvas.height],
      });
      pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);
      const pdfBlob = pdf.output("blob");

      // Upload to Supabase Storage
      const formData = new FormData();
      formData.append("file", pdfBlob, `${filename}.pdf`);
      formData.append("type", type);
      formData.append("filename", filename);

      const res = await fetch("/api/canvas-upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (data.ok) {
        setDone("save");
        setTimeout(() => setDone(null), 3000);
      } else {
        console.error("[CanvasBlock] Save to library failed:", data.error);
      }
    } catch (err) {
      console.error("[CanvasBlock] Save to library failed:", err);
    } finally {
      setExporting(null);
    }
  }, [capture, filename, type]);

  return (
    <div
      data-export-toolbar="true"
      className="absolute -top-1 right-0 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200 z-10"
    >
      <button
        onClick={exportPng}
        disabled={!!exporting}
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-medium text-white/50 hover:text-white bg-black/60 hover:bg-black/80 backdrop-blur-sm rounded-lg transition-all disabled:opacity-40 border border-white/[0.08] hover:border-white/[0.16]"
        title="Download as PNG"
      >
        {done === "png" ? <Check className="w-3 h-3 text-emerald-400" /> : <ImageIcon className="w-3 h-3" />}
        PNG
      </button>
      <button
        onClick={exportPdf}
        disabled={!!exporting}
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-medium text-white/50 hover:text-white bg-black/60 hover:bg-black/80 backdrop-blur-sm rounded-lg transition-all disabled:opacity-40 border border-white/[0.08] hover:border-white/[0.16]"
        title="Download as PDF"
      >
        {done === "pdf" ? <Check className="w-3 h-3 text-emerald-400" /> : <FileText className="w-3 h-3" />}
        PDF
      </button>
      <button
        onClick={saveToLibrary}
        disabled={!!exporting}
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-medium text-white/50 hover:text-white bg-black/60 hover:bg-black/80 backdrop-blur-sm rounded-lg transition-all disabled:opacity-40 border border-white/[0.08] hover:border-white/[0.16]"
        title="Save to library (attach to emails)"
      >
        {done === "save" ? <Check className="w-3 h-3 text-emerald-400" /> : <Upload className="w-3 h-3" />}
        {done === "save" ? "Saved" : "Save"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CanvasBlock – public API
// ---------------------------------------------------------------------------

export interface CanvasBlockProps {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: Record<string, any>;
  className?: string;
}

export default function CanvasBlock({ type, data, className }: CanvasBlockProps) {
  const Component = registry[type];
  const containerRef = useRef<HTMLDivElement>(null);

  // swarm_carousel renders via SwarmCarousel directly — no iframe, no export toolbar
  if (type === "swarm_carousel") {
    return (
      <div className={cn("relative", className)}>
        <SwarmCarousel artifact={data as unknown as SwarmCarouselPayload} />
      </div>
    );
  }

  return (
    <div className="group relative">
      {/* Export toolbar - outside the canvas, top-right */}
      {Component && <ExportToolbar containerRef={containerRef} type={type} />}

      <div
        ref={containerRef}
        className={cn(
          "relative overflow-hidden rounded-2xl border border-white/[0.06] bg-gradient-to-b from-white/[0.02] to-transparent p-6",
          className,
        )}
      >
        {Component ? (
          <CanvasErrorBoundary type={type}>
            <Suspense fallback={<LoadingDots />}>
              <Component {...data} />
            </Suspense>
          </CanvasErrorBoundary>
        ) : (
          <UnknownBlock type={type} />
        )}
      </div>
    </div>
  );
}
