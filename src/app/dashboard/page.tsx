"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import KPICard from "@/components/KPICard";
import { formatCurrency, formatRelativeTime } from "@/lib/utils";
import {
  Users,
  Handshake,
  FileText,
  Bot,
  Search,
  PenTool,
  Cpu,
  ArrowRight,
  MessageSquare,
} from "lucide-react";

type DashboardStats = {
  totalLeads: number;
  activeDeals: number;
  pipelineValue: number;
  contentPieces: number;
  activeAgents: number;
};

type ActivityItem = {
  id: string;
  content: string;
  role: string;
  created_at: string;
  conversation_title: string | null;
  department: string | null;
};

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats>({
    totalLeads: 0,
    activeDeals: 0,
    pipelineValue: 0,
    contentPieces: 0,
    activeAgents: 0,
  });
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchDashboardData() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;

        const [leadsRes, dealsRes, contentRes, agentsRes, messagesRes] = await Promise.all([
          supabase.from("leads").select("id", { count: "exact", head: true }),
          supabase.from("deals").select("value, stage").not("stage", "in", '("won","lost")'),
          supabase.from("content").select("id", { count: "exact", head: true }),
          supabase.from("agents").select("id", { count: "exact", head: true }).eq("status", "active"),
          supabase
            .from("messages")
            .select("id, content, role, created_at, conversation_id")
            .order("created_at", { ascending: false })
            .limit(10),
        ]);

        const pipelineValue = dealsRes.data?.reduce((sum, d) => sum + (Number(d.value) || 0), 0) || 0;

        setStats({
          totalLeads: leadsRes.count || 0,
          activeDeals: dealsRes.data?.length || 0,
          pipelineValue,
          contentPieces: contentRes.count || 0,
          activeAgents: agentsRes.count || 0,
        });

        if (messagesRes.data) {
          setActivity(
            messagesRes.data.map((m) => ({
              id: m.id,
              content: m.content,
              role: m.role,
              created_at: m.created_at,
              conversation_title: null,
              department: null,
            }))
          );
        }
      } catch (err) {
        console.error("Failed to fetch dashboard data:", err);
      } finally {
        setLoading(false);
      }
    }

    fetchDashboardData();
  }, []);

  const quickActions = [
    {
      label: "Find Leads",
      description: "Discover and research prospects",
      icon: Search,
      href: "/dashboard/chat?department=sales",
      accent: "primary" as const,
    },
    {
      label: "Write Content",
      description: "Generate platform-ready content",
      icon: PenTool,
      href: "/dashboard/chat?department=creates",
      accent: "secondary" as const,
    },
    {
      label: "Deploy Agent",
      description: "Launch an AI automation agent",
      icon: Cpu,
      href: "/dashboard/chat?department=builds",
      accent: "success" as const,
    },
  ];

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-surface rounded w-48" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-32 bg-surface rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-heading font-bold text-text-primary">
          Command Center
        </h1>
        <p className="text-text-secondary text-sm mt-1">
          Overview of your AI business operations
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          title="Total Leads"
          value={stats.totalLeads}
          icon={Users}
          accent="primary"
        />
        <KPICard
          title="Active Deals"
          value={stats.activeDeals}
          subtitle={formatCurrency(stats.pipelineValue) + " pipeline"}
          icon={Handshake}
          accent="secondary"
        />
        <KPICard
          title="Content Pieces"
          value={stats.contentPieces}
          icon={FileText}
          accent="warning"
        />
        <KPICard
          title="Active Agents"
          value={stats.activeAgents}
          icon={Bot}
          accent="success"
        />
      </div>

      {/* Quick Actions */}
      <div>
        <h2 className="text-lg font-heading font-semibold text-text-primary mb-4">
          Quick Actions
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            const colorMap = {
              primary: "border-primary/20 hover:border-primary/40",
              secondary: "border-secondary/20 hover:border-secondary/40",
              success: "border-success/20 hover:border-success/40",
            };
            const iconColorMap = {
              primary: "text-primary bg-primary/10",
              secondary: "text-secondary bg-secondary/10",
              success: "text-success bg-success/10",
            };
            return (
              <Link
                key={action.label}
                href={action.href}
                className={`glass-card rounded-xl p-5 transition-all duration-300 group ${colorMap[action.accent]}`}
              >
                <div className={`inline-flex p-2.5 rounded-lg mb-3 ${iconColorMap[action.accent]}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-heading font-semibold text-text-primary mb-1">
                  {action.label}
                </h3>
                <p className="text-sm text-text-secondary">{action.description}</p>
                <div className="flex items-center gap-1 mt-3 text-xs text-text-tertiary group-hover:text-text-secondary transition-colors">
                  Open chat <ArrowRight className="w-3 h-3" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Recent Activity */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-heading font-semibold text-text-primary">
            Recent Activity
          </h2>
          <Link
            href="/dashboard/chat"
            className="text-sm text-text-tertiary hover:text-primary transition-colors"
          >
            View all
          </Link>
        </div>
        <div className="glass-card rounded-xl divide-y divide-border">
          {activity.length === 0 ? (
            <div className="p-8 text-center">
              <MessageSquare className="w-10 h-10 text-text-tertiary mx-auto mb-3" />
              <p className="text-text-secondary font-medium">No activity yet</p>
              <p className="text-text-tertiary text-sm mt-1">
                Start a conversation with Ultron to see your activity here
              </p>
              <Link
                href="/dashboard/chat"
                className="btn-primary inline-flex items-center gap-2 mt-4 text-sm"
              >
                Open Chat <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            activity.map((item) => (
              <div key={item.id} className="px-5 py-3.5 flex items-start gap-3">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                  item.role === "assistant" ? "bg-primary/10" : "bg-surface"
                }`}>
                  {item.role === "assistant" ? (
                    <Bot className="w-3.5 h-3.5 text-primary" />
                  ) : (
                    <MessageSquare className="w-3.5 h-3.5 text-text-tertiary" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-text-primary truncate">{item.content}</p>
                  <p className="text-xs text-text-tertiary mt-0.5">
                    {formatRelativeTime(item.created_at)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
