"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { SocialPost, SocialAccount, PostAnalytics, AccountAnalytics, AutomationRule, MediaItem } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  Calendar,
  List,
  PenSquare,
  BarChart3,
  Zap,
  Users,
  Plus,
  FileText,
  ArrowRight,
  MessageSquare,
  Send,
  Clock,
  CheckCircle2,
  TrendingUp,
  Image as ImageIcon,
} from "lucide-react";
import ContentCalendarView from "@/components/content/ContentCalendarView";
import PostComposer from "@/components/content/PostComposer";
import PostListView from "@/components/content/PostListView";
import ContentAnalytics from "@/components/content/ContentAnalytics";
import AutomationRules from "@/components/content/AutomationRules";
import SocialAccounts from "@/components/content/SocialAccounts";
import PostDetailPanel from "@/components/content/PostDetailPanel";
import QueueView from "@/components/content/QueueView";
import MediaLibrary from "@/components/content/MediaLibrary";
import { formatNumber } from "@/lib/utils";

type Tab = "overview" | "calendar" | "list" | "queue" | "analytics" | "automations" | "accounts" | "media";

export default function ContentPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [postAnalytics, setPostAnalytics] = useState<PostAnalytics[]>([]);
  const [accountAnalytics, setAccountAnalytics] = useState<AccountAnalytics[]>([]);
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>([]);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showComposer, setShowComposer] = useState(false);
  const [composerDate, setComposerDate] = useState<Date | null>(null);
  const [selectedPost, setSelectedPost] = useState<SocialPost | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  // Load all data
  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }
      setUserId(session.user.id);

      const headers: Record<string, string> = session.access_token
        ? { Authorization: `Bearer ${session.access_token}` }
        : {};

      const [postsRes, accountsRes, analyticsRes, automationsRes] = await Promise.all([
        fetch("/api/content/posts", { headers }).then((r) => r.json()),
        fetch("/api/content/accounts", { headers }).then((r) => r.json()),
        fetch("/api/content/analytics?days=90", { headers }).then((r) => r.json()),
        fetch("/api/content/automations", { headers }).then((r) => r.json()),
      ]);

      setPosts(postsRes.posts || []);
      setAccounts(accountsRes.accounts || []);
      setPostAnalytics(analyticsRes.postAnalytics || []);
      setAccountAnalytics(analyticsRes.accountAnalytics || []);
      setAutomationRules(automationsRes.rules || []);
      setLoading(false);
    }
    load();
  }, []);

  // Real-time subscriptions
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel("social_posts_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "social_posts", filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === "INSERT") {
            setPosts((prev: SocialPost[]) => [payload.new as SocialPost, ...prev]);
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as SocialPost;
            setPosts((prev: SocialPost[]) => prev.map((p: SocialPost) => (p.id === updated.id ? updated : p)));
            if (selectedPost?.id === updated.id) setSelectedPost(updated);
          } else if (payload.eventType === "DELETE") {
            const deleted = payload.old as { id: string };
            setPosts((prev: SocialPost[]) => prev.filter((p: SocialPost) => p.id !== deleted.id));
            if (selectedPost?.id === deleted.id) setSelectedPost(null);
          }
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId, selectedPost?.id]);

  const getAuthHeaders = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token ? { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" };
  }, []);

  // Post CRUD
  const handleSavePost = useCallback(async (post: {
    plain_text: string;
    platforms: string[];
    scheduled_at: string | null;
    status: "draft" | "scheduled";
    tags: string[];
    media_urls: string[];
  }) => {
    const headers = await getAuthHeaders();
    const res = await fetch("/api/content/posts", {
      method: "POST",
      headers,
      body: JSON.stringify(post),
    });
    const { post: newPost } = await res.json();
    if (newPost) setPosts((prev: SocialPost[]) => [newPost, ...prev]);
    setShowComposer(false);
    setComposerDate(null);
  }, [getAuthHeaders]);

  const handleDeletePost = useCallback(async (id: string) => {
    const headers = await getAuthHeaders();
    await fetch(`/api/content/posts/${id}`, { method: "DELETE", headers });
    setPosts((prev: SocialPost[]) => prev.filter((p: SocialPost) => p.id !== id));
  }, [getAuthHeaders]);

  // Automation CRUD
  const handleSaveAutomation = useCallback(async (rule: Partial<AutomationRule>) => {
    const headers = await getAuthHeaders();
    const res = await fetch("/api/content/automations", {
      method: "POST",
      headers,
      body: JSON.stringify(rule),
    });
    const { rule: saved } = await res.json();
    if (!saved) return;
    setAutomationRules((prev: AutomationRule[]) => {
      const idx = prev.findIndex((r: AutomationRule) => r.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev];
    });
  }, [getAuthHeaders]);

  const handleDeleteAutomation = useCallback(async (id: string) => {
    const headers = await getAuthHeaders();
    await fetch(`/api/content/automations?id=${id}`, { method: "DELETE", headers });
    setAutomationRules((prev: AutomationRule[]) => prev.filter((r: AutomationRule) => r.id !== id));
  }, [getAuthHeaders]);

  const handleToggleAutomation = useCallback(async (id: string, active: boolean) => {
    const headers = await getAuthHeaders();
    await fetch("/api/content/automations", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ id, is_active: active }),
    });
    setAutomationRules((prev: AutomationRule[]) =>
      prev.map((r: AutomationRule) => (r.id === id ? { ...r, is_active: active } : r)),
    );
  }, [getAuthHeaders]);

  // Account handlers
  const handleConnectAccount = useCallback((provider: string) => {
    // TODO: OAuth flow - for now show a placeholder
    alert(`OAuth flow for ${provider} coming soon. This will redirect to the platform's authorization page.`);
  }, []);

  const handleDisconnectAccount = useCallback(async (id: string) => {
    const headers = await getAuthHeaders();
    await fetch(`/api/content/accounts?id=${id}`, { method: "DELETE", headers });
    setAccounts((prev: SocialAccount[]) => prev.filter((a: SocialAccount) => a.id !== id));
  }, [getAuthHeaders]);

  const handleRefreshAccount = useCallback(async (id: string) => {
    // TODO: re-sync account data via OAuth refresh
  }, []);

  // Post update
  const handleUpdatePost = useCallback(async (id: string, updates: Partial<SocialPost>) => {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/content/posts/${id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify(updates),
    });
    const { post: updated } = await res.json();
    if (updated) {
      setPosts((prev: SocialPost[]) => prev.map((p: SocialPost) => (p.id === id ? updated : p)));
      setSelectedPost(updated);
    }
  }, [getAuthHeaders]);

  // Media handlers
  const handleUploadMedia = useCallback(async (file: File) => {
    // TODO: Upload to Supabase Storage, then insert into media_library
  }, []);

  const handleDeleteMedia = useCallback(async (id: string) => {
    const headers = await getAuthHeaders();
    // TODO: Delete from Supabase Storage + media_library table
    setMediaItems((prev: MediaItem[]) => prev.filter((m: MediaItem) => m.id !== id));
  }, [getAuthHeaders]);

  // View post handler
  const handleViewPost = useCallback((post: SocialPost) => {
    setSelectedPost(post);
  }, []);

  // Stats
  const publishedCount = posts.filter((p: SocialPost) => p.status === "published").length;
  const scheduledCount = posts.filter((p: SocialPost) => p.status === "scheduled").length;
  const draftCount = posts.filter((p: SocialPost) => p.status === "draft").length;
  const activeAccounts = accounts.filter((a: SocialAccount) => a.status === "active").length;

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-48" />
          <div className="grid grid-cols-4 gap-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-20 bg-[rgba(255,255,255,0.04)] rounded-xl" />
            ))}
          </div>
          <div className="h-96 bg-[rgba(255,255,255,0.04)] rounded-xl" />
        </div>
      </div>
    );
  }

  const TABS: { key: Tab; label: string; icon: typeof Calendar }[] = [
    { key: "overview", label: "Overview", icon: TrendingUp },
    { key: "calendar", label: "Calendar", icon: Calendar },
    { key: "list", label: "Posts", icon: List },
    { key: "queue", label: "Queue", icon: Clock },
    { key: "media", label: "Media", icon: ImageIcon },
    { key: "analytics", label: "Analytics", icon: BarChart3 },
    { key: "automations", label: "Automations", icon: Zap },
    { key: "accounts", label: "Accounts", icon: Users },
  ];

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">Content Hub</h1>
          <p className="text-[rgba(255,255,255,0.55)] text-sm mt-1">
            Schedule, publish, and analyze your social media content
          </p>
        </div>
        <button
          onClick={() => {
            setShowComposer(true);
            setComposerDate(null);
          }}
          className="flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-white text-sm transition-all duration-200 bg-[#DA4E24] hover:bg-[#E8622C] hover:shadow-[0_0_24px_rgba(218,78,36,0.25)]"
        >
          <Plus className="w-4 h-4" />
          New Post
        </button>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Published", value: publishedCount, icon: CheckCircle2, color: "text-emerald-400" },
          { label: "Scheduled", value: scheduledCount, icon: Clock, color: "text-blue-400" },
          { label: "Drafts", value: draftCount, icon: FileText, color: "text-[rgba(255,255,255,0.3)]" },
          { label: "Accounts", value: activeAccounts, icon: Users, color: "text-[#DA4E24]" },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4"
            >
              <div className="flex items-center gap-2 mb-1">
                <Icon className={cn("w-3.5 h-3.5", kpi.color)} />
                <span className="text-[10px] text-[rgba(255,255,255,0.55)] font-heading uppercase">{kpi.label}</span>
              </div>
              <div className="text-xl font-heading font-bold text-white tabular-nums">{kpi.value}</div>
            </div>
          );
        })}
      </div>

      {/* Tab navigation */}
      <div className="flex items-center gap-1 border-b border-[rgba(255,255,255,0.06)] overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-all duration-200 border-b-2 -mb-px whitespace-nowrap",
                active
                  ? "text-white border-[#DA4E24]"
                  : "text-[rgba(255,255,255,0.45)] border-transparent hover:text-[rgba(255,255,255,0.65)]",
              )}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Composer modal */}
      {showComposer && (
        <PostComposer
          accounts={accounts}
          initialDate={composerDate}
          onSave={handleSavePost}
          onCancel={() => {
            setShowComposer(false);
            setComposerDate(null);
          }}
        />
      )}

      {/* Tab content */}
      {tab === "overview" && (
        <div className="space-y-6">
          {/* Quick actions */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              onClick={() => {
                setShowComposer(true);
                setComposerDate(null);
              }}
              className="flex items-center gap-3 p-4 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] hover:border-[rgba(255,255,255,0.15)] transition-all group"
            >
              <div className="p-2 rounded-lg bg-[#DA4E24]/10 text-[#DA4E24]">
                <PenSquare className="w-5 h-5" />
              </div>
              <div className="text-left">
                <h3 className="text-sm font-medium text-white">Compose Post</h3>
                <p className="text-[11px] text-[rgba(255,255,255,0.45)]">Write and schedule content</p>
              </div>
              <ArrowRight className="w-4 h-4 text-[rgba(255,255,255,0.2)] ml-auto group-hover:text-[rgba(255,255,255,0.45)] transition-colors" />
            </button>
            <button
              onClick={() => setTab("analytics")}
              className="flex items-center gap-3 p-4 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] hover:border-[rgba(255,255,255,0.15)] transition-all group"
            >
              <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div className="text-left">
                <h3 className="text-sm font-medium text-white">View Analytics</h3>
                <p className="text-[11px] text-[rgba(255,255,255,0.45)]">Track performance metrics</p>
              </div>
              <ArrowRight className="w-4 h-4 text-[rgba(255,255,255,0.2)] ml-auto group-hover:text-[rgba(255,255,255,0.45)] transition-colors" />
            </button>
            <button
              onClick={() => setTab("accounts")}
              className="flex items-center gap-3 p-4 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] hover:border-[rgba(255,255,255,0.15)] transition-all group"
            >
              <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                <Users className="w-5 h-5" />
              </div>
              <div className="text-left">
                <h3 className="text-sm font-medium text-white">Connect Accounts</h3>
                <p className="text-[11px] text-[rgba(255,255,255,0.45)]">Link social platforms</p>
              </div>
              <ArrowRight className="w-4 h-4 text-[rgba(255,255,255,0.2)] ml-auto group-hover:text-[rgba(255,255,255,0.45)] transition-colors" />
            </button>
          </div>

          {/* Recent posts */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold">
                Recent Posts
              </h3>
              <button
                onClick={() => setTab("list")}
                className="text-xs text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.65)] transition-colors"
              >
                View all
              </button>
            </div>
            {posts.length === 0 ? (
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
                <Send className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
                <h3 className="text-sm font-heading font-semibold text-white mb-1">No posts yet</h3>
                <p className="text-[rgba(255,255,255,0.55)] text-xs mb-4">
                  Create your first post or ask Ultron to generate content for you
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => setShowComposer(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#DA4E24] text-white text-xs font-medium hover:bg-[#E8622C] transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Post
                  </button>
                  <a
                    href="/dashboard/chat?department=creates"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 text-white/60 text-xs font-medium hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Ask Ultron
                  </a>
                </div>
              </div>
            ) : (
              <PostListView
                posts={posts.slice(0, 10)}
                onViewPost={handleViewPost}
                onDeletePost={handleDeletePost}
              />
            )}
          </div>

          {/* Upcoming scheduled */}
          {scheduledCount > 0 && (
            <div>
              <h3 className="text-xs text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold mb-3">
                Upcoming Schedule
              </h3>
              <div className="space-y-2">
                {posts
                  .filter((p) => p.status === "scheduled" && p.scheduled_at)
                  .sort((a, b) => (a.scheduled_at || "").localeCompare(b.scheduled_at || ""))
                  .slice(0, 5)
                  .map((post) => (
                    <div
                      key={post.id}
                      className="flex items-center gap-3 p-3 rounded-xl border border-[rgba(255,255,255,0.06)] bg-white/[0.01]"
                    >
                      <Clock className="w-4 h-4 text-blue-400 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-white truncate">
                          {post.plain_text?.slice(0, 60) || post.title || "Untitled"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        {post.platforms.map((p) => (
                          <span
                            key={p}
                            className="text-[10px] text-white/30 bg-white/5 px-1.5 py-0.5 rounded"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                      <span className="text-[11px] text-[rgba(255,255,255,0.45)] shrink-0">
                        {post.scheduled_at ? new Date(post.scheduled_at).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "calendar" && (
        <ContentCalendarView
          posts={posts}
          onNewPost={(date) => {
            setComposerDate(date || null);
            setShowComposer(true);
          }}
          onViewPost={handleViewPost}
        />
      )}

      {tab === "list" && (
        <PostListView
          posts={posts}
          onViewPost={handleViewPost}
          onDeletePost={handleDeletePost}
        />
      )}

      {tab === "analytics" && (
        <ContentAnalytics
          posts={posts}
          postAnalytics={postAnalytics}
          accounts={accounts}
          accountAnalytics={accountAnalytics}
        />
      )}

      {tab === "automations" && (
        <AutomationRules
          rules={automationRules}
          onSave={handleSaveAutomation}
          onDelete={handleDeleteAutomation}
          onToggle={handleToggleAutomation}
        />
      )}

      {tab === "accounts" && (
        <SocialAccounts
          accounts={accounts}
          onConnect={handleConnectAccount}
          onDisconnect={handleDisconnectAccount}
          onRefresh={handleRefreshAccount}
        />
      )}

      {tab === "queue" && (
        <QueueView posts={posts} onViewPost={handleViewPost} />
      )}

      {tab === "media" && (
        <MediaLibrary
          items={mediaItems}
          onUpload={handleUploadMedia}
          onDelete={handleDeleteMedia}
        />
      )}

      {/* Post detail slide-over */}
      {selectedPost && (
        <PostDetailPanel
          post={selectedPost}
          onClose={() => setSelectedPost(null)}
          onUpdate={handleUpdatePost}
          onDelete={async (id) => {
            await handleDeletePost(id);
            setSelectedPost(null);
          }}
        />
      )}
    </div>
  );
}
