"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { formatRelativeTime } from "@/lib/utils";
import MarkdownContent, { cleanTextForPreview } from "@/components/MarkdownContent";
import NotionEditor from "@/components/NotionEditor";
import BrainFileUpload from "@/components/BrainFileUpload";
import BrainDocumentViewer from "@/components/BrainDocumentViewer";
import {
  Search, Plus, ChevronDown, ChevronLeft, ArrowRight,
  X, Database, Loader2, PencilLine,
  FileText, FolderOpen, Upload, FilePlus, PenTool,
  File, Image, Music, Video, Code, FileSpreadsheet,
  Send, UserPlus, Trash2,
} from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────

interface Memory {
  id: string;
  agent: string;
  text: string;
  tags: string[];
  metadata: Record<string, unknown>;
  created_at: string;
}

interface BrainFile {
  id: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
  url?: string;
}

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

type SortFilter = "all" | "notes" | "files" | "documents";
type DrillView = null | "notes" | "memories" | "files" | "documents";
type ActiveView =
  | null
  | { type: "newNote" }
  | { type: "editNote"; memory: Memory }
  | { type: "memory"; memory: Memory }
  | { type: "agreement"; doc: BrainDocument };

// ── Helpers ────────────────────────────────────────────────────────────────

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function getFileExtension(name: string): string {
  const ext = name.split(".").pop()?.toUpperCase() || "";
  return ext.length <= 5 ? ext : "";
}

function getFileIcon(type: string, name: string) {
  if (type.startsWith("image/")) return Image;
  if (type.startsWith("audio/")) return Music;
  if (type.startsWith("video/")) return Video;
  if (type.includes("spreadsheet") || name.endsWith(".csv") || name.endsWith(".xlsx")) return FileSpreadsheet;
  if (type.includes("json") || type.includes("javascript") || name.endsWith(".md") || name.endsWith(".ts")) return Code;
  if (type.includes("pdf")) return FileText;
  return File;
}

