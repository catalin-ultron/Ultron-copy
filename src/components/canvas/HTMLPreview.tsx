"use client";

import { useState, useRef } from "react";
import { ExternalLink, Copy, Check, ZoomIn, ZoomOut, Monitor } from "lucide-react";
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
    <div className="space-y-0 rounded-2xl border border-white/[0.06] overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-gradient-to-r from-white/[0.03] to-transparent border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          {/* Traffic lights */}
          <div className="flex items-center gap-1.5 mr-2">
            <div className="w-2.5 h-2.5 rounded-full bg-[#FF5F57]" />
            <div className="w-2.5 h-2.5 rounded-full bg-[#FEBC2E]" />
            <div className="w-2.5 h-2.5 rounded-full bg-[#28C840]" />
          </div>
          {title && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/[0.03] border border-white/[0.04]">
              <Monitor className="w-3 h-3 text-white/25" />
              <span className="text-[10px] font-medium text-white/40">{title}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setZoom(Math.max(50, zoom - 25))}
            className={cn("p-2 rounded-lg hover:bg-white/[0.06] text-white/25 hover:text-white/60 transition-colors")}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] text-white/20 font-mono w-8 text-center tabular-nums">{zoom}%</span>
          <button
            onClick={() => setZoom(Math.min(150, zoom + 25))}
            className="p-2 rounded-lg hover:bg-white/[0.06] text-white/25 hover:text-white/60 transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-white/[0.06] mx-2" />

          <button
            onClick={handleCopy}
            className="p-2 rounded-lg hover:bg-white/[0.06] text-white/25 hover:text-white/60 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={handleOpenTab}
            className="p-2 rounded-lg hover:bg-white/[0.06] text-white/25 hover:text-white/60 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Preview */}
      <div className="bg-white" style={{ height: 420 }}>
        <iframe
          ref={iframeRef}
          srcDoc={html}
          sandbox="allow-scripts"
          className="w-full h-full border-0"
          style={{
            transform: `scale(${zoom / 100})`,
            transformOrigin: "top left",
            width: `${10000 / zoom}%`,
            height: `${10000 / zoom}%`,
          }}
          title={title || "HTML Preview"}
        />
      </div>
    </div>
  );
}
