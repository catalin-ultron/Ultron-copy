"use client";

import { useState, useRef } from "react";
import { motion } from "framer-motion";
import {
  ExternalLink,
  Copy,
  Check,
  ZoomIn,
  ZoomOut,
  Monitor,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface HTMLPreviewProps {
  html: string;
  title?: string;
}

export default function HTMLPreview({ html, title }: HTMLPreviewProps) {
  const [zoom, setZoom] = useState(100);
  const [copied, setCopied] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(html);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenTab = () => {
    const win = window.open("", "_blank");
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] }}
      className="rounded-2xl border border-white/[0.06] overflow-hidden"
    >
      {/* Browser chrome toolbar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-gradient-to-r from-white/[0.04] to-white/[0.01] border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          {/* Traffic light dots */}
          <div className="flex items-center gap-1.5 mr-2">
            <div className="w-2.5 h-2.5 rounded-full bg-[#FF5F57]" />
            <div className="w-2.5 h-2.5 rounded-full bg-[#FEBC2E]" />
            <div className="w-2.5 h-2.5 rounded-full bg-[#28C840]" />
          </div>

          {/* Title bar */}
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/[0.03] border border-white/[0.05]">
            <Monitor className="w-3 h-3 text-white/25" />
            <span className="text-[10px] font-medium text-white/40">
              {title || "Preview"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-0.5">
          {/* Zoom controls */}
          <button
            onClick={() => setZoom((z) => Math.max(50, z - 25))}
            disabled={zoom <= 50}
            className={cn(
              "p-2 rounded-lg transition-colors",
              zoom <= 50
                ? "text-white/10 cursor-not-allowed"
                : "text-white/25 hover:text-white/60 hover:bg-white/[0.06]"
            )}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] text-white/25 font-mono w-9 text-center tabular-nums select-none">
            {zoom}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(150, z + 25))}
            disabled={zoom >= 150}
            className={cn(
              "p-2 rounded-lg transition-colors",
              zoom >= 150
                ? "text-white/10 cursor-not-allowed"
                : "text-white/25 hover:text-white/60 hover:bg-white/[0.06]"
            )}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-white/[0.06] mx-2" />

          {/* Copy button */}
          <button
            onClick={handleCopy}
            className="p-2 rounded-lg hover:bg-white/[0.06] text-white/25 hover:text-white/60 transition-colors"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Open in new tab */}
          <button
            onClick={handleOpenTab}
            className="p-2 rounded-lg hover:bg-white/[0.06] text-white/25 hover:text-white/60 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Preview area */}
      <div className="bg-white" style={{ height: 420, overflow: "hidden" }}>
        <iframe
          ref={iframeRef}
          srcDoc={html}
          sandbox="allow-scripts"
          className="border-0"
          style={{
            transform: `scale(${zoom / 100})`,
            transformOrigin: "top left",
            width: `${10000 / zoom}%`,
            height: `${10000 / zoom}%`,
          }}
          title={title || "HTML Preview"}
        />
      </div>
    </motion.div>
  );
}
