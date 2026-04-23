"use client";

import React, { useState, useRef, useCallback, useMemo } from "react";
import {
  Upload, Search, FileText, FileSpreadsheet, FileImage, Film, Music,
  File, Trash2, Download, Eye, MoreVertical, Loader2,
  Grid3X3, List as ListIcon,
  FileCode, FileArchive,
} from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────

interface BrainFile {
  id: string;
  kind: "upload" | "carousel" | "caption" | "hook" | "video";
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
  url?: string;
  hook?: string;
  caption?: string;
  slideCount?: number;
  thumbnailUrl?: string;
  previewUrl?: string;
  swarmFormatId?: string;
}

interface BrainFileUploadProps {
  files: BrainFile[];
  onUpload: (files: File[]) => Promise<void>;
  onDelete?: (fileId: string) => void;
  onDownload?: (file: BrainFile) => void;
  onPreview?: (file: BrainFile) => void;
  uploading?: boolean;
  className?: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

const MIME_TYPE_LABELS: Record<string, string> = {
  "application/pdf": "PDF",
  "application/msword": "Word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
  "application/vnd.ms-excel": "Excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel",
  "application/vnd.ms-powerpoint": "PowerPoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PowerPoint",
  "application/json": "JSON",
  "text/csv": "CSV",
  "text/plain": "Text",
  "text/html": "HTML",
  "text/markdown": "Markdown",
};

function formatFileType(mimeType: string, filename: string): string {
  if (MIME_TYPE_LABELS[mimeType]) return MIME_TYPE_LABELS[mimeType];
  if (mimeType.startsWith("audio/")) return "Audio";
  if (mimeType.startsWith("video/")) return "Video";
  if (mimeType.startsWith("image/")) return "Image";
  const ext = filename.split(".").pop()?.toUpperCase();
  return ext || "File";
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function getFileIcon(type: string) {
  if (type.includes("pdf")) return FileText;
  if (type.includes("spreadsheet") || type.includes("excel") || type.includes("csv")) return FileSpreadsheet;
  if (type.startsWith("image/")) return FileImage;
  if (type.startsWith("video/")) return Film;
  if (type.startsWith("audio/")) return Music;
  if (type.includes("json") || type.includes("html") || type.includes("javascript") || type.includes("typescript")) return FileCode;
  if (type.includes("zip") || type.includes("tar") || type.includes("rar")) return FileArchive;
  if (type.includes("word") || type.includes("text") || type.includes("markdown")) return FileText;
  return File;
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

type SortField = "name" | "size" | "type" | "date";
type SortDir = "asc" | "desc";
type ViewStyle = "grid" | "list";

// ── Component ──────────────────────────────────────────────────────────────

export default function BrainFileUpload({
  files,
  onUpload,
  onDelete,
  onDownload,
  onPreview,
  uploading = false,
  className = "",
}: BrainFileUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<SortField>("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [viewStyle, setViewStyle] = useState<ViewStyle>("list");
  const [contextMenu, setContextMenu] = useState<{ file: BrainFile; x: number; y: number } | null>(null);

  // ── Drag & Drop ─────────────────────────────────────────────────────
  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const droppedFiles = Array.from(e.dataTransfer.files);
      if (droppedFiles.length > 0) onUpload(droppedFiles);
    },
    [onUpload]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
  }, []);

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selected = Array.from(e.target.files || []);
      if (selected.length > 0) onUpload(selected);
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [onUpload]
  );