function textToHtml(text: string): string {
  return text.split("\n\n").map(p => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
}

// ── Component ──────────────────────────────────────────────────────────────

export default function BrainGraph() {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortFilter, setSortFilter] = useState<SortFilter>("all");
  const [sortDropdownOpen, setSortDropdownOpen] = useState(false);
  const [addDropdownOpen, setAddDropdownOpen] = useState(false);
  const [drillView, setDrillView] = useState<DrillView>(null);
  const [activeView, setActiveView] = useState<ActiveView>(null);

  // Memories
  const [memories, setMemories] = useState<Memory[]>([]);
  const [memoriesLoading, setMemoriesLoading] = useState(false);

  // Note editor state (for inline editing)
  const [noteHtml, setNoteHtml] = useState("");
  const [noteText, setNoteText] = useState("");

  // Files
  const [brainFiles, setBrainFiles] = useState<BrainFile[]>([
    { id: "f1", name: "Q1 Revenue Report.pdf", size: 2458000, type: "application/pdf", uploadedAt: "2026-04-12T14:30:00Z" },
    { id: "f2", name: "Brand Guidelines v3.docx", size: 5120000, type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", uploadedAt: "2026-04-11T09:15:00Z" },
    { id: "f3", name: "Pipeline Forecast.xlsx", size: 890000, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", uploadedAt: "2026-04-10T16:45:00Z" },
    { id: "f4", name: "Product Roadmap.png", size: 3200000, type: "image/png", uploadedAt: "2026-04-09T11:20:00Z" },
    { id: "f5", name: "Customer Interview Recording.mp3", size: 18500000, type: "audio/mpeg", uploadedAt: "2026-04-08T13:00:00Z" },
    { id: "f6", name: "Onboarding Flow Demo.mp4", size: 45000000, type: "video/mp4", uploadedAt: "2026-04-07T10:30:00Z" },
    { id: "f7", name: "API Integration Notes.md", size: 12400, type: "text/markdown", uploadedAt: "2026-04-06T17:00:00Z" },
    { id: "f8", name: "Competitor Analysis.csv", size: 340000, type: "text/csv", uploadedAt: "2026-04-05T08:45:00Z" },
    { id: "f9", name: "Architecture Diagram.json", size: 28000, type: "application/json", uploadedAt: "2026-04-04T14:10:00Z" },
  ]);
  const [fileUploading, setFileUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Agreements (documents)
  const [brainDocuments, setBrainDocuments] = useState<BrainDocument[]>([
    { id: "d1", title: "Series A Term Sheet", fileName: "series-a-term-sheet.pdf", fileSize: 1240000, status: "completed", createdAt: "2026-03-15T10:00:00Z", updatedAt: "2026-04-10T16:30:00Z", signers: [{ name: "Alex Chen", email: "alex@nexity.com", signed: true }, { name: "Sarah Kim", email: "sarah@investor.vc", signed: true }] },
    { id: "d2", title: "NDA — Strategic Partner", fileName: "nda-strategic-partner.pdf", fileSize: 450000, status: "pending", createdAt: "2026-04-08T09:00:00Z", updatedAt: "2026-04-12T11:20:00Z", signers: [{ name: "Alex Chen", email: "alex@nexity.com", signed: true }, { name: "Mark Johnson", email: "mark@partner.co", signed: false }] },
    { id: "d3", title: "Employment Contract — Senior Engineer", fileName: "employment-contract-engineer.pdf", fileSize: 890000, status: "signed", createdAt: "2026-04-05T14:00:00Z", updatedAt: "2026-04-11T09:45:00Z", signers: [{ name: "HR Team", email: "hr@nexity.com", signed: true }, { name: "David Lee", email: "david@gmail.com", signed: true }, { name: "Alex Chen", email: "alex@nexity.com", signed: false }] },
    { id: "d4", title: "Vendor Service Agreement", fileName: "vendor-service-agreement.pdf", fileSize: 2100000, status: "draft", createdAt: "2026-04-12T16:00:00Z", updatedAt: "2026-04-12T16:00:00Z" },
    { id: "d5", title: "Board Resolution — Q1 2026", fileName: "board-resolution-q1.pdf", fileSize: 560000, status: "completed", createdAt: "2026-03-28T11:00:00Z", updatedAt: "2026-04-01T14:30:00Z", signers: [{ name: "Alex Chen", email: "alex@nexity.com", signed: true }, { name: "Board Member 1", email: "bm1@nexity.com", signed: true }, { name: "Board Member 2", email: "bm2@nexity.com", signed: true }] },
    { id: "d6", title: "Office Lease Amendment", fileName: "office-lease-amendment.pdf", fileSize: 780000, status: "expired", createdAt: "2026-02-10T10:00:00Z", updatedAt: "2026-03-10T10:00:00Z", signers: [{ name: "Alex Chen", email: "alex@nexity.com", signed: true }, { name: "Landlord", email: "landlord@property.com", signed: false }] },
  ]);
  const [docUploading, setDocUploading] = useState(false);
  const docInputRef = useRef<HTMLInputElement>(null);

  // Add signer form
  const [newSignerName, setNewSignerName] = useState("");
  const [newSignerEmail, setNewSignerEmail] = useState("");

  // ── Carousel drag-to-scroll (using refs, no state re-renders) ──
  const dragState = useRef({ isDown: false, startX: 0, scrollLeft: 0, wasDragged: false });

  const onDragStart = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    dragState.current = { isDown: true, startX: e.clientX, scrollLeft: e.currentTarget.scrollLeft, wasDragged: false };
    e.currentTarget.style.cursor = "grabbing";
  }, []);

  const onDragMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragState.current.isDown) return;
    e.preventDefault();
    const dx = e.clientX - dragState.current.startX;
    if (Math.abs(dx) > 3) {
      dragState.current.wasDragged = true;
      e.currentTarget.scrollLeft = dragState.current.scrollLeft - dx;
    }
  }, []);

  const onDragEnd = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    dragState.current.isDown = false;
    e.currentTarget.style.cursor = "";
  }, []);

  const safeClick = useCallback((callback: () => void) => {
    if (dragState.current.wasDragged) { dragState.current.wasDragged = false; return; }
    callback();
  }, []);

  const handleWheelScroll = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  }, []);

  const carouselProps = {
    onMouseDown: onDragStart,
    onMouseMove: onDragMove,
    onMouseUp: onDragEnd,
    onMouseLeave: onDragEnd,
    onWheel: handleWheelScroll,
  };

  // Fetch memories on mount
  useEffect(() => {
    setMemoriesLoading(true);
    fetch("/api/memory/browse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "recent", days: 90, limit: 100 }),
    })
      .then(r => r.ok ? r.json() : { memories: [] })
      .then(data => setMemories(data.memories || []))
      .catch(() => {})
      .finally(() => setMemoriesLoading(false));
  }, []);

  useEffect(() => {
    const handler = () => setDrillView("memories");
    window.addEventListener("ultron:switch-brain-memories", handler);
    return () => window.removeEventListener("ultron:switch-brain-memories", handler);
  }, []);

  const filteredMemories = useMemo(() => {
    if (!searchQuery) return memories;
    const q = searchQuery.toLowerCase();
    return memories.filter(m =>
      m.text.toLowerCase().includes(q) ||
      m.agent.toLowerCase().includes(q) ||
      m.tags?.some(t => t.toLowerCase().includes(q))
    );
  }, [memories, searchQuery]);

  const notes = useMemo(() => memories.filter(m => (m.tags || []).includes("note")), [memories]);

  const showNotes = sortFilter === "all" || sortFilter === "notes";
  const showMemories = sortFilter === "all";
  const showFiles = sortFilter === "all" || sortFilter === "files";
  const showDocuments = sortFilter === "all" || sortFilter === "documents";

  const SORT_OPTIONS: { id: SortFilter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "notes", label: "Notes" },
    { id: "files", label: "Files" },
    { id: "documents", label: "Agreements" },
  ];

  // ── Card: Notes/Memories — fixed h-[180px] ──
  const MemoryCard = ({ memory, onClick }: { memory: Memory; onClick: () => void }) => {
    const plainText = cleanTextForPreview(memory.text);
    const trimmed = plainText.trim();
    const nlIdx = trimmed.indexOf("\n");
    const rawTitle = nlIdx > 0 ? trimmed.slice(0, nlIdx).trim() : trimmed.slice(0, 72);
    const title = rawTitle.length > 72 ? rawTitle.slice(0, 72) + "..." : rawTitle;
    const body = nlIdx > 0
      ? trimmed.slice(nlIdx).trim().replace(/\n+/g, " ").slice(0, 160)
      : trimmed.slice(rawTitle.length, 200).trim();

    return (
      <div onClick={() => safeClick(onClick)}
        className="snap-start shrink-0 w-[220px] h-[180px] cursor-pointer rounded-xl border border-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)] transition-all flex flex-col overflow-hidden">
        <div className="p-5 flex flex-col flex-1 min-h-0">
          <p className="text-[10px] text-[rgba(255,255,255,0.5)] uppercase tracking-wider mb-2 font-heading">{memory.agent}</p>
          {title && <p className="text-[13px] text-white font-medium leading-snug line-clamp-2 mb-1.5">{title}</p>}
          {body && <p className="text-[12px] text-[rgba(255,255,255,0.5)] leading-relaxed line-clamp-3 flex-1">{body}</p>}
          <p className="text-[10px] text-[rgba(255,255,255,0.4)] mt-auto pt-2">{formatRelativeTime(memory.created_at)}</p>
        </div>
      </div>
    );
  };

  // ── Card: Files — fixed h-[180px] ──
  const FileCard = ({ file, onClick }: { file: BrainFile; onClick?: () => void }) => {
    const ext = getFileExtension(file.name);
    const IconComponent = getFileIcon(file.type, file.name);
    return (
      <div onClick={() => onClick && safeClick(onClick)}
        className="snap-start shrink-0 w-[220px] h-[180px] cursor-pointer rounded-xl border border-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)] transition-all flex flex-col overflow-hidden">
        <div className="h-[72px] bg-[rgba(255,255,255,0.03)] border-b border-[rgba(255,255,255,0.06)] flex items-center justify-center relative shrink-0">
          <IconComponent className="w-7 h-7 text-[rgba(255,255,255,0.2)]" />
          {ext && <span className="absolute top-2.5 right-2.5 text-[10px] px-1.5 py-0.5 rounded border border-[rgba(255,255,255,0.12)] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-medium">{ext}</span>}
        </div>
        <div className="p-4 flex flex-col flex-1 min-h-0">
          <p className="text-[13px] text-white font-medium leading-snug line-clamp-2 flex-1">{file.name}</p>
          <p className="text-[10px] text-[rgba(255,255,255,0.4)] mt-auto pt-1">{formatFileSize(file.size)} · {formatRelativeTime(file.uploadedAt)}</p>
        </div>
      </div>
    );
  };

  // ── Card: Agreements — fixed h-[180px] ──
  const AgreementCard = ({ doc, onClick }: { doc: BrainDocument; onClick?: () => void }) => {
    const signedCount = doc.signers?.filter(s => s.signed).length || 0;
    const totalSigners = doc.signers?.length || 0;
    const progress = totalSigners > 0 ? (signedCount / totalSigners) * 100 : 0;
    return (
      <div onClick={() => onClick && safeClick(onClick)}
        className="snap-start shrink-0 w-[220px] h-[180px] cursor-pointer rounded-xl border border-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)] transition-all flex flex-col overflow-hidden">
        <div className="h-[72px] bg-[rgba(255,255,255,0.03)] border-b border-[rgba(255,255,255,0.06)] flex flex-col items-center justify-center gap-2 px-4 shrink-0">
          <FileText className="w-5 h-5 text-[rgba(255,255,255,0.2)]" />
          <p className="text-[10px] text-[rgba(255,255,255,0.5)] uppercase tracking-widest font-medium">{doc.status}</p>
        </div>
        <div className="p-4 flex flex-col flex-1 min-h-0">
          <p className="text-[13px] text-white font-medium leading-snug line-clamp-2 flex-1">{doc.title}</p>
          {totalSigners > 0 && (
            <div className="mt-auto pt-1">
              <div className="w-full h-[3px] rounded-full bg-[rgba(255,255,255,0.08)] mb-2">
                <div className="h-full rounded-full bg-[rgba(255,255,255,0.35)] transition-all" style={{ width: `${progress}%` }} />
              </div>
              <div className="flex items-center gap-2 text-[10px] text-[rgba(255,255,255,0.4)]">
                <div className="flex -space-x-1">
                  {doc.signers!.slice(0, 3).map((s, i) => (
                    <div key={i} className="w-4 h-4 rounded-full border border-[#1a1a1a] bg-[rgba(255,255,255,0.1)] flex items-center justify-center text-[7px] text-[rgba(255,255,255,0.6)]">{s.name.charAt(0).toUpperCase()}</div>
                  ))}
                </div>
                <span>{signedCount}/{totalSigners}</span>
                <span>·</span>
                <span>{formatRelativeTime(doc.updatedAt)}</span>
              </div>
            </div>
          )}
          {totalSigners === 0 && <p className="text-[10px] text-[rgba(255,255,255,0.4)] mt-auto pt-1">{formatRelativeTime(doc.updatedAt)}</p>}
        </div>
      </div>
    );
  };

  // ── Section header ──
  const SectionHeader = ({ title, onSeeAll, hasItems }: { title: string; onSeeAll?: () => void; hasItems?: boolean }) => (
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-[14px] text-white font-medium">{title}</h2>
      {hasItems && onSeeAll && (
        <button onClick={onSeeAll} className="flex items-center gap-1 text-[12px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors">
          See all <ArrowRight className="w-3 h-3" />
        </button>
      )}
    </div>
  );

  // ── 3-card empty state ──
  const EmptyState = ({ icon, label, sublabel, onClick }: { icon: React.ReactNode; label: string; sublabel: string; onClick?: () => void }) => (
    <div onClick={onClick}
      className={`flex flex-col items-center justify-center gap-4 py-10 rounded-xl border border-[rgba(255,255,255,0.06)] ${onClick ? "cursor-pointer group" : ""}`}>
      <div className="flex items-center gap-6">
        <div className="w-16 h-20 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] -rotate-[12deg] flex flex-col items-center justify-center gap-1.5 group-hover:border-[rgba(255,255,255,0.15)] transition-all">
          <div className="w-8 h-0.5 rounded-full bg-[rgba(255,255,255,0.1)]" /><div className="w-6 h-0.5 rounded-full bg-[rgba(255,255,255,0.08)]" /><div className="w-7 h-0.5 rounded-full bg-[rgba(255,255,255,0.06)]" />
        </div>
        <div className="w-20 h-24 rounded-xl border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] flex items-center justify-center z-10 group-hover:border-[rgba(255,255,255,0.2)] transition-all">{icon}</div>
        <div className="w-16 h-20 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] rotate-[12deg] flex flex-col items-center justify-center gap-1.5 group-hover:border-[rgba(255,255,255,0.15)] transition-all">
          <div className="w-8 h-0.5 rounded-full bg-[rgba(255,255,255,0.1)]" /><div className="w-6 h-0.5 rounded-full bg-[rgba(255,255,255,0.08)]" /><div className="w-7 h-0.5 rounded-full bg-[rgba(255,255,255,0.06)]" />
        </div>
      </div>
      <div className="text-center">
        <p className="text-[13px] text-white font-medium mb-1">{label}</p>
        <p className="text-[11px] text-[rgba(255,255,255,0.4)]">{sublabel}</p>
      </div>
    </div>
  );

  // ── INLINE VIEWS ────────────────────────────────────────────────────────

  // ── Inline: Note Editor (new or edit) ──
  if (activeView?.type === "newNote" || activeView?.type === "editNote") {
    const isEdit = activeView.type === "editNote";
    const initialContent = isEdit ? textToHtml((activeView as any).memory.text) : "";
    return (
      <div className="flex flex-col h-full bg-[#1a1a1a]">
        <div className="flex items-center justify-between px-6 pt-6 pb-3 shrink-0">
          <button onClick={() => { setActiveView(null); setNoteText(""); setNoteHtml(""); }}
            className="flex items-center gap-1.5 text-[13px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors">
            <ChevronLeft className="w-3.5 h-3.5" /> {isEdit ? "Edit Note" : "New Note"}
          </button>
          <button type="button" disabled={!noteText.trim()}
            onClick={async () => {
              if (!noteText.trim()) return;
              try {
                await fetch("/api/memory/browse", {
                  method: "POST", headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "add", text: noteText.trim(), agent: "ULTRON", tags: ["note", "user-added"] }),
                });
                setActiveView(null); setNoteHtml(""); setNoteText("");
                const res = await fetch("/api/memory/browse", {
                  method: "POST", headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "recent", days: 90, limit: 100 }),
                });
                if (res.ok) { const data = await res.json(); setMemories(data.memories || []); }
              } catch { /* silent */ }
            }}
            className="px-4 py-1.5 text-[12px] font-medium rounded-lg border border-[rgba(255,255,255,0.15)] text-white hover:bg-[rgba(255,255,255,0.05)] transition-colors disabled:opacity-30 disabled:cursor-not-allowed">
            Save Note
          </button>
        </div>
        <div className="flex-1 min-h-0">
          <NotionEditor
            content={initialContent}
            onUpdate={(html, text) => { setNoteHtml(html); setNoteText(text); }}
            placeholder="Start writing your note..."
            autoFocus
          />
        </div>
      </div>
    );
  }

  // ── Inline: Memory Detail (read-only) ──
  if (activeView?.type === "memory") {
    const mem = activeView.memory;
    return (
      <div className="flex flex-col h-full bg-[#1a1a1a]">
        <div className="px-6 pt-6 pb-3 shrink-0">
          <button onClick={() => setActiveView(null)}
            className="flex items-center gap-1.5 text-[13px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors mb-4">
            <ChevronLeft className="w-3.5 h-3.5" /> Memory
          </button>
          <div className="flex items-center gap-2">
            <p className="text-[10px] font-heading uppercase tracking-wider text-[rgba(255,255,255,0.5)]">{mem.agent}</p>
            <span className="text-[10px] text-[rgba(255,255,255,0.3)]">·</span>
            <p className="text-[10px] text-[rgba(255,255,255,0.4)]">{formatRelativeTime(mem.created_at)}</p>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-6 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[rgba(255,255,255,0.15)] [&::-webkit-scrollbar-thumb]:rounded-full">
          <div className="text-[13px] text-white leading-relaxed [&_*]:text-white [&_p]:text-white [&_li]:text-white [&_h1]:text-white [&_h2]:text-white [&_h3]:text-white">
            <MarkdownContent content={mem.text} />
          </div>
          {(mem.tags || []).filter(t => t !== "pinned").length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-6 pt-4 border-t border-[rgba(255,255,255,0.07)]">
              {mem.tags.filter(t => t !== "pinned").map(tag => (
                <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full border border-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.5)]">{tag}</span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Inline: Agreement Detail ──
  if (activeView?.type === "agreement") {
    const doc = brainDocuments.find(d => d.id === activeView.doc.id) || activeView.doc;
    const signedCount = doc.signers?.filter(s => s.signed).length || 0;
    const totalSigners = doc.signers?.length || 0;
    const progress = totalSigners > 0 ? (signedCount / totalSigners) * 100 : 0;

    const updateDoc = (updates: Partial<BrainDocument>) => {
      setBrainDocuments(prev => prev.map(d => d.id === doc.id ? { ...d, ...updates, updatedAt: new Date().toISOString() } : d));
    };

    const statusFlow: Record<DocumentStatus, DocumentStatus[]> = {
      draft: ["pending"],
      pending: ["signed", "draft"],
      signed: ["completed", "pending"],
      completed: [],
      expired: ["draft"],
    };
    const nextStatuses = statusFlow[doc.status] || [];

    return (
      <div className="flex flex-col h-full bg-[#1a1a1a]">
        <div className="px-6 pt-6 pb-3 shrink-0 border-b border-[rgba(255,255,255,0.07)]">
          <button onClick={() => { setActiveView(null); setNewSignerName(""); setNewSignerEmail(""); }}
            className="flex items-center gap-1.5 text-[13px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors mb-3">
            <ChevronLeft className="w-3.5 h-3.5" /> Agreement
          </button>
          <h2 className="text-[18px] text-white font-semibold mb-1">{doc.title}</h2>
          <p className="text-[11px] text-[rgba(255,255,255,0.4)]">{doc.fileName} · {formatFileSize(doc.fileSize)}</p>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-6 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[rgba(255,255,255,0.15)] [&::-webkit-scrollbar-thumb]:rounded-full">
          {/* Document preview placeholder */}
          <div className="h-[200px] rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] flex flex-col items-center justify-center gap-3">
            <FileText className="w-10 h-10 text-[rgba(255,255,255,0.15)]" />
            <p className="text-[12px] text-[rgba(255,255,255,0.3)]">PDF viewer coming soon</p>
          </div>

          {/* Status */}
          <div>
            <h3 className="text-[12px] text-[rgba(255,255,255,0.5)] uppercase tracking-wider mb-3">Status</h3>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[12px] px-3 py-1.5 rounded-lg border border-[rgba(255,255,255,0.15)] text-white capitalize">{doc.status}</span>
              {nextStatuses.map(s => (
                <button key={s} onClick={() => updateDoc({ status: s })}
                  className="text-[12px] px-3 py-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] hover:text-white hover:border-[rgba(255,255,255,0.2)] transition-all capitalize">
                  {s === "pending" ? "Send for signing" : s}
                </button>
              ))}
            </div>
          </div>

          {/* Signing progress */}
          {totalSigners > 0 && (
            <div>
              <h3 className="text-[12px] text-[rgba(255,255,255,0.5)] uppercase tracking-wider mb-3">Signing Progress</h3>
              <div className="w-full h-[4px] rounded-full bg-[rgba(255,255,255,0.08)] mb-2">
                <div className="h-full rounded-full bg-[rgba(255,255,255,0.4)] transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="text-[11px] text-[rgba(255,255,255,0.4)]">{signedCount} of {totalSigners} signed</p>
            </div>
          )}

          {/* Signers */}
          <div>
            <h3 className="text-[12px] text-[rgba(255,255,255,0.5)] uppercase tracking-wider mb-3">Signers</h3>
            <div className="space-y-2">
              {(doc.signers || []).map((s, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-lg border border-[rgba(255,255,255,0.08)]">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-[rgba(255,255,255,0.1)] flex items-center justify-center text-[10px] text-[rgba(255,255,255,0.6)]">
                      {s.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-[12px] text-white">{s.name}</p>
                      <p className="text-[10px] text-[rgba(255,255,255,0.4)]">{s.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border ${s.signed ? "border-[rgba(255,255,255,0.2)] text-white" : "border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.35)]"}`}>
                      {s.signed ? "Signed" : "Pending"}
                    </span>
                    <button onClick={() => {
                      const newSigners = [...(doc.signers || [])];
                      newSigners.splice(i, 1);
                      updateDoc({ signers: newSigners });
                    }} className="p-1 text-[rgba(255,255,255,0.2)] hover:text-white transition-colors">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}

              {/* Add signer */}
              <div className="flex gap-2 mt-3">
                <input type="text" placeholder="Name" value={newSignerName} onChange={e => setNewSignerName(e.target.value)}
                  className="flex-1 bg-transparent border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-[12px] text-white placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(255,255,255,0.2)]" />
                <input type="email" placeholder="Email" value={newSignerEmail} onChange={e => setNewSignerEmail(e.target.value)}
                  className="flex-1 bg-transparent border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-[12px] text-white placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(255,255,255,0.2)]" />
                <button disabled={!newSignerName.trim() || !newSignerEmail.trim()}
                  onClick={() => {
                    updateDoc({ signers: [...(doc.signers || []), { name: newSignerName.trim(), email: newSignerEmail.trim(), signed: false }] });
                    setNewSignerName(""); setNewSignerEmail("");
                  }}
                  className="p-2 rounded-lg border border-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.5)] hover:text-white hover:border-[rgba(255,255,255,0.2)] transition-all disabled:opacity-30">
                  <UserPlus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Info */}
          <div>
            <h3 className="text-[12px] text-[rgba(255,255,255,0.5)] uppercase tracking-wider mb-3">Details</h3>
            <div className="grid grid-cols-2 gap-3 text-[11px]">
              <div><p className="text-[rgba(255,255,255,0.35)] mb-0.5">Created</p><p className="text-white">{formatRelativeTime(doc.createdAt)}</p></div>
              <div><p className="text-[rgba(255,255,255,0.35)] mb-0.5">Updated</p><p className="text-white">{formatRelativeTime(doc.updatedAt)}</p></div>
              <div><p className="text-[rgba(255,255,255,0.35)] mb-0.5">Size</p><p className="text-white">{formatFileSize(doc.fileSize)}</p></div>
              <div><p className="text-[rgba(255,255,255,0.35)] mb-0.5">File</p><p className="text-white truncate">{doc.fileName}</p></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Drill-down views ──
  if (drillView) {
    const drillTitle = drillView === "notes" ? "Notes" : drillView === "memories" ? "Memories" : drillView === "files" ? "Files" : "Agreements";

    if (drillView === "files") {
      return (
        <div className="flex flex-col h-full bg-[#1a1a1a]">
          <div className="px-6 pt-6 pb-4 shrink-0">
            <button onClick={() => setDrillView(null)} className="flex items-center gap-1.5 text-[13px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors mb-1">
              <ChevronLeft className="w-3.5 h-3.5" /> {drillTitle}
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <BrainFileUpload
              files={brainFiles}
              onUpload={async (files) => {
                setFileUploading(true);
                const newFiles: BrainFile[] = files.map((f, i) => ({ id: `file-${Date.now()}-${i}`, name: f.name, size: f.size, type: f.type, uploadedAt: new Date().toISOString() }));
                setBrainFiles(prev => [...newFiles, ...prev]);
                setFileUploading(false);
              }}
              onDelete={(fileId) => setBrainFiles(prev => prev.filter(f => f.id !== fileId))}
              uploading={fileUploading}
            />
          </div>
        </div>
      );
    }

    if (drillView === "documents") {
      return (
        <div className="flex flex-col h-full bg-[#1a1a1a]">
          <div className="px-6 pt-6 pb-4 shrink-0">
            <button onClick={() => setDrillView(null)} className="flex items-center gap-1.5 text-[13px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors mb-1">
              <ChevronLeft className="w-3.5 h-3.5" /> {drillTitle}
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <BrainDocumentViewer
              documents={brainDocuments}
              onUpload={async (files) => {
                setDocUploading(true);
                const newDocs: BrainDocument[] = files.map((f, i) => ({ id: `doc-${Date.now()}-${i}`, title: f.name.replace(/\.pdf$/i, ""), fileName: f.name, fileSize: f.size, status: "draft" as DocumentStatus, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }));
                setBrainDocuments(prev => [...newDocs, ...prev]);
                setDocUploading(false);
              }}
              onDelete={(docId) => setBrainDocuments(prev => prev.filter(d => d.id !== docId))}
              onUpdateDocument={(updated) => setBrainDocuments(prev => prev.map(d => d.id === updated.id ? updated : d))}
              onDocumentClick={(doc) => { setDrillView(null); setActiveView({ type: "agreement", doc }); }}
              uploading={docUploading}
            />
          </div>
        </div>
      );
    }

    // Notes or Memories drill-down
    const items = drillView === "notes" ? notes : filteredMemories;
    return (
      <div className="flex flex-col h-full bg-[#1a1a1a]">
        <div className="px-6 pt-6 pb-2 shrink-0">
          <button onClick={() => setDrillView(null)} className="flex items-center gap-1.5 text-[13px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors mb-4">
            <ChevronLeft className="w-3.5 h-3.5" /> {drillTitle}
          </button>
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[rgba(255,255,255,0.3)]" />
            <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              placeholder={`Search ${drillTitle.toLowerCase()}...`}
              className="w-full bg-transparent border border-[rgba(255,255,255,0.1)] rounded-xl pl-10 pr-4 py-2.5 text-[13px] text-white placeholder:text-[rgba(255,255,255,0.3)] focus:outline-none focus:border-[rgba(255,255,255,0.2)]" />
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-6">
          {memoriesLoading ? (
            <div className="flex items-center justify-center h-32"><Loader2 className="w-5 h-5 text-[rgba(255,255,255,0.3)] animate-spin" /></div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 text-[rgba(255,255,255,0.4)]">
              <p className="text-[12px]">No {drillTitle.toLowerCase()} found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {items.map(m => (
                <MemoryCard key={m.id} memory={m}
                  onClick={() => drillView === "notes"
                    ? setActiveView({ type: "editNote", memory: m })
                    : setActiveView({ type: "memory", memory: m })
                  }
                />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Main dashboard ──
  return (
    <div className="flex flex-col h-full bg-[#1a1a1a]">
      {/* Hidden file inputs */}
      <input ref={fileInputRef} type="file" className="hidden" multiple onChange={e => {
        const files = Array.from(e.target.files || []);
        if (files.length > 0) {
          const newFiles: BrainFile[] = files.map((f, i) => ({ id: `file-${Date.now()}-${i}`, name: f.name, size: f.size, type: f.type, uploadedAt: new Date().toISOString() }));
          setBrainFiles(prev => [...newFiles, ...prev]);
        }
        if (fileInputRef.current) fileInputRef.current.value = "";
      }} />
      <input ref={docInputRef} type="file" className="hidden" accept="application/pdf" multiple onChange={e => {
        const files = Array.from(e.target.files || []);
        if (files.length > 0) {
          const newDocs: BrainDocument[] = files.map((f, i) => ({ id: `doc-${Date.now()}-${i}`, title: f.name.replace(/\.pdf$/i, ""), fileName: f.name, fileSize: f.size, status: "draft" as DocumentStatus, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }));
          setBrainDocuments(prev => [...newDocs, ...prev]);
        }
        if (docInputRef.current) docInputRef.current.value = "";
      }} />

      {/* ── Header ── */}
      <div className="px-6 pt-6 pb-0 shrink-0">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-[22px] text-white font-bold font-heading">Brain</h1>
          <div className="relative">
            <button onClick={() => setAddDropdownOpen(!addDropdownOpen)}
              className="w-9 h-9 rounded-xl border border-[rgba(255,255,255,0.15)] flex items-center justify-center text-white hover:bg-[rgba(255,255,255,0.05)] transition-all">
              <Plus className="w-4 h-4" />
            </button>
            {addDropdownOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setAddDropdownOpen(false)} />
                <div className="absolute top-full right-0 mt-1.5 w-48 bg-[#252525] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-2xl z-30 py-1.5">
                  <button onClick={() => { setAddDropdownOpen(false); setActiveView({ type: "newNote" }); }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[12px] text-[rgba(255,255,255,0.7)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors">
                    <PencilLine className="w-3.5 h-3.5" /> Note
                  </button>
                  <button onClick={() => { setAddDropdownOpen(false); fileInputRef.current?.click(); }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[12px] text-[rgba(255,255,255,0.7)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors">
                    <Upload className="w-3.5 h-3.5" /> File
                  </button>
                  <button onClick={() => { setAddDropdownOpen(false); docInputRef.current?.click(); }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[12px] text-[rgba(255,255,255,0.7)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors">
                    <FileText className="w-3.5 h-3.5" /> Agreement
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[rgba(255,255,255,0.3)]" />
          <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search brain..."
            className="w-full bg-transparent border border-[rgba(255,255,255,0.1)] rounded-xl pl-10 pr-4 py-2.5 text-[13px] text-white placeholder:text-[rgba(255,255,255,0.3)] focus:outline-none focus:border-[rgba(255,255,255,0.2)]" />
        </div>

        {/* Sort by */}
        <div className="flex items-center justify-end gap-2 mb-4 relative">
          <span className="text-[12px] text-[rgba(255,255,255,0.5)]">Sort by</span>
          <button onClick={() => setSortDropdownOpen(!sortDropdownOpen)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[rgba(255,255,255,0.12)] text-[12px] text-white hover:border-[rgba(255,255,255,0.2)] transition-all">
            {SORT_OPTIONS.find(o => o.id === sortFilter)?.label}
            <ChevronDown className={`w-3 h-3 transition-transform ${sortDropdownOpen ? "rotate-180" : ""}`} />
          </button>
          {sortDropdownOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setSortDropdownOpen(false)} />
              <div className="absolute top-full right-0 mt-1 w-40 bg-[#252525] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-2xl z-30 py-1.5">
                {SORT_OPTIONS.map(opt => (
                  <button key={opt.id} onClick={() => { setSortFilter(opt.id); setSortDropdownOpen(false); }}
                    className={`w-full text-left px-3 py-2 text-[12px] transition-colors ${sortFilter === opt.id ? "text-white" : "text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)]"}`}>
                    {opt.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Scrollable content ── */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-6 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[rgba(255,255,255,0.1)] [&::-webkit-scrollbar-thumb]:rounded-full">

        {/* Recent Notes */}
        {showNotes && (
          <div className="mb-8 min-w-0">
            <SectionHeader title="Recent Notes" onSeeAll={() => setDrillView("notes")} hasItems={notes.length > 0} />
            {notes.length === 0 ? (
              <EmptyState icon={<PencilLine className="w-6 h-6 text-[rgba(255,255,255,0.25)] group-hover:text-white transition-colors" />}
                label="Create your first note" sublabel="Click to start writing"
                onClick={() => setActiveView({ type: "newNote" })} />
            ) : (
              <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] cursor-grab active:cursor-grabbing"
                {...carouselProps}>
                {notes.map(m => <MemoryCard key={m.id} memory={m} onClick={() => setActiveView({ type: "editNote", memory: m })} />)}
              </div>
            )}
          </div>
        )}

        {/* Memories */}
        {showMemories && (
          <div className="mb-8 min-w-0">
            <SectionHeader title="Memories" onSeeAll={() => setDrillView("memories")} hasItems={filteredMemories.length > 0} />
            {memoriesLoading ? (
              <div className="flex items-center justify-center h-20"><Loader2 className="w-5 h-5 text-[rgba(255,255,255,0.3)] animate-spin" /></div>
            ) : filteredMemories.length === 0 ? (
              <EmptyState icon={<Database className="w-6 h-6 text-[rgba(255,255,255,0.25)]" />}
                label="No memories yet" sublabel="Chat with Ultron to build your memory" />
            ) : (
              <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] cursor-grab active:cursor-grabbing"
                {...carouselProps}>
                {filteredMemories.map(m => <MemoryCard key={m.id} memory={m} onClick={() => setActiveView({ type: "memory", memory: m })} />)}
              </div>
            )}
          </div>
        )}

        {/* Files */}
        {showFiles && (
          <div className="mb-8 min-w-0">
            <SectionHeader title="Files" onSeeAll={() => setDrillView("files")} hasItems={brainFiles.length > 0} />
            {brainFiles.length === 0 ? (
              <EmptyState icon={<Upload className="w-6 h-6 text-[rgba(255,255,255,0.25)] group-hover:text-white transition-colors" />}
                label="Upload files" sublabel="Drag & drop or click to browse"
                onClick={() => fileInputRef.current?.click()} />
            ) : (
              <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] cursor-grab active:cursor-grabbing"
                {...carouselProps}>
                {brainFiles.map(f => <FileCard key={f.id} file={f} />)}
              </div>
            )}
          </div>
        )}

        {/* Agreements */}
        {showDocuments && (
          <div className="mb-8 min-w-0">
            <SectionHeader title="Agreements" onSeeAll={() => setDrillView("documents")} hasItems={brainDocuments.length > 0} />
            {brainDocuments.length === 0 ? (
              <EmptyState icon={<FilePlus className="w-7 h-7 text-[rgba(255,255,255,0.25)] group-hover:text-white transition-colors" />}
                label="Upload agreements" sublabel="PDF files for signing and management"
                onClick={() => docInputRef.current?.click()} />
            ) : (
              <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] cursor-grab active:cursor-grabbing"
                {...carouselProps}>
                {brainDocuments.map(d => <AgreementCard key={d.id} doc={d} onClick={() => setActiveView({ type: "agreement", doc: d })} />)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
