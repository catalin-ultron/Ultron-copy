"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { SocialPost, SocialAccount, PostAnalytics, AccountAnalytics, AutomationRule } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  Calendar,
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
  Eye,
  Vault,
} from "lucide-react";
import ContentCalendarView from "@/components/content/ContentCalendarView";
import PostComposer from "@/components/content/PostComposer";
import PostListView from "@/components/content/PostListView";
import ContentAnalytics from "@/components/content/ContentAnalytics";
import AutomationRules from "@/components/content/AutomationRules";
import PostDetailPanel from "@/components/content/PostDetailPanel";
import ConnectAccountsWizard from "@/components/content/ConnectAccountsWizard";
import QueueView from "@/components/content/QueueView";
import { PlatformBadge } from "@/components/content/PlatformIcon";
// formatNumber imported when needed

// ─── Dummy data for populated preview ────────────────────────────────────────

const now = new Date();
const day = (offset: number) => {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return d.toISOString();
};
const past = (offset: number) => day(-offset);

const DUMMY_ACCOUNTS: SocialAccount[] = [
  { id: "da-1", user_id: "demo", provider: "instagram", provider_account_id: "ig-001", username: "ultronhq", display_name: "Ultron HQ", avatar_url: null, access_token: "", refresh_token: null, token_expires_at: null, scopes: ["publish"], status: "active", metadata: {}, last_synced_at: past(1), created_at: past(30), updated_at: past(1) },
  { id: "da-2", user_id: "demo", provider: "linkedin", provider_account_id: "li-001", username: "ultron-inc", display_name: "Ultron Inc.", avatar_url: null, access_token: "", refresh_token: null, token_expires_at: null, scopes: ["publish"], status: "active", metadata: {}, last_synced_at: past(1), created_at: past(28), updated_at: past(1) },
  { id: "da-3", user_id: "demo", provider: "x", provider_account_id: "x-001", username: "ultron_ai", display_name: "Ultron", avatar_url: null, access_token: "", refresh_token: null, token_expires_at: null, scopes: ["publish"], status: "active", metadata: {}, last_synced_at: past(2), created_at: past(25), updated_at: past(2) },
];

