"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Deal } from "@/lib/supabase";
import DealPipeline from "@/components/DealPipeline";
import { formatCurrency } from "@/lib/utils";
import {
  Handshake,
  ArrowRight,
  MessageSquare,
  DollarSign,
  TrendingUp,
  Target,
} from "lucide-react";

export default function DealsPage() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDeals = useCallback(async () => {
    const { data } = await supabase
      .from("deals")
      .select("*")
      .order("created_at", { ascending: false });

    if (data) setDeals(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchDeals();
  }, [fetchDeals]);

  const totalPipeline = deals
    .filter((d) => !["won", "lost"].includes(d.stage))
    .reduce((sum, d) => sum + (Number(d.value) || 0), 0);

  const weightedPipeline = deals
    .filter((d) => !["won", "lost"].includes(d.stage))
    .reduce((sum, d) => sum + (Number(d.value) || 0) * (d.probability / 100), 0);

  const wonDeals = deals.filter((d) => d.stage === "won");
  const wonValue = wonDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0);

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-surface rounded w-32" />
          <div className="h-96 bg-surface rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-text-primary">Deal Pipeline</h1>
        <p className="text-text-secondary text-sm mt-1">
          Track and manage your sales pipeline with Deal Closer
        </p>
      </div>

      {deals.length === 0 ? (
        <div className="glass-card rounded-xl p-12 text-center">
          <Handshake className="w-12 h-12 text-text-tertiary mx-auto mb-4" />
          <h2 className="text-lg font-heading font-semibold text-text-primary mb-2">
            No deals yet
          </h2>
          <p className="text-text-secondary text-sm max-w-md mx-auto mb-6">
            Tell Ultron about your prospects. Deals will appear in your pipeline automatically.
          </p>
          <Link
            href="/dashboard/chat?department=sales"
            className="btn-primary inline-flex items-center gap-2 text-sm"
          >
            <MessageSquare className="w-4 h-4" />
            Start closing deals
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <>
          {/* Pipeline summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="glass-card rounded-xl p-4 flex items-center gap-4">
              <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/20">
                <DollarSign className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-xs text-text-tertiary uppercase">Total Pipeline</p>
                <p className="text-lg font-heading font-bold text-text-primary">
                  {formatCurrency(totalPipeline)}
                </p>
              </div>
            </div>
            <div className="glass-card rounded-xl p-4 flex items-center gap-4">
              <div className="p-2.5 rounded-lg bg-secondary/10 border border-secondary/20">
                <TrendingUp className="w-5 h-5 text-secondary" />
              </div>
              <div>
                <p className="text-xs text-text-tertiary uppercase">Weighted Pipeline</p>
                <p className="text-lg font-heading font-bold text-text-primary">
                  {formatCurrency(weightedPipeline)}
                </p>
              </div>
            </div>
            <div className="glass-card rounded-xl p-4 flex items-center gap-4">
              <div className="p-2.5 rounded-lg bg-success/10 border border-success/20">
                <Target className="w-5 h-5 text-success" />
              </div>
              <div>
                <p className="text-xs text-text-tertiary uppercase">Won</p>
                <p className="text-lg font-heading font-bold text-text-primary">
                  {formatCurrency(wonValue)} ({wonDeals.length})
                </p>
              </div>
            </div>
          </div>

          {/* Kanban */}
          <DealPipeline deals={deals} onUpdate={fetchDeals} />
        </>
      )}
    </div>
  );
}
