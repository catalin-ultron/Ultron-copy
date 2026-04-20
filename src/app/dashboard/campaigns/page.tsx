"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Campaign } from "@/lib/supabase";
import { formatDate, getStatusColor } from "@/lib/utils";
import {
  Send,
  ArrowRight,
  MessageSquare,
  Mail,
  Eye,
  MessageCircle,
  CalendarCheck,
  Users,
} from "lucide-react";

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCampaigns() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }

      const { data } = await supabase
        .from("outreach_campaigns")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false });

      if (data) setCampaigns(data);
      setLoading(false);
    }
    fetchCampaigns();
  }, []);

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-surface rounded w-40" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-48 bg-surface rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-white">Campaigns</h1>
        <p className="text-text-secondary text-sm mt-1">
          Track your outreach campaigns and engagement metrics
        </p>
      </div>

      {campaigns.length === 0 ? (
        <div className="card p-12 text-center">
          <Send className="w-12 h-12 text-text-tertiary mx-auto mb-4" />
          <h2 className="text-lg font-heading font-semibold text-white mb-2">
            No campaigns yet
          </h2>
          <p className="text-text-secondary text-sm max-w-md mx-auto mb-6">
            Ask Ultron to run outreach campaigns. Campaign tracking will appear here.
          </p>
          <Link
            href="/dashboard/chat?department=sales"
            className="btn-primary inline-flex items-center gap-2 text-sm"
          >
            <MessageSquare className="w-4 h-4" />
            Launch a campaign
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {campaigns.map((campaign) => {
            const openRate = campaign.emails_sent > 0
              ? ((campaign.opens / campaign.emails_sent) * 100).toFixed(1)
              : "0.0";
            const replyRate = campaign.emails_sent > 0
              ? ((campaign.replies / campaign.emails_sent) * 100).toFixed(1)
              : "0.0";

            return (
              <div key={campaign.id} className="card p-5">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="font-heading font-semibold text-white">
                      {campaign.name}
                    </h3>
                    {campaign.target_description && (
                      <p className="text-xs text-text-tertiary mt-1">
                        {campaign.target_description}
                      </p>
                    )}
                  </div>
                  <span className={`badge-${getStatusColor(campaign.status)}`}>
                    {campaign.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                  <div className="text-center p-2 rounded-lg bg-surface">
                    <Users className="w-4 h-4 text-text-tertiary mx-auto mb-1" />
                    <p className="text-lg font-heading font-bold text-white">
                      {campaign.leads_count}
                    </p>
                    <p className="text-[10px] text-text-tertiary uppercase">Leads</p>
                  </div>
                  <div className="text-center p-2 rounded-lg bg-surface">
                    <Mail className="w-4 h-4 text-text-tertiary mx-auto mb-1" />
                    <p className="text-lg font-heading font-bold text-white">
                      {campaign.emails_sent}
                    </p>
                    <p className="text-[10px] text-text-tertiary uppercase">Sent</p>
                  </div>
                  <div className="text-center p-2 rounded-lg bg-surface">
                    <Eye className="w-4 h-4 text-text-tertiary mx-auto mb-1" />
                    <p className="text-lg font-heading font-bold text-white">
                      {openRate}%
                    </p>
                    <p className="text-[10px] text-text-tertiary uppercase">Open Rate</p>
                  </div>
                  <div className="text-center p-2 rounded-lg bg-surface">
                    <MessageCircle className="w-4 h-4 text-text-tertiary mx-auto mb-1" />
                    <p className="text-lg font-heading font-bold text-white">
                      {replyRate}%
                    </p>
                    <p className="text-[10px] text-text-tertiary uppercase">Reply Rate</p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-text-tertiary pt-3 border-t border-border">
                  <div className="flex items-center gap-1">
                    <CalendarCheck className="w-3 h-3" />
                    {campaign.meetings_booked} meetings booked
                  </div>
                  <span>{formatDate(campaign.created_at)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