  // ── Filter + Sort ──────────────────────────────────────────────────
  const filteredFiles = useMemo(() => {
    let result = files;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (f) => f.name.toLowerCase().includes(q) || formatFileType(f.type, f.name).toLowerCase().includes(q)
      );
    }
    result.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "name":
          cmp = a.name.localeCompare(b.name);
          break;
        case "size":
          cmp = a.size - b.size;
          break;
        case "type":
          cmp = formatFileType(a.type, a.name).localeCompare(formatFileType(b.type, b.name));
          break;
        case "date":
          cmp = new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime();
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return result;
  }, [files, searchQuery, sortField, sortDir]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  return (
    <div className={`flex flex-col h-full ${className}`}>
      {/* Hidden file input */}
      <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileInput} multiple />

      {/* ── Toolbar ── */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[rgba(255,255,255,0.07)] shrink-0">
        {/* Search */}
        <div className="relative flex-1 max-w-[240px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search files..."
            className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg pl-8 pr-3 py-1.5 text-[11px] text-white placeholder:text-[rgba(255,255,255,0.3)] focus:outline-none focus:border-[rgba(255,255,255,0.15)]"
          />
        </div>

        {/* View toggle */}
        <div className="flex items-center gap-0.5 bg-[rgba(255,255,255,0.04)] rounded-lg p-0.5">
          <button
            onClick={() => setViewStyle("list")}
            className={`p-1.5 rounded-md text-[11px] transition-all ${viewStyle === "list" ? "bg-[rgba(255,255,255,0.1)] text-white" : "text-[rgba(255,255,255,0.4)] hover:text-white"}`}
          >
            <ListIcon className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setViewStyle("grid")}
            className={`p-1.5 rounded-md text-[11px] transition-all ${viewStyle === "grid" ? "bg-[rgba(255,255,255,0.1)] text-white" : "text-[rgba(255,255,255,0.4)] hover:text-white"}`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1" />

        {/* Upload button */}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium border border-[rgba(255,255,255,0.15)] text-white hover:bg-[rgba(255,255,255,0.07)] hover:border-[rgba(255,255,255,0.25)] transition-all disabled:opacity-50"
        >
          {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
          {uploading ? "Uploading..." : "Upload"}
        </button>
      </div>

      {/* ── Drop Zone / Content ── */}
      <div
        className="flex-1 min-h-0 overflow-y-auto relative"
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        {/* Drag overlay */}
        {dragOver && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-[rgba(59,130,246,0.08)] border-2 border-dashed border-blue-500/40 rounded-xl m-2 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-2 text-blue-400">
              <Upload className="w-8 h-8" />
              <p className="text-[13px] font-medium">Drop files here</p>
              <p className="text-[11px] text-blue-400/60">PDF, Word, Excel, images, audio, video...</p>
            </div>
          </div>
        )}

        {files.length === 0 ? (
          /* Empty state with upload prompt */
          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center h-full gap-4 cursor-pointer group p-8"
          >
            <div className="flex items-center gap-6">
              {/* Left card */}
              <div className="w-16 h-20 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] -rotate-[12deg] flex flex-col items-center justify-center gap-1.5 group-hover:border-[rgba(255,255,255,0.15)] transition-all">
                <div className="w-8 h-0.5 rounded-full bg-[rgba(255,255,255,0.1)]" />
                <div className="w-6 h-0.5 rounded-full bg-[rgba(255,255,255,0.08)]" />
                <div className="w-7 h-0.5 rounded-full bg-[rgba(255,255,255,0.06)]" />
              </div>
              {/* Center card */}
              <div className="w-20 h-24 rounded-xl border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] flex items-center justify-center z-10 group-hover:border-blue-500/30 group-hover:bg-[rgba(59,130,246,0.05)] transition-all">
                <Upload className="w-6 h-6 text-[rgba(255,255,255,0.25)] group-hover:text-blue-400 transition-colors" />
              </div>
              {/* Right card */}
              <div className="w-16 h-20 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] rotate-[12deg] flex flex-col items-center justify-center gap-1.5 group-hover:border-[rgba(255,255,255,0.15)] transition-all">
                <div className="w-8 h-0.5 rounded-full bg-[rgba(255,255,255,0.1)]" />
                <div className="w-6 h-0.5 rounded-full bg-[rgba(255,255,255,0.08)]" />
                <div className="w-7 h-0.5 rounded-full bg-[rgba(255,255,255,0.06)]" />
              </div>
            </div>

            <div className="text-center">
              <p className="text-[13px] text-white font-medium mb-1">Upload files to Brain</p>
              <p className="text-[11px] text-[rgba(255,255,255,0.4)]">
                Drag & drop or click to browse · PDF, Word, Excel, images, audio, video
              </p>
            </div>
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 gap-2 text-[rgba(255,255,255,0.3)]">
            <Search className="w-5 h-5" />
            <p className="text-[12px]">No files match &quot;{searchQuery}&quot;</p>
          </div>
        ) : viewStyle === "list" ? (
          /* ── List View ── */
          <div className="p-2">
            {/* Column headers */}
            <div className="flex items-center gap-3 px-3 py-1.5 text-[10px] font-medium text-[rgba(255,255,255,0.35)] uppercase tracking-wider">
              <button onClick={() => toggleSort("name")} className="flex items-center gap-1 flex-1 min-w-0 hover:text-[rgba(255,255,255,0.6)] transition-colors">
                Name {sortField === "name" && (sortDir === "asc" ? "↑" : "↓")}
              </button>
              <button onClick={() => toggleSort("size")} className="flex items-center gap-1 w-16 shrink-0 hover:text-[rgba(255,255,255,0.6)] transition-colors">
                Size {sortField === "size" && (sortDir === "asc" ? "↑" : "↓")}
              </button>
              <button onClick={() => toggleSort("type")} className="flex items-center gap-1 w-16 shrink-0 hover:text-[rgba(255,255,255,0.6)] transition-colors">
                Type {sortField === "type" && (sortDir === "asc" ? "↑" : "↓")}
              </button>
              <button onClick={() => toggleSort("date")} className="flex items-center gap-1 w-20 shrink-0 hover:text-[rgba(255,255,255,0.6)] transition-colors">
                Added {sortField === "date" && (sortDir === "asc" ? "↑" : "↓")}
              </button>
              <div className="w-8 shrink-0" />
            </div>

            {/* File rows */}
            {filteredFiles.map((file) => {
              const Icon = getFileIcon(file.type);
              return (
                <div
                  key={file.id}
                  onClick={() => onPreview?.(file)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({ file, x: e.clientX, y: e.clientY });
                  }}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-[rgba(255,255,255,0.04)] cursor-pointer transition-all group"
                >
                  <div className="w-7 h-7 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                  </div>
                  <span className="flex-1 min-w-0 text-[13px] text-white truncate">{file.name}</span>
                  <span className="w-16 shrink-0 text-[11px] text-[rgba(255,255,255,0.4)] tabular-nums">{formatFileSize(file.size)}</span>
                  <span className="w-16 shrink-0 text-[11px] text-[rgba(255,255,255,0.4)]">{formatFileType(file.type, file.name)}</span>
                  <span className="w-20 shrink-0 text-[11px] text-[rgba(255,255,255,0.35)]">{formatRelativeTime(file.uploadedAt)}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setContextMenu({ file, x: e.clientX, y: e.clientY });
                    }}
                    className="w-8 h-8 flex items-center justify-center shrink-0 rounded-md opacity-0 group-hover:opacity-100 hover:bg-[rgba(255,255,255,0.08)] transition-all"
                  >
                    <MoreVertical className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          /* ── Grid View ── */
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2 p-3">
            {filteredFiles.map((file) => {
              const Icon = getFileIcon(file.type);
              return (
                <div
                  key={file.id}
                  onClick={() => onPreview?.(file)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({ file, x: e.clientX, y: e.clientY });
                  }}
                  className="flex flex-col items-center gap-2 p-4 rounded-xl border border-[rgba(255,255,255,0.07)] bg-[#141414] hover:bg-[#1c1c1c] hover:border-[rgba(255,255,255,0.13)] cursor-pointer transition-all group"
                >
                  <div className="w-10 h-10 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center">
                    <Icon className="w-5 h-5 text-[rgba(255,255,255,0.35)]" />
                  </div>
                  <p className="text-[12px] text-white text-center line-clamp-2 w-full">{file.name}</p>
                  <div className="flex items-center gap-2 text-[10px] text-[rgba(255,255,255,0.35)]">
                    <span>{formatFileSize(file.size)}</span>
                    <span>·</span>
                    <span>{formatFileType(file.type, file.name)}</span>
                  </div>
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
            style={{ left: Math.min(contextMenu.x, (typeof window !== "undefined" ? window.innerWidth : 1000) - 200), top: Math.min(contextMenu.y, (typeof window !== "undefined" ? window.innerHeight : 800) - 160) }}
          >
            <button
              onClick={() => { onPreview?.(contextMenu.file); setContextMenu(null); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] text-[rgba(255,255,255,0.7)] hover:text-white hover:bg-[rgba(255,255,255,0.05)] transition-all"
            >
              <Eye className="w-3.5 h-3.5" /> Open
            </button>
            <button
              onClick={() => { onDownload?.(contextMenu.file); setContextMenu(null); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] text-[rgba(255,255,255,0.7)] hover:text-white hover:bg-[rgba(255,255,255,0.05)] transition-all"
            >
              <Download className="w-3.5 h-3.5" /> Download
            </button>
            <div className="my-1 border-t border-[rgba(255,255,255,0.06)]" />
            <button
              onClick={() => { onDelete?.(contextMenu.file.id); setContextMenu(null); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] text-red-400 hover:text-red-300 hover:bg-[rgba(255,0,0,0.05)] transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </>
      )}

      {/* ── Footer ── */}
      <div className="flex items-center justify-between px-4 py-2 border-t border-[rgba(255,255,255,0.07)] shrink-0">
        <span className="text-[10px] text-[rgba(255,255,255,0.25)]">
          {files.length} file{files.length !== 1 ? "s" : ""}
          {files.length > 0 && ` · ${formatFileSize(files.reduce((sum, f) => sum + f.size, 0))} total`}
        </span>
      </div>
    </div>
  );
}
