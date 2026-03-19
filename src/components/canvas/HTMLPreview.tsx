"use client";

import { useState, useRef } from "react";
import { ExternalLink, Copy, Check, ZoomIn, ZoomOut } from "lucide-react";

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
    <div className="space-y-2">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-white/[0.06] bg-white/[0.02]">
        <div className="flex items-center gap-2">
          {title && <span className="text-xs font-medium text-white/60">{title}</span>}
          <span className="text-[10px] text-white/20 font-mono">{zoom}%</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setZoom(Math.max(50, zoom - 25))}
            className="p-1.5 rounded hover:bg-white/[0.06] text-white/30 hover:text-white transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setZoom(Math.min(150, zoom + 25))}
            className="p-1.5 rounded hover:bg-white/[0.06] text-white/30 hover:text-white transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-white/[0.06] mx-1" />
          <button
            onClick={handleCopy}
            className="p-1.5 rounded hover:bg-white/[0.06] text-white/30 hover:text-white transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#34C759]" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={handleOpenTab}
            className="p-1.5 rounded hover:bg-white/[0.06] text-white/30 hover:text-white transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Preview */}
      <div className="rounded-xl border border-white/[0.06] overflow-hidden bg-white" style={{ height: 400 }}>
        <iframe
          ref={iframeRef}
          srcDoc={html}
          sandbox="allow-scripts"
          className="w-full h-full border-0"
          style={{ transform: `scale(${zoom / 100})`, transformOrigin: "top left", width: `${10000 / zoom}%`, height: `${10000 / zoom}%` }}
          title={title || "HTML Preview"}
        />
      </div>
    </div>
  );
}
