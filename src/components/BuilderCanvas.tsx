"use client";

import { useState, useCallback, useRef } from "react";
import { Image as ImageIcon, FileText, X } from "lucide-react";

interface BuilderCanvasProps {
  /** Self-contained HTML string to render in the iframe */
  code: string;
  /** Title of the deliverable */
  title: string;
  /** Callback to close/minimize the builder */
  onClose?: () => void;
}

/**
 * Live canvas builder using a plain iframe with srcdoc.
 * No Sandpack, no bundler — just self-contained HTML rendered directly.
 */
export default function BuilderCanvas({
  code,
  title,
  onClose,
}: BuilderCanvasProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [exporting, setExporting] = useState(false);

  // Export as PNG
  const exportPng = useCallback(async () => {
    setExporting(true);
    try {
      const iframe = iframeRef.current;
      if (!iframe) return;
      const html2canvas = (await import("html2canvas")).default;
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc?.body) return;

      const canvas = await html2canvas(iframeDoc.body, {
        backgroundColor: "#0a0a0a",
        scale: 2,
        useCORS: true,
      });

      const link = document.createElement("a");
      link.download = `${title.replace(/\s+/g, "-").toLowerCase()}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (err) {
      console.error("[BuilderCanvas] PNG export failed:", err);
    } finally {
      setExporting(false);
    }
  }, [title]);

  // Export as PDF
  const exportPdf = useCallback(async () => {
    setExporting(true);
    try {
      const iframe = iframeRef.current;
      if (!iframe) return;
      const html2canvas = (await import("html2canvas")).default;
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc?.body) return;

      const canvas = await html2canvas(iframeDoc.body, {
        backgroundColor: "#0a0a0a",
        scale: 2,
        useCORS: true,
      });

      const imgData = canvas.toDataURL("image/png");
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({
        orientation: canvas.width > canvas.height ? "landscape" : "portrait",
        unit: "px",
        format: [canvas.width, canvas.height],
      });
      pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);
      pdf.save(`${title.replace(/\s+/g, "-").toLowerCase()}.pdf`);
    } catch (err) {
      console.error("[BuilderCanvas] PDF export failed:", err);
    } finally {
      setExporting(false);
    }
  }, [title]);

  return (
    <div className="flex flex-col h-full bg-[#111]">
      {/* ─── Top bar: title + export buttons ─── */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[rgba(255,255,255,0.06)]">
        <h3 className="text-xs font-medium text-white truncate flex-1">{title}</h3>
        <button
          onClick={exportPng}
          disabled={exporting}
          className="flex items-center gap-1 px-2 py-1 text-[10px] text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] rounded-md transition-colors disabled:opacity-40"
          title="Export as PNG"
        >
          <ImageIcon className="w-3 h-3" />
          PNG
        </button>
        <button
          onClick={exportPdf}
          disabled={exporting}
          className="flex items-center gap-1 px-2 py-1 text-[10px] text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] rounded-md transition-colors disabled:opacity-40"
          title="Export as PDF"
        >
          <FileText className="w-3 h-3" />
          PDF
        </button>
        {onClose && (
          <button
            onClick={onClose}
            className="p-1 text-[rgba(255,255,255,0.3)] hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* ─── iframe preview ─── */}
      <div className="flex-1 overflow-hidden">
        <iframe
          ref={iframeRef}
          srcDoc={code}
          sandbox="allow-scripts"
          style={{ width: "100%", height: "100%", border: "none", background: "#0a0a0a" }}
          title={title}
        />
      </div>
    </div>
  );
}