const DUMMY_POSTS: SocialPost[] = [
  { id: "dp-1", user_id: "demo", title: null, plain_text: "Just shipped our new AI-powered content scheduler. Write once, publish everywhere. The future of social media management is here. #AI #ContentHub", body: {}, platform_variants: {}, set_id: null, repeat_rule: null, approval_status: "approved" as const, metadata: {}, platforms: ["instagram", "linkedin", "x"], status: "published", scheduled_at: past(3), published_at: past(3), media_urls: [], tags: ["launch", "ai", "product"], publish_results: {}, created_at: past(5), updated_at: past(3) },
  { id: "dp-2", user_id: "demo", title: null, plain_text: "5 ways to 10x your social media engagement without spending a dime on ads. Thread below. 🧵", body: {}, platform_variants: {}, set_id: null, repeat_rule: null, approval_status: "approved" as const, metadata: {}, platforms: ["x"], status: "published", scheduled_at: past(5), published_at: past(5), media_urls: [], tags: ["tips", "engagement"], publish_results: {}, created_at: past(6), updated_at: past(5) },
  { id: "dp-3", user_id: "demo", title: null, plain_text: "Behind the scenes: How we built Ultron's autonomous agent system. Our engineering team breaks down the architecture, the challenges, and the breakthroughs.", body: {}, platform_variants: {}, set_id: null, repeat_rule: null, approval_status: "approved" as const, metadata: {}, platforms: ["linkedin"], status: "published", scheduled_at: past(7), published_at: past(7), media_urls: [], tags: ["engineering", "behindthescenes"], publish_results: {}, created_at: past(8), updated_at: past(7) },
  { id: "dp-4", user_id: "demo", title: null, plain_text: "New case study: How @acme_corp increased their lead pipeline by 340% using Ultron's outreach automation. Full story on our blog.", body: {}, platform_variants: {}, set_id: null, repeat_rule: null, approval_status: "approved" as const, metadata: {}, platforms: ["linkedin", "x"], status: "scheduled", scheduled_at: day(2), published_at: null, media_urls: [], tags: ["casestudy", "results"], publish_results: {}, created_at: past(1), updated_at: past(1) },
  { id: "dp-5", user_id: "demo", title: null, plain_text: "Weekly tip: The best time to post on LinkedIn is Tuesday-Thursday, 8-10 AM. But the BEST time is when YOUR audience is online. Check your analytics!", body: {}, platform_variants: {}, set_id: null, repeat_rule: null, approval_status: "approved" as const, metadata: {}, platforms: ["instagram", "linkedin"], status: "scheduled", scheduled_at: day(4), published_at: null, media_urls: [], tags: ["tips", "linkedin"], publish_results: {}, created_at: past(1), updated_at: past(1) },
  { id: "dp-6", user_id: "demo", title: null, plain_text: "Draft: Announcing our Series A funding round. More details coming soon. Need to finalize numbers with the team before publishing.", body: {}, platform_variants: {}, set_id: null, repeat_rule: null, approval_status: "approved" as const, metadata: {}, platforms: [], status: "draft", scheduled_at: null, published_at: null, media_urls: [], tags: ["announcement"], publish_results: {}, created_at: past(2), updated_at: past(2) },
  { id: "dp-7", user_id: "demo", title: null, plain_text: "We're hiring! Looking for senior engineers, product designers, and growth marketers. Remote-first, competitive comp, meaningful work.", body: {}, platform_variants: {}, set_id: null, repeat_rule: null, approval_status: "approved" as const, metadata: {}, platforms: ["instagram", "linkedin", "x"], status: "draft", scheduled_at: null, published_at: null, media_urls: [], tags: ["hiring", "careers"], publish_results: {}, created_at: past(3), updated_at: past(3) },
  { id: "dp-8", user_id: "demo", title: null, plain_text: "Video content performs 2x better than static images on every platform. Here's our simple framework for creating engaging video in under 10 minutes.", body: {}, platform_variants: {}, set_id: null, repeat_rule: null, approval_status: "approved" as const, metadata: {}, platforms: ["instagram", "tiktok"], status: "published", scheduled_at: past(10), published_at: past(10), media_urls: [], tags: ["video", "tips"], publish_results: {}, created_at: past(12), updated_at: past(10) },
];

const _pa = { user_id: "demo", platform_post_id: null, saves: 0, followers_gained: 0, extra_metrics: {}, created_at: past(2) };
const DUMMY_POST_ANALYTICS: PostAnalytics[] = [
  { id: "pa-1", post_id: "dp-1", platform: "instagram", impressions: 12400, reach: 8900, likes: 342, comments: 28, shares: 56, clicks: 189, engagement_rate: 0.047, measured_at: past(2), ..._pa },
  { id: "pa-2", post_id: "dp-1", platform: "linkedin", impressions: 8700, reach: 6200, likes: 215, comments: 42, shares: 87, clicks: 312, engagement_rate: 0.075, measured_at: past(2), ..._pa },
  { id: "pa-3", post_id: "dp-1", platform: "x", impressions: 23100, reach: 18400, likes: 567, comments: 89, shares: 234, clicks: 445, engagement_rate: 0.058, measured_at: past(2), ..._pa },
  { id: "pa-4", post_id: "dp-2", platform: "x", impressions: 45200, reach: 32100, likes: 1243, comments: 178, shares: 892, clicks: 567, engagement_rate: 0.064, measured_at: past(4), ..._pa },
  { id: "pa-5", post_id: "dp-3", platform: "linkedin", impressions: 6800, reach: 4900, likes: 189, comments: 34, shares: 67, clicks: 234, engagement_rate: 0.077, measured_at: past(6), ..._pa },
  { id: "pa-6", post_id: "dp-8", platform: "instagram", impressions: 18900, reach: 14200, likes: 876, comments: 92, shares: 134, clicks: 378, engagement_rate: 0.078, measured_at: past(9), ..._pa },
  { id: "pa-7", post_id: "dp-8", platform: "tiktok", impressions: 34500, reach: 28700, likes: 2340, comments: 312, shares: 567, clicks: 890, engagement_rate: 0.119, measured_at: past(9), ..._pa },
];

