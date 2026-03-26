"use client";

import { useState, useMemo } from "react";
import { SocialPost, PostAnalytics, SocialAccount, AccountAnalytics } from "@/lib/supabase";
import { cn, formatNumber } from "@/lib/utils";
import { PlatformIcon, getPlatformMeta } from "./PlatformIcon";
import {
  TrendingUp,
  TrendingDown,
  Eye,
  Heart,
  MessageCircle,
  Share2,
  MousePointer,
  Users,
  BarChart3,
  ArrowUpRight,
} from "lucide-react";

type Props = {
  posts: SocialPost[];
  postAnalytics: PostAnalytics[];
  accounts: SocialAccount[];
  accountAnalytics: AccountAnalytics[];
};

export default function ContentAnalytics({ posts, postAnalytics, accounts, accountAnalytics }: Props) {
  const [timeRange, setTimeRange] = useState<7 | 30 | 90>(30);

  const cutoff = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - timeRange);
    return d.toISOString();
  }, [timeRange]);

  const recentAnalytics = postAnalytics.filter((a) => a.measured_at >= cutoff);

  const totals = useMemo(() => {
    return recentAnalytics.reduce(
      (acc, a) => ({
        impressions: acc.impressions + a.impressions,
        likes: acc.likes + a.likes,
        comments: acc.comments + a.comments,
        shares: acc.shares + a.shares,
        clicks: acc.clicks + a.clicks,
        reach: acc.reach + a.reach,
      }),
      { impressions: 0, likes: 0, comments: 0, shares: 0, clicks: 0, reach: 0 },
    );
  }, [recentAnalytics]);

  const avgEngagement = recentAnalytics.length > 0
    ? recentAnalytics.reduce((sum, a) => sum + a.engagement_rate, 0) / recentAnalytics.length
    : 0;

  const publishedCount = posts.filter((p) => p.status === "published" && p.published_at && p.published_at >= cutoff).length;

  const topPosts = useMemo(() => {
    const postMap = new Map(posts.map((p) => [p.id, p]));
    const grouped = new Map<string, { post: SocialPost; total: number }>();
    recentAnalytics.forEach((a) => {
      const p = postMap.get(a.post_id);
      if (!p) return;
      const existing = grouped.get(a.post_id);
      const score = a.likes + a.comments * 2 + a.shares * 3 + a.clicks;
      if (existing) {
        existing.total += score;
      } else {
        grouped.set(a.post_id, { post: p, total: score });
      }
    });
    return [...grouped.values()].sort((a, b) => b.total - a.total).slice(0, 5);
  }, [posts, recentAnalytics]);

  const platformBreakdown = useMemo(() => {
    const map = new Map<string, { impressions: number; likes: number; posts: number }>();
    recentAnalytics.forEach((a) => {
      const existing = map.get(a.platform) || { impressions: 0, likes: 0, posts: 0 };
      existing.impressions += a.impressions;
      existing.likes += a.likes;
      existing.posts += 1;
      map.set(a.platform, existing);
    });
    return [...map.entries()]
      .map(([platform, data]) => ({ platform, ...data }))
      .sort((a, b) => b.impressions - a.impressions);
  }, [recentAnalytics]);

  const kpiCards = [
    { label: "Impressions", value: totals.impressions, icon: Eye, color: "text-blue-400" },
    { label: "Engagement", value: `${(avgEngagement * 100).toFixed(1)}%`, icon: Heart, color: "text-pink-400" },
    { label: "Clicks", value: totals.clicks, icon: MousePointer, color: "text-emerald-400" },
    { label: "Posts Published", value: publishedCount, icon: BarChart3, color: "text-[#DA4E24]" },
  ];

  return (
    <div className="space-y-6">
      {/* Time range */}
      <div className="flex items-center gap-1 p-1 bg-white/[0.03] rounded-lg border border-[rgba(255,255,255,0.06)] self-start w-fit">
        {([7, 30, 90] as const).map((d) => (
          <button
            key={d}
            onClick={() => setTimeRange(d)}
            className={cn(
              "px-3 py-1 rounded-md text-xs font-medium transition-colors",
              timeRange === d ? "bg-white/10 text-white" : "text-white/40 hover:text-white/60",
            )}
          >
            {d}d
          </button>
        ))}
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4"
            >
              <div className="flex items-center gap-2 mb-2">
                <Icon className={cn("w-4 h-4", kpi.color)} />
                <span className="text-[11px] text-white/40 uppercase tracking-wider font-heading font-semibold">
                  {kpi.label}
                </span>
              </div>
              <p className="text-2xl font-heading font-bold text-white tabular-nums">
                {typeof kpi.value === "number" ? formatNumber(kpi.value) : kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Two column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Platform breakdown */}
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-5">
          <h3 className="text-sm font-heading font-semibold text-white mb-4">Platform Performance</h3>
          {platformBreakdown.length === 0 ? (
            <p className="text-xs text-white/30 text-center py-6">No platform data yet</p>
          ) : (
            <div className="space-y-3">
              {platformBreakdown.map((p) => {
                const meta = getPlatformMeta(p.platform);
                const maxImpressions = Math.max(...platformBreakdown.map((x) => x.impressions), 1);
                return (
                  <div key={p.platform} className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <PlatformIcon provider={p.platform} size="xs" />
                        <span className="text-xs text-white/80">{meta.label}</span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-white/50">
                        <span>{formatNumber(p.impressions)} views</span>
                        <span>{formatNumber(p.likes)} likes</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${(p.impressions / maxImpressions) * 100}%`,
                          backgroundColor: meta.color,
                          opacity: 0.6,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top posts */}
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-5">
          <h3 className="text-sm font-heading font-semibold text-white mb-4">Top Performing Posts</h3>
          {topPosts.length === 0 ? (
            <p className="text-xs text-white/30 text-center py-6">No post data yet</p>
          ) : (
            <div className="space-y-3">
              {topPosts.map(({ post, total }, i) => (
                <div
                  key={post.id}
                  className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-white/[0.02] transition-colors"
                >
                  <span className="text-[11px] font-bold text-white/30 w-4 pt-0.5">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-white truncate">{post.plain_text?.slice(0, 60) || post.title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      {post.platforms.map((p) => (
                        <PlatformIcon key={p} provider={p} size="xs" />
                      ))}
                      <span className="text-[10px] text-white/30">
                        Score: {formatNumber(total)}
                      </span>
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400/50 shrink-0" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Account stats */}
      {accounts.length > 0 && (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-5">
          <h3 className="text-sm font-heading font-semibold text-white mb-4">Connected Accounts</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {accounts.filter((a) => a.status === "active").map((account) => {
              const latestAnalytics = accountAnalytics
                .filter((aa) => aa.social_account_id === account.id)
                .sort((a, b) => b.date.localeCompare(a.date))[0];

              return (
                <div
                  key={account.id}
                  className="flex items-center gap-3 p-3 rounded-lg border border-[rgba(255,255,255,0.06)] bg-white/[0.01]"
                >
                  <PlatformIcon provider={account.provider} size="md" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-white font-medium truncate">
                      {account.display_name || account.username}
                    </p>
                    <p className="text-[11px] text-white/40">
                      {getPlatformMeta(account.provider).label}
                    </p>
                  </div>
                  {latestAnalytics && (
                    <div className="text-right">
                      <p className="text-sm font-heading font-bold text-white tabular-nums">
                        {formatNumber(latestAnalytics.followers)}
                      </p>
                      <p className="text-[10px] text-white/30">followers</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
