"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Content } from "@/lib/supabase";
import ContentCalendar from "@/components/ContentCalendar";
import { cn, formatDate, getStatusColor } from "@/lib/utils";
import {
  FileText,
  ArrowRight,
  MessageSquare,
  Calendar,
  List,
} from "lucide-react";

export default function ContentPage() {
  const [content, setContent] = useState<Content[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"calendar" | "list">("calendar");

  useEffect(() => {
    async function fetchContent() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }

      const { data } = await supabase
        .from("content")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false });

      if (data) setContent(data);
      setLoading(false);
    }
    fetchContent();
  }, []);

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-surface rounded w-36" />
          <div className="h-96 bg-surface rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-text-primary">Content</h1>
          <p className="text-text-secondary text-sm mt-1">
            Your content calendar and drafts powered by Ghost Writer
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-surface rounded-lg border border-border">
          <button
            onClick={() => setView("calendar")}
            className={cn(
              "p-2 rounded-md transition-colors",
              view === "calendar"
                ? "bg-primary/10 text-primary"
                : "text-text-tertiary hover:text-text-secondary"
            )}
          >
            <Calendar className="w-4 h-4" />
          </button>
          <button
            onClick={() => setView("list")}
            className={cn(
              "p-2 rounded-md transition-colors",
              view === "list"
                ? "bg-primary/10 text-primary"
                : "text-text-tertiary hover:text-text-secondary"
            )}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {content.length === 0 ? (
        <div className="card p-12 text-center">
          <FileText className="w-12 h-12 text-text-tertiary mx-auto mb-4" />
          <h2 className="text-lg font-heading font-semibold text-text-primary mb-2">
            No content yet
          </h2>
          <p className="text-text-secondary text-sm max-w-md mx-auto mb-6">
            Ask Ultron to write something. Content pieces will appear here automatically.
          </p>
          <Link
            href="/dashboard/chat?department=creates"
            className="btn-primary inline-flex items-center gap-2 text-sm"
          >
            <MessageSquare className="w-4 h-4" />
            Create content with Ultron
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : view === "calendar" ? (
        <ContentCalendar content={content} />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left px-4 py-3 text-xs font-medium text-text-tertiary uppercase tracking-wider">
                    Title
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-text-tertiary uppercase tracking-wider">
                    Platform
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-text-tertiary uppercase tracking-wider">
                    Type
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-text-tertiary uppercase tracking-wider">
                    Status
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-text-tertiary uppercase tracking-wider">
                    Date
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {content.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-hover transition-colors">
                    <td className="px-4 py-3 text-sm text-text-primary">
                      {c.title || "Untitled"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="badge-neutral capitalize">{c.platform || "--"}</span>
                    </td>
                    <td className="px-4 py-3 text-sm text-text-secondary capitalize">
                      {c.content_type || "--"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`badge-${getStatusColor(c.status)}`}>{c.status}</span>
                    </td>
                    <td className="px-4 py-3 text-sm text-text-tertiary">
                      {formatDate(c.scheduled_date || c.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