const _aa = { user_id: "demo", engagement: 0, profile_views: 0, extra_metrics: {}, created_at: past(1) };
const DUMMY_ACCOUNT_ANALYTICS: AccountAnalytics[] = [
  { id: "aa-1", social_account_id: "da-1", date: past(1).slice(0, 10), followers: 14200, following: 892, posts_count: 234, impressions: 45000, ..._aa },
  { id: "aa-2", social_account_id: "da-2", date: past(1).slice(0, 10), followers: 8900, following: 456, posts_count: 156, impressions: 28000, ..._aa },
  { id: "aa-3", social_account_id: "da-3", date: past(1).slice(0, 10), followers: 23400, following: 312, posts_count: 892, impressions: 67000, ..._aa },
];

const DUMMY_AUTOMATIONS: AutomationRule[] = [
  { id: "ar-1", user_id: "demo", name: "Cross-post to LinkedIn", description: "Automatically repost high-performing X posts to LinkedIn", trigger_type: "engagement_threshold", trigger_config: { metric: "likes", threshold: 100 }, action_type: "repost", action_config: { target_platform: "linkedin" }, platforms: ["x"], is_active: true, trigger_count: 12, last_triggered_at: past(3), created_at: past(20), updated_at: past(3) },
  { id: "ar-2", user_id: "demo", name: "Engagement alerts", description: "Notify when any post exceeds 500 impressions in 24h", trigger_type: "engagement_threshold", trigger_config: { metric: "impressions", threshold: 500 }, action_type: "notify", action_config: { channel: "slack" }, platforms: ["instagram", "linkedin", "x"], is_active: true, trigger_count: 34, last_triggered_at: past(1), created_at: past(15), updated_at: past(1) },
];

// ─── Page component ──────────────────────────────────────────────────────────

type Tab = "overview" | "creative-bank" | "calendar" | "analytics" | "automations";

