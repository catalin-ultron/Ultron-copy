"use client";

import React, { useState, useRef, useCallback, useMemo } from "react";
import DocumentDetailModal from "@/components/DocumentDetailModal";
import {
  Upload, Search, FileText, Eye, Download, Trash2, MoreVertical,
  Loader2, Clock, CheckCircle2, AlertCircle, PenTool,
  FileCheck, FilePlus, Send, X, ExternalLink,
} from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────

type DocumentStatus = "draft" | "pending" | "signed" | "completed" | "expired";

interface BrainDocument {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  status: DocumentStatus;
  createdAt: string;
  updatedAt: string;
  signers?: { name: string; email: string; signed: boolean }[];
  url?: string;
}

interface BrainDocumentViewerProps {
  documents: BrainDocument[];
  onUpload: (files: File[]) => Promise<void>;
  onDelete?: (docId: string) => void;
  onView?: (doc: BrainDocument) => void;
  onUpdateDocument?: (doc: BrainDocument) => void;
  onSend?: (doc: BrainDocument) => void;
  onDocumentClick?: (doc: BrainDocument) => void;
  uploading?: boolean;
  className?: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function formatRelativeTime(date: string): string {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(date).toLocaleDateString();
}

const STATUS_CONFIG: Record<DocumentStatus, { label: string; icon: typeof Clock; color: string; bg: string }> = {
  draft: { label: "Draft", icon: FileText, color: "text-[rgba(255,255,255,0.5)]", bg: "bg-[rgba(255,255,255,0.06)]" },
  pending: { label: "Pending", icon: Clock, color: "text-amber-400", bg: "bg-amber-500/10" },
  signed: { label: "Signed", icon: PenTool, color: "text-blue-400", bg: "bg-blue-500/10" },
  completed: { label: "Completed", icon: CheckCircle2, color: "text-green-400", bg: "bg-green-500/10" },
  expired: { label: "Expired", icon: AlertCircle, color: "text-red-400", bg: "bg-red-500/10" },
};

type FilterStatus = "all" | DocumentStatus;

// ── Component ──────────────────────────────────────────────────────────────

export default function BrainDocumentViewer({
  documents,
  onUpload,
  onDelete,
  onView,
  onSend,
  onUpdateDocument,
  onDocumentClick,
  uploading = false,
  className = "",
}: BrainDocumentViewerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");
  const [contextMenu, setContextMenu] = useState<{ doc: BrainDocument; x: number; y: number } | null>(null);
  const [detailDoc, setDetailDoc] = useState<BrainDocument | null>(null);

  // ── Drag & Drop ─────────────────────────────────────────────────────
  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const files = Array.from(e.dataTransfer.files).filter(
        (f) => f.type === "application/pdf"
      );
      if (files.length > 0) onUpload(files);
    },
    [onUpload]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selected = Array.from(e.target.files || []);
      if (selected.length > 0) onUpload(selected);
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [onUpload]
  );

  // ── Filter ─────────────────────────────────────────────────────────
  const filteredDocs = useMemo(() => {
    let result = documents;
    if (filterStatus !== "all") {
      result = result.filter((d) => d.status === filterStatus);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (d) => d.title.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q)
      );
    }
    return result.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [documents, filterStatus, searchQuery]);

  // ── Status counts ──────────────────────────────────────────────────
  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: documents.length };
    for (const doc of documents) {
      counts[doc.status] = (counts[doc.status] || 0) + 1;
    }
    return counts;
  }, [documents]);

  return (
    <div className={`flex flex-col h-full ${className}`}>
      {/* Hidden file input (PDF only) */}
      <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileInput} accept="application/pdf" multiple />

      {/* ── Toolbar ── */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[rgba(255,255,255,0.07)] shrink-0">
        {/* Search */}
        <div className="relative flex-1 max-w-[240px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search documents..."
            className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg pl-8 pr-3 py-1.5 text-[11px] text-white placeholder:text-[rgba(255,255,255,0.3)] focus:outline-none focus:border-[rgba(255,255,255,0.15)]"
          />
        </div>

        {/* Status filter pills */}
        <div className="flex items-center gap-1 overflow-x-auto">
          {(["all", "draft", "pending", "signed", "completed"] as FilterStatus[]).map((status) => {
            const isActive = filterStatus === status;
            const config = status === "all" ? null : STATUS_CONFIG[status as DocumentStatus];
            return (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-medium transition-all whitespace-nowrap ${
                  isActive
                    ? "bg-[rgba(255,255,255,0.1)] text-white"
                    : "text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.04)]"
                }`}
              >
                {status === "all" ? "All" : config?.label}
                {(statusCounts[status] || 0) > 0 && (
                  <span className="text-[9px] tabular-nums text-[rgba(255,255,255,0.3)]">
                    {statusCounts[status]}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1" />

        {/* Upload button */}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium border border-[rgba(255,255,255,0.15)] text-white hover:bg-[rgba(255,255,255,0.07)] hover:border-[rgba(255,255,255,0.25)] transition-all disabled:opacity-50"
        >
          {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FilePlus className="w-3.5 h-3.5" />}
          {uploading ? "Uploading..." : "Upload PDF"}
        </button>
      </div>

      {/* ── Content ── */}
      <div
        className="flex-1 min-h-0 overflow-y-auto relative"
        onDrop={handleDrop}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={(e) => { e.preventDefault(); setDragOver(false); }}
      >
        {/* Drag overlay */}
        {dragOver && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-[rgba(59,130,246,0.08)] border-2 border-dashed border-blue-500/40 rounded-xl m-2 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-2 text-blue-400">
              <Upload className="w-8 h-8" />
              <p className="text-[13px] font-medium">Drop PDF documents here</p>
            </div>
          </div>
        )}

        {documents.length === 0 ? (
          /* ── Empty state — documenso-style three-card layout ── */
          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center h-full gap-4 cursor-pointer group p-8"
          >
            <div className="flex items-center gap-6">
              {/* Left card */}
              <div className="w-16 h-20 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] -rotate-[22deg] flex flex-col items-center justify-center gap-1.5 group-hover:border-[rgba(255,255,255,0.15)] transition-all">
                <FileText className="w-5 h-5 text-[rgba(255,255,255,0.15)]" />
                <div className="w-7 h-0.5 rounded-full bg-[rgba(255,255,255,0.08)]" />
              </div>
              {/* Center card */}
              <div className="w-20 h-24 rounded-xl border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] flex items-center justify-center z-10 group-hover:border-blue-500/30 group-hover:bg-[rgba(59,130,246,0.05)] transition-all">
                <FilePlus className="w-7 h-7 text-[rgba(255,255,255,0.25)] group-hover:text-blue-400 transition-colors" />
              </div>
              {/* Right card */}
              <div className="w-16 h-20 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] rotate-[22deg] flex flex-col items-center justify-center gap-1.5 group-hover:border-[rgba(255,255,255,0.15)] transition-all">
                <PenTool className="w-5 h-5 text-[rgba(255,255,255,0.15)]" />
                <div className="w-7 h-0.5 rounded-full bg-[rgba(255,255,255,0.08)]" />
              </div>
            </div>

            <div className="text-center">
              <p className="text-[13px] text-white font-medium mb-1">Upload documents to Brain</p>
              <p className="text-[11px] text-[rgba(255,255,255,0.4)]">
                Drag & drop PDF files · View, sign, and manage documents
              </p>
            </div>
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 gap-2 text-[rgba(255,255,255,0.3)]">
            <Search className="w-5 h-5" />
            <p className="text-[12px]">No documents match your search</p>
          </div>
        ) : (
          /* ── Document list ── */
          <div className="p-2 flex flex-col gap-1">
            {filteredDocs.map((doc) => {
              const statusCfg = STATUS_CONFIG[doc.status];
              const StatusIcon = statusCfg.icon;
              const signedCount = doc.signers?.filter((s) => s.signed).length || 0;
              const totalSigners = doc.signers?.length || 0;

              return (
                <div
                  key={doc.id}
                  onClick={() => { if (onDocumentClick) { onDocumentClick(doc); } else { setDetailDoc(doc); } onView?.(doc); }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({ doc, x: e.clientX, y: e.clientY });
                  }}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[rgba(255,255,255,0.04)] cursor-pointer transition-all group border border-transparent hover:border-[rgba(255,255,255,0.06)]"
                >
                  {/* File icon */}
                  <div className="w-9 h-9 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-[rgba(255,255,255,0.35)]" />
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <p className="text-[13px] text-white font-medium truncate">{doc.title}</p>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[rgba(255,255,255,0.35)]">
                      <span>{doc.fileName}</span>
                      <span>·</span>
                      <span>{formatFileSize(doc.fileSize)}</span>
                      <span>·</span>
                      <span>{formatRelativeTime(doc.updatedAt)}</span>
                    </div>
                  </div>

                  {/* Signers progress */}
                  {totalSigners > 0 && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="flex -space-x-1.5">
                        {doc.signers!.slice(0, 3).map((signer, i) => (
                          <div
                            key={i}
                            className={`w-5 h-5 rounded-full border-2 border-[#141414] flex items-center justify-center text-[8px] font-bold ${
                              signer.signed
                                ? "bg-green-500/20 text-green-400"
                                : "bg-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.4)]"
                            }`}
                            title={`${signer.name} (${signer.signed ? "signed" : "pending"})`}
                          >
                            {signer.name.charAt(0).toUpperCase()}
                          </div>
                        ))}
                      </div>
                      <span className="text-[10px] text-[rgba(255,255,255,0.35)] tabular-nums">
                        {signedCount}/{totalSigners}
                      </span>
                    </div>
                  )}

                  {/* Status badge */}
                  <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${statusCfg.bg} ${statusCfg.color}`}>
                    <StatusIcon className="w-3 h-3" />
                    {statusCfg.label}
                  </div>

                  {/* Actions */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setContextMenu({ doc, x: e.clientX, y: e.clientY });
                    }}
                    className="w-7 h-7 flex items-center justify-center shrink-0 rounded-md opacity-0 group-hover:opacity-100 hover:bg-[rgba(255,255,255,0.08)] transition-all"
                  >
                    <MoreVertical className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Context Menu ── */}
      {contextMenu && (
        <>
          <div className="fixed inset-0 z-[100]" onClick={() => setContextMenu(null)} />
          <div
            className="fixed z-[101] w-44 bg-[#1e1e1e] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-2xl py-1.5 overflow-hidden"
            style={{ left: Math.min(contextMenu.x, (typeof window !== "undefined" ? window.innerWidth : 1000) - 200), top: Math.min(contextMenu.y, (typeof window !== "undefined" ? window.innerHeight : 800) - 200) }}
          >
            <button
              onClick={() => { if (onDocumentClick) { onDocumentClick(contextMenu.doc); } else { setDetailDoc(contextMenu.doc); } onView?.(contextMenu.doc); setContextMenu(null); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] text-[rgba(255,255,255,0.7)] hover:text-white hover:bg-[rgba(255,255,255,0.05)] transition-all"
            >
              <Eye className="w-3.5 h-3.5" /> View
            </button>
            {contextMenu.doc.status === "draft" && (
              <button
                onClick={() => { onSend?.(contextMenu.doc); setContextMenu(null); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] text-[rgba(255,255,255,0.7)] hover:text-white hover:bg-[rgba(255,255,255,0.05)] transition-all"
              >
                <Send className="w-3.5 h-3.5" /> Send for Signing
              </button>
            )}
            <div className="my-1 border-t border-[rgba(255,255,255,0.06)]" />
            <button
              onClick={() => { onDelete?.(contextMenu.doc.id); setContextMenu(null); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] text-red-400 hover:text-red-300 hover:bg-[rgba(255,0,0,0.05)] transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </>
      )}

      {/* ── Document Detail Modal ── */}
      {!onDocumentClick && detailDoc && (
        <DocumentDetailModal
          document={detailDoc}
          open={!!detailDoc}
          onClose={() => setDetailDoc(null)}
          onUpdateDocument={(updated) => {
            setDetailDoc(updated);
            onUpdateDocument?.(updated);
          }}
        />
      )}

      {/* ── Footer ── */}
      <div className="flex items-center justify-between px-4 py-2 border-t border-[rgba(255,255,255,0.07)] shrink-0">
        <span className="text-[10px] text-[rgba(255,255,255,0.25)]">
          {documents.length} document{documents.length !== 1 ? "s" : ""}
        </span>
      </div>
    </div>
  );
}
