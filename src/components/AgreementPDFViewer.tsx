"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import {
  ChevronLeft, ChevronRight, ZoomIn, ZoomOut,
  Download, Maximize2, Loader2, FileText,
} from "lucide-react";

// PDF.js worker — loaded from CDN to avoid webpack bundling issues
pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`;

interface AgreementPDFViewerProps {
  url: string;
  fileName?: string;
  className?: string;
  maxHeight?: string;
}

export default function AgreementPDFViewer({
  url,
  fileName,
  className = "",
  maxHeight = "50vh",
}: AgreementPDFViewerProps) {
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1.0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    observer.observe(el);
    setContainerWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  const onLoadSuccess = useCallback(({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    setLoading(false);
  }, []);

  const onLoadError = useCallback(() => {
    setError(true);
    setLoading(false);
  }, []);

  const prevPage = () => setPageNumber((p) => Math.max(1, p - 1));
  const nextPage = () => setPageNumber((p) => Math.min(numPages, p + 1));
  const zoomOut = () => setZoom((z) => Math.max(0.5, +(z - 0.2).toFixed(1)));
  const zoomIn = () => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(1)));

  const pageWidth =
    containerWidth > 40 ? (containerWidth - 40) * zoom : undefined;

  return (
    <div
      className={`rounded-xl border border-[rgba(255,255,255,0.08)] overflow-hidden ${className}`}
    >
      {/* ── Toolbar ── */}
      <div className="flex items-center justify-between px-3 py-2 bg-[rgba(255,255,255,0.03)] border-b border-[rgba(255,255,255,0.08)]">
        {/* Page navigation */}
        <div className="flex items-center gap-0.5">
          <button
            onClick={prevPage}
            disabled={pageNumber <= 1 || loading}
            className="p-1.5 rounded-md text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] disabled:opacity-20 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-[12px] text-[rgba(255,255,255,0.5)] min-w-[72px] text-center font-mono">
            {loading ? "..." : `${pageNumber} / ${numPages}`}
          </span>
          <button
            onClick={nextPage}
            disabled={pageNumber >= numPages || loading}
            className="p-1.5 rounded-md text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] disabled:opacity-20 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Zoom + actions */}
        <div className="flex items-center gap-0.5">
          <button
            onClick={zoomOut}
            disabled={zoom <= 0.5}
            className="p-1.5 rounded-md text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] disabled:opacity-20 transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] text-[rgba(255,255,255,0.4)] min-w-[36px] text-center font-mono">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={zoomIn}
            disabled={zoom >= 3}
            className="p-1.5 rounded-md text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] disabled:opacity-20 transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-[rgba(255,255,255,0.08)] mx-1" />
          <a
            href={url}
            download={fileName || "document.pdf"}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 rounded-md text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-colors"
            title="Download"
          >
            <Download className="w-3.5 h-3.5" />
          </a>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 rounded-md text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-colors"
            title="Open in new tab"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* ── PDF Canvas ── */}
      <div
        ref={containerRef}
        className="overflow-auto flex justify-center bg-[#525659]"
        style={{ maxHeight }}
      >
        {loading && !error && (
          <div className="flex items-center justify-center py-20 w-full">
            <Loader2 className="w-6 h-6 text-[rgba(255,255,255,0.3)] animate-spin" />
          </div>
        )}
        {error ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 w-full">
            <FileText className="w-8 h-8 text-[rgba(255,255,255,0.15)]" />
            <p className="text-[12px] text-[rgba(255,255,255,0.3)]">
              Failed to load PDF
            </p>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[12px] text-[rgba(255,255,255,0.5)] hover:text-white underline transition-colors"
            >
              Open in new tab
            </a>
          </div>
        ) : (
          <Document
            file={url}
            onLoadSuccess={onLoadSuccess}
            onLoadError={onLoadError}
            loading=""
            className="py-4"
          >
            <Page
              pageNumber={pageNumber}
              width={pageWidth}
              renderTextLayer={false}
              renderAnnotationLayer={false}
              className="shadow-xl"
            />
          </Document>
        )}
      </div>
    </div>
  );
}