export default function ContentPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [demoMode, setDemoMode] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);

  // Real data (from API)
  const [realPosts, setRealPosts] = useState<SocialPost[]>([]);
  const [realAccounts, setRealAccounts] = useState<SocialAccount[]>([]);
  const [realPostAnalytics, setRealPostAnalytics] = useState<PostAnalytics[]>([]);
  const [realAccountAnalytics, setRealAccountAnalytics] = useState<AccountAnalytics[]>([]);
  const [realAutomationRules, setRealAutomationRules] = useState<AutomationRule[]>([]);

  // Track whether user has real content (to hide demo toggle)
  const hasRealContent = realPosts.length > 0;

  // Derived: show demo or real data based on toggle (only after data loaded)
  const showDemo = dataLoaded && demoMode && !hasRealContent;
  const posts = showDemo ? DUMMY_POSTS : realPosts;
  const accounts = showDemo ? DUMMY_ACCOUNTS : realAccounts;
  const postAnalytics = showDemo ? DUMMY_POST_ANALYTICS : realPostAnalytics;
  const accountAnalytics = showDemo ? DUMMY_ACCOUNT_ANALYTICS : realAccountAnalytics;
  const automationRules = showDemo ? DUMMY_AUTOMATIONS : realAutomationRules;

  // Setters that work on real data (used by CRUD operations)
  const setPosts = setRealPosts;
  const setAccounts = setRealAccounts;
  const setAutomationRules = setRealAutomationRules;

  const [loading, setLoading] = useState(true);
  const [showComposer, setShowComposer] = useState(false);
  const [composerDate, setComposerDate] = useState<Date | null>(null);
  const [selectedPost, setSelectedPost] = useState<SocialPost | null>(null);
  const [showAccountsWizard, setShowAccountsWizard] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  // Auto-switch to live when user starts creating content
  const goLive = useCallback(() => { setDemoMode(false); }, []);

  // Load real data
  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      setUserId(session.user.id);

      const headers: Record<string, string> = session.access_token
        ? { Authorization: `Bearer ${session.access_token}` }
        : {};

      try {
        const [postsRes, accountsRes, analyticsRes, automationsRes] = await Promise.all([
          fetch("/api/content/posts", { headers }).then((r) => r.json()).catch(() => ({})),
          fetch("/api/content/accounts", { headers }).then((r) => r.json()).catch(() => ({})),
          fetch("/api/content/analytics?days=90", { headers }).then((r) => r.json()).catch(() => ({})),
          fetch("/api/content/automations", { headers }).then((r) => r.json()).catch(() => ({})),
        ]);

        if (postsRes.posts?.length) { setRealPosts(postsRes.posts); }
        else { setDemoMode(true); } // Only show demo if user has no real posts
        if (accountsRes.accounts?.length) setRealAccounts(accountsRes.accounts);
        if (analyticsRes.postAnalytics?.length) setRealPostAnalytics(analyticsRes.postAnalytics);
        if (analyticsRes.accountAnalytics?.length) setRealAccountAnalytics(analyticsRes.accountAnalytics);
        if (automationsRes.rules?.length) setRealAutomationRules(automationsRes.rules);
      } catch {
        setDemoMode(true); // Show demo on error
      }
      setDataLoaded(true);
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
            setRealPosts((prev) => [payload.new as SocialPost, ...prev]);
            setDemoMode(false);
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as SocialPost;
            setRealPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
            if (selectedPost?.id === updated.id) setSelectedPost(updated);
          } else if (payload.eventType === "DELETE") {
            const deleted = payload.old as { id: string };
            setRealPosts((prev) => prev.filter((p) => p.id !== deleted.id));
            if (selectedPost?.id === deleted.id) setSelectedPost(null);
          }
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, selectedPost?.id]);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const { data: { session } } = await supabase.auth.getSession();
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (session?.access_token) h.Authorization = `Bearer ${session.access_token}`;
    return h;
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
    const res = await fetch("/api/content/posts", { method: "POST", headers, body: JSON.stringify(post) });
    const { post: newPost } = await res.json();
    if (newPost) { setPosts((prev) => [newPost, ...prev]); goLive(); }
    setShowComposer(false);
    setComposerDate(null);
  }, [getAuthHeaders, goLive]);

  const handleDeletePost = useCallback(async (id: string) => {
    const headers = await getAuthHeaders();
    await fetch(`/api/content/posts/${id}`, { method: "DELETE", headers });
    setPosts((prev) => prev.filter((p) => p.id !== id));
  }, [getAuthHeaders]);

  const handleUpdatePost = useCallback(async (id: string, updates: Partial<SocialPost>) => {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/content/posts/${id}`, { method: "PATCH", headers, body: JSON.stringify(updates) });
    const { post: updated } = await res.json();
    if (updated) {
      setPosts((prev) => prev.map((p) => (p.id === id ? updated : p)));
      setSelectedPost(updated);
    }
  }, [getAuthHeaders]);

  // Automation CRUD
  const handleSaveAutomation = useCallback(async (rule: Partial<AutomationRule>) => {
    const headers = await getAuthHeaders();
    const res = await fetch("/api/content/automations", { method: "POST", headers, body: JSON.stringify(rule) });
    const { rule: saved } = await res.json();
    if (!saved) return;
    setAutomationRules((prev) => {
      const idx = prev.findIndex((r) => r.id === saved.id);
      if (idx >= 0) { const next = [...prev]; next[idx] = saved; return next; }
      return [saved, ...prev];
    });
  }, [getAuthHeaders]);

  const handleDeleteAutomation = useCallback(async (id: string) => {
    const headers = await getAuthHeaders();
    await fetch(`/api/content/automations?id=${id}`, { method: "DELETE", headers });
    setAutomationRules((prev) => prev.filter((r) => r.id !== id));
  }, [getAuthHeaders]);

  const handleToggleAutomation = useCallback(async (id: string, active: boolean) => {
    const headers = await getAuthHeaders();
    await fetch("/api/content/automations", { method: "PATCH", headers, body: JSON.stringify({ id, is_active: active }) });
    setAutomationRules((prev) => prev.map((r) => (r.id === id ? { ...r, is_active: active } : r)));
  }, [getAuthHeaders]);

  // Account handlers — redirect to OAuth consent screen
  const handleConnectAccount = useCallback((provider: string) => {
    const oauthProviders = ["x", "twitter", "tiktok", "linkedin", "instagram", "facebook"];
    const key = provider.toLowerCase() === "twitter" ? "x" : provider.toLowerCase();
    if (oauthProviders.includes(key)) {
      window.location.href = `/api/auth/social/connect?provider=${key}`;
    } else if (key === "telegram") {
      window.open("https://t.me/ultron_biz_bot", "_blank");
    } else {
      alert(`${provider} connection coming soon.`);
    }
  }, []);

  const handleDisconnectAccount = useCallback(async (id: string) => {
    const headers = await getAuthHeaders();
    await fetch(`/api/content/accounts?id=${id}`, { method: "DELETE", headers });
    setAccounts((prev) => prev.filter((a) => a.id !== id));
  }, [getAuthHeaders]);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handleRefreshAccount = useCallback(async (_: string) => {
    // TODO: re-sync account data via OAuth refresh
  }, []);

  const handleViewPost = useCallback((post: SocialPost) => { setSelectedPost(post); }, []);

  // Stats
  const publishedCount = posts.filter((p) => p.status === "published").length;
  const scheduledCount = posts.filter((p) => p.status === "scheduled").length;
  const draftCount = posts.filter((p) => p.status === "draft").length;
  const activeAccounts = accounts.filter((a) => a.status === "active").length;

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
    { key: "creative-bank", label: "Creative Bank", icon: Vault },
    { key: "calendar", label: "Calendar", icon: Calendar },
    { key: "analytics", label: "Analytics", icon: BarChart3 },
    { key: "automations", label: "Automations", icon: Zap },
  ];

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">Content Hub</h1>
          <p className="text-[rgba(255,255,255,0.85)] text-sm mt-1">
            Schedule, publish, and analyze your social media content
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Demo / Live toggle — only shown when user has no real content */}
          {!hasRealContent && (
            <button
              onClick={() => setDemoMode(!demoMode)}
              className="flex items-center gap-2.5 group"
            >
              <span className="text-xs text-[rgba(255,255,255,0.6)] font-medium">
                {demoMode ? "Demo" : "Live"}
              </span>
              <div className={cn(
                "relative w-9 h-5 rounded-full transition-colors",
                demoMode ? "bg-[rgba(255,255,255,0.15)]" : "bg-emerald-500/40",
              )}>
                <div className={cn(
                  "absolute top-0.5 w-4 h-4 rounded-full transition-all shadow-sm",
                  demoMode ? "left-0.5 bg-white/70" : "left-[18px] bg-emerald-400",
                )} />
              </div>
            </button>
          )}
          <button
            onClick={() => { setShowComposer(true); setComposerDate(null); goLive(); }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-white text-sm transition-all duration-200 bg-[#DA4E24] hover:bg-[#E8622C] hover:shadow-[0_0_24px_rgba(218,78,36,0.25)]"
          >
            <Plus className="w-4 h-4" />
            New Post
          </button>
        </div>
      </div>

      {/* Demo mode banner — only when in demo mode and no real content */}
      {demoMode && !hasRealContent && (
        <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)]">
          <Eye className="w-4 h-4 text-[rgba(255,255,255,0.5)] shrink-0" />
          <span className="text-xs text-[rgba(255,255,255,0.7)]">
            You&apos;re viewing <span className="text-white font-medium">demo data</span> to preview what the Content Hub looks like with content. Create a post or connect an account to switch to your real data.
          </span>
          <button
            onClick={goLive}
            className="ml-auto text-xs text-[#DA4E24] hover:text-[#E8622C] font-medium whitespace-nowrap transition-colors"
          >
            Switch to Live
          </button>
        </div>
      )}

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
            <div key={kpi.label} className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
              <div className="flex items-center gap-2 mb-1">
                <Icon className={cn("w-3.5 h-3.5", kpi.color)} />
                <span className="text-[10px] text-[rgba(255,255,255,0.85)] font-heading uppercase">{kpi.label}</span>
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
                  : "text-[rgba(255,255,255,0.85)] border-transparent hover:text-white",
              )}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Composer */}
      {showComposer && (
        <PostComposer
          accounts={accounts}
          initialDate={composerDate}
          onSave={handleSavePost}
          onCancel={() => { setShowComposer(false); setComposerDate(null); }}
        />
      )}

      {/* Tab content */}
      {tab === "overview" && (
        <div className="space-y-6">
          {/* Quick actions */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              onClick={() => { setShowComposer(true); setComposerDate(null); }}
              className="flex items-center gap-3 p-4 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] hover:border-[rgba(255,255,255,0.15)] transition-all group"
            >
              <div className="p-2 rounded-lg bg-[#DA4E24]/10 text-[#DA4E24]">
                <PenSquare className="w-5 h-5" />
              </div>
              <div className="text-left">
                <h3 className="text-sm font-medium text-white">Compose Post</h3>
                <p className="text-[11px] text-[rgba(255,255,255,0.85)]">Write and schedule content</p>
              </div>
              <ArrowRight className="w-4 h-4 text-[rgba(255,255,255,0.45)] ml-auto group-hover:text-[rgba(255,255,255,0.70)] transition-colors" />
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
                <p className="text-[11px] text-[rgba(255,255,255,0.85)]">Track performance metrics</p>
              </div>
              <ArrowRight className="w-4 h-4 text-[rgba(255,255,255,0.45)] ml-auto group-hover:text-[rgba(255,255,255,0.70)] transition-colors" />
            </button>
            <button
              onClick={() => setShowAccountsWizard(true)}
              className="flex items-center gap-3 p-4 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] hover:border-[rgba(255,255,255,0.15)] transition-all group"
            >
              <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                <Users className="w-5 h-5" />
              </div>
              <div className="text-left">
                <h3 className="text-sm font-medium text-white">Connect Accounts</h3>
                <p className="text-[11px] text-[rgba(255,255,255,0.85)]">Link social platforms</p>
              </div>
              <ArrowRight className="w-4 h-4 text-[rgba(255,255,255,0.45)] ml-auto group-hover:text-[rgba(255,255,255,0.70)] transition-colors" />
            </button>
          </div>

          {/* Recent posts */}
          <div>
            <h3 className="text-xs text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-3">
              Recent Posts
            </h3>
            {posts.length === 0 ? (
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
                <Send className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
                <h3 className="text-sm font-heading font-semibold text-white mb-1">No posts yet</h3>
                <p className="text-[rgba(255,255,255,0.85)] text-xs mb-4">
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
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[rgba(255,255,255,0.05)] text-[rgba(255,255,255,0.8)] text-xs font-medium hover:text-white hover:bg-[rgba(255,255,255,0.1)] transition-colors"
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
              <h3 className="text-xs text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-3">
                Upcoming Schedule
              </h3>
              <div className="space-y-2">
                {posts
                  .filter((p) => p.status === "scheduled" && p.scheduled_at)
                  .sort((a, b) => (a.scheduled_at || "").localeCompare(b.scheduled_at || ""))
                  .slice(0, 5)
                  .map((post) => (
                    <button
                      key={post.id}
                      onClick={() => handleViewPost(post)}
                      className="w-full flex items-center gap-3 p-3 rounded-xl border border-[rgba(255,255,255,0.06)] bg-white/[0.01] hover:border-[rgba(255,255,255,0.12)] transition-all text-left"
                    >
                      <Clock className="w-4 h-4 text-blue-400 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-white truncate">
                          {post.plain_text?.slice(0, 60) || post.title || "Untitled"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        {post.platforms.map((p) => (
                          <PlatformBadge key={p} provider={p} />
                        ))}
                      </div>
                      <span className="text-[11px] text-[rgba(255,255,255,0.85)] shrink-0">
                        {post.scheduled_at ? new Date(post.scheduled_at).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "creative-bank" && (
        <QueueView
          posts={posts}
          onViewPost={handleViewPost}
        />
      )}

      {tab === "calendar" && (
        <ContentCalendarView
          posts={posts}
          onNewPost={(date) => { setComposerDate(date || null); setShowComposer(true); }}
          onViewPost={handleViewPost}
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

      {/* Post detail slide-over */}
      {selectedPost && (
        <PostDetailPanel
          post={selectedPost}
          onClose={() => setSelectedPost(null)}
          onUpdate={handleUpdatePost}
          onDelete={async (id) => { await handleDeletePost(id); setSelectedPost(null); }}
        />
      )}

      {/* Accounts wizard */}
      {showAccountsWizard && (
        <ConnectAccountsWizard
          accounts={accounts}
          onConnect={handleConnectAccount}
          onDisconnect={handleDisconnectAccount}
          onRefresh={handleRefreshAccount}
          onClose={() => setShowAccountsWizard(false)}
        />
      )}
    </div>
  );
}
