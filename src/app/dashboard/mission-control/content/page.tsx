"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Content } from "@/lib/supabase";
import {
  FileText,
  Copy,
  Check,
  Filter,
  Eye,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import MarkdownContent from "@/components/MarkdownContent";

type ContentStatus = "all" | "pending" | "reviewed" | "used" | "rejected";

export default function ContentDropsPage() {
  const [items, setItems] = useState<Content[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ContentStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [viewItem, setViewItem] = useState<Content | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      try {
        const res = await fetch("/api/mc/content-drop", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        const json = await res.json();
        setItems(json.items || []);
      } catch {
        // Fallback to direct query
        const { data } = await supabase
          .from("content")
          .select("*")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false });
        setItems(data || []);
      }
      setLoading(false);
    }
    load();
  }, []);

  const handleStatusUpdate = async (id: string, newStatus: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { error } = await supabase
      .from("content")
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", session.user.id);

    if (!error) {
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status: newStatus } : item))
      );
      if (viewItem?.id === id) {
        setViewItem({ ...viewItem, status: newStatus });
      }
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Get unique categories
  const categories = Array.from(
    new Set(items.map((i) => i.content_type || i.platform || "other").filter(Boolean))
  );

  // Filtered items
  const filtered = items.filter((item) => {
    if (filter !== "all" && item.status !== filter) return false;
    if (categoryFilter !== "all") {
      const cat = item.content_type || item.platform || "other";
      if (cat !== categoryFilter) return false;
    }
    return true;
  });

  const statusColors: Record<string, string> = {
    pending: "text-[#FFD60A] border-[rgba(255,214,10,0.2)] bg-[rgba(255,214,10,0.08)]",
    reviewed: "text-[#0098F3] border-[rgba(0,152,243,0.2)] bg-[rgba(0,152,243,0.08)]",
    used: "text-[#34C759] border-[rgba(52,199,89,0.2)] bg-[rgba(52,199,89,0.08)]",
    rejected: "text-[#FF453A] border-[rgba(255,69,58,0.2)] bg-[rgba(255,69,58,0.08)]",
    draft: "text-[rgba(255,255,255,0.55)] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.04)]",
  };

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-48" />
          <div className="h-96 bg-[rgba(255,255,255,0.04)] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-white">Content Drops</h1>
        <p className="text-[rgba(255,255,255,0.5)] text-sm mt-1">
          Agent-generated artifacts: emails, code, specs, social posts
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <Filter className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
        {(["all", "pending", "reviewed", "used", "rejected"] as ContentStatus[]).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={cn(
              "px-3 py-1 rounded-lg text-xs font-heading transition-colors border",
              filter === s
                ? "text-white border-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.08)]"
                : "text-[rgba(255,255,255,0.5)] border-[rgba(255,255,255,0.06)] hover:text-[rgba(255,255,255,0.6)]"
            )}
          >
            {s === "all" ? "All" : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
        {categories.length > 0 && (
          <>
            <span className="text-[rgba(255,255,255,0.35)] mx-1">|</span>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(categoryFilter === cat ? "all" : cat)}
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-heading transition-colors border",
                  categoryFilter === cat
                    ? "text-[#DA4E24] border-[rgba(218,78,36,0.3)] bg-[rgba(218,78,36,0.1)]"
                    : "text-[rgba(255,255,255,0.5)] border-[rgba(255,255,255,0.06)] hover:text-[rgba(255,255,255,0.6)]"
                )}
              >
                {cat}
              </button>
            ))}
          </>
        )}
      </div>

      {/* Content Grid */}
      {filtered.length === 0 ? (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
          <FileText className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
          <p className="text-sm text-[rgba(255,255,255,0.5)]">
            {items.length === 0
              ? "No content drops yet. Agents will submit artifacts here."
              : "No items match the current filter."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const meta = item.metadata as Record<string, unknown> | null;
            const createdBy = meta?.createdBy as string | undefined;
            const files = meta?.files as string[] | undefined;
            return (
              <div
                key={item.id}
                className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-5 hover:border-[rgba(255,255,255,0.15)] transition-colors"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 className="text-sm font-medium text-white truncate flex-1">
                    {item.title || "Untitled"}
                  </h3>
                  <span
                    className={cn(
                      "text-[10px] font-heading px-2 py-0.5 rounded border shrink-0",
                      statusColors[item.status] || statusColors.draft
                    )}
                  >
                    {item.status}
                  </span>
                </div>

                {item.body && (
                  <p className="text-xs text-[rgba(255,255,255,0.6)] mb-3 line-clamp-2">
                    {item.body}
                  </p>
                )}

                <div className="flex items-center gap-2 mb-3">
                  {createdBy && (
                    <span className="text-[10px] text-[#DA4E24] font-heading font-medium">{createdBy}</span>
                  )}
                  <span className="text-[10px] text-[rgba(255,255,255,0.45)] font-heading">
                    {item.content_type || item.platform || ""}
                  </span>
                  {files && files.length > 0 && (
                    <span className="text-[10px] text-[rgba(255,255,255,0.45)]">
                      {files.length} file{files.length > 1 ? "s" : ""}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setViewItem(item)}
                    className="flex items-center gap-1 text-xs text-[rgba(255,255,255,0.6)] hover:text-white transition-colors font-medium"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </button>
                  {item.body && (
                    <button
                      onClick={() => handleCopy(item.body || "")}
                      className="flex items-center gap-1 text-xs text-[rgba(255,255,255,0.6)] hover:text-white transition-colors font-medium"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      Copy
                    </button>
                  )}
                  {/* Status workflow buttons */}
                  {item.status === "pending" && (
                    <button
                      onClick={() => handleStatusUpdate(item.id, "reviewed")}
                      className="ml-auto text-[10px] px-2.5 py-1 rounded border text-[#0098F3] border-[rgba(0,152,243,0.2)] bg-[rgba(0,152,243,0.08)] hover:bg-[rgba(0,152,243,0.15)] transition-colors"
                    >
                      Mark Reviewed
                    </button>
                  )}
                  {item.status === "reviewed" && (
                    <div className="ml-auto flex gap-1">
                      <button
                        onClick={() => handleStatusUpdate(item.id, "used")}
                        className="text-[10px] px-2.5 py-1 rounded border text-[#34C759] border-[rgba(52,199,89,0.2)] bg-[rgba(52,199,89,0.08)] hover:bg-[rgba(52,199,89,0.15)] transition-colors"
                      >
                        Use
                      </button>
                      <button
                        onClick={() => handleStatusUpdate(item.id, "rejected")}
                        className="text-[10px] px-2.5 py-1 rounded border text-[#FF453A] border-[rgba(255,69,58,0.2)] bg-[rgba(255,69,58,0.08)] hover:bg-[rgba(255,69,58,0.15)] transition-colors"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-3 text-[10px] text-[rgba(255,255,255,0.35)]">
                  {new Date(item.created_at).toLocaleDateString()}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* View Modal */}
      {viewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setViewItem(null)}>
          <div
            className="w-full max-w-2xl max-h-[80vh] overflow-y-auto bg-[#0A0A0A] border border-[rgba(255,255,255,0.1)] rounded-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex-1">
                <h2 className="text-lg font-heading font-bold text-white">{viewItem.title || "Untitled"}</h2>
                <p className="text-xs text-[rgba(255,255,255,0.55)] mt-1">{viewItem.hook || viewItem.content_type || ""}</p>
              </div>
              <button onClick={() => setViewItem(null)} className="text-[rgba(255,255,255,0.3)] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {viewItem.body && (
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-[rgba(255,255,255,0.5)] font-heading uppercase">Content</span>
                  <button
                    onClick={() => handleCopy(viewItem.body || "")}
                    className="flex items-center gap-1 text-xs text-[rgba(255,255,255,0.55)] hover:text-white transition-colors"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied ? "Copied!" : "Copy"}
                  </button>
                </div>
                <div className="text-xs text-[rgba(255,255,255,0.75)] bg-[rgba(255,255,255,0.03)] rounded-lg p-4 overflow-x-auto border border-[rgba(255,255,255,0.06)]">
                  <MarkdownContent content={viewItem.body} />
                </div>
              </div>
            )}

            {/* Status workflow */}
            <div className="flex items-center gap-2 pt-4 border-t border-[rgba(255,255,255,0.06)]">
              <span className="text-xs text-[rgba(255,255,255,0.5)]">Status:</span>
              {["pending", "reviewed", "used", "rejected"].map((s) => (
                <button
                  key={s}
                  onClick={() => handleStatusUpdate(viewItem.id, s)}
                  className={cn(
                    "text-[10px] font-heading px-2.5 py-1 rounded border transition-colors",
                    viewItem.status === s
                      ? statusColors[s]
                      : "text-[rgba(255,255,255,0.5)] border-[rgba(255,255,255,0.06)] hover:text-[rgba(255,255,255,0.6)]"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
