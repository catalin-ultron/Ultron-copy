"use client";

import React, { useState, useCallback, useRef } from "react";
import { MediaItem } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  Upload,
  Image as ImageIcon,
  Film,
  FileText,
  Trash2,
  Search,
  Grid,
  List,
  Copy,
  Check,
} from "lucide-react";

type Props = {
  items: MediaItem[];
  onUpload: (file: File) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  selectable?: boolean;
  onSelect?: (item: MediaItem) => void;
};

const TYPE_ICON: Record<string, React.ElementType> = {
  image: ImageIcon,
  video: Film,
  gif: ImageIcon,
  document: FileText,
};

function formatFileSize(bytes: number | null) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function MediaLibrary({ items, onUpload, onDelete, selectable, onSelect }: Props) {
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [uploading, setUploading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = items.filter((item) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      item.file_name.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q)) ||
      item.file_type.toLowerCase().includes(q)
    );
  });

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;
      setUploading(true);
      try {
        for (let i = 0; i < files.length; i++) {
          await onUpload(files[i]);
        }
      } finally {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    },
    [onUpload],
  );

  const copyUrl = (item: MediaItem) => {
    navigator.clipboard.writeText(item.file_url);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/30" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search media..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-white/[0.03] border border-[rgba(255,255,255,0.08)] text-sm text-white placeholder:text-white/20 outline-none focus:border-[#DA4E24]/50"
          />
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.03] border border-[rgba(255,255,255,0.06)]">
          <button
            onClick={() => setView("grid")}
            className={cn("p-1.5 rounded-md", view === "grid" ? "bg-white/10 text-white" : "text-white/30")}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setView("list")}
            className={cn("p-1.5 rounded-md", view === "list" ? "bg-white/10 text-white" : "text-white/30")}
          >
            <List className="w-3.5 h-3.5" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*,.gif"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DA4E24] text-white text-xs font-medium hover:bg-[#E8622C] transition-all disabled:opacity-50"
        >
          <Upload className="w-3.5 h-3.5" />
          {uploading ? "Uploading..." : "Upload"}
        </button>
      </div>

      {/* Content */}
      {filtered.length === 0 ? (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
          <ImageIcon className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
          <h3 className="text-sm font-heading font-semibold text-white mb-1">
            {search ? "No results" : "No media yet"}
          </h3>
          <p className="text-[rgba(255,255,255,0.85)] text-xs">
            {search ? "Try a different search term" : "Upload images and videos for your posts"}
          </p>
        </div>
      ) : view === "grid" ? (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {filtered.map((item) => {
            const TypeIcon = TYPE_ICON[item.file_type] || FileText;
            return (
              <div
                key={item.id}
                onClick={() => selectable && onSelect?.(item)}
                className={cn(
                  "group relative rounded-xl border overflow-hidden transition-all",
                  selectable
                    ? "cursor-pointer hover:border-[#DA4E24]/50"
                    : "",
                  "border-[rgba(255,255,255,0.06)] bg-[#0A0A0A]",
                )}
              >
                <div className="aspect-square bg-white/[0.02] flex items-center justify-center overflow-hidden">
                  {item.file_type === "image" || item.file_type === "gif" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.thumbnail_url || item.file_url}
                      alt={item.file_name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <TypeIcon className="w-8 h-8 text-[rgba(255,255,255,0.15)]" />
                  )}
                </div>

                {/* Overlay actions */}
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      copyUrl(item);
                    }}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                  >
                    {copiedId === item.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(item.id);
                    }}
                    className="p-2 rounded-lg bg-white/10 hover:bg-red-500/30 text-white transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-2">
                  <p className="text-[10px] text-white/80 truncate">{item.file_name}</p>
                  <p className="text-[9px] text-white/60">{formatFileSize(item.file_size)}</p>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[rgba(255,255,255,0.06)]">
                <th className="text-left px-4 py-2.5 text-[10px] font-heading font-bold uppercase tracking-wider text-[rgba(255,255,255,0.85)]">
                  File
                </th>
                <th className="text-left px-4 py-2.5 text-[10px] font-heading font-bold uppercase tracking-wider text-[rgba(255,255,255,0.85)]">
                  Type
                </th>
                <th className="text-left px-4 py-2.5 text-[10px] font-heading font-bold uppercase tracking-wider text-[rgba(255,255,255,0.85)]">
                  Size
                </th>
                <th className="w-20" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(255,255,255,0.04)]">
              {filtered.map((item) => {
                const TypeIcon = TYPE_ICON[item.file_type] || FileText;
                return (
                  <tr
                    key={item.id}
                    onClick={() => selectable && onSelect?.(item)}
                    className={cn(
                      "hover:bg-white/[0.02] transition-colors",
                      selectable ? "cursor-pointer" : "",
                    )}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded bg-white/[0.03] flex items-center justify-center overflow-hidden shrink-0">
                          {item.file_type === "image" || item.file_type === "gif" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.thumbnail_url || item.file_url}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <TypeIcon className="w-4 h-4 text-white/20" />
                          )}
                        </div>
                        <span className="text-xs text-white truncate max-w-[200px]">{item.file_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-[11px] text-white/70 capitalize">{item.file_type}</td>
                    <td className="px-4 py-2.5 text-[11px] text-white/70 tabular-nums">{formatFileSize(item.file_size)}</td>
                    <td className="px-2 py-2.5">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            copyUrl(item);
                          }}
                          className="p-1 rounded text-white/20 hover:text-white/50"
                        >
                          {copiedId === item.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(item.id);
                          }}
                          className="p-1 rounded text-white/20 hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[10px] text-white/60 text-center">
        {filtered.length} file{filtered.length !== 1 ? "s" : ""}
        {search ? ` matching "${search}"` : ""}
      </p>
    </div>
  );
}
