"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { DollarSign, TrendingUp, Package, RefreshCw, Clock, Check } from "lucide-react";

interface McRevenue {
  id: string;
  user_id: string;
  date: string;
  amount: number;
  product: string;
  source: string;
  stripe_payment_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface RevenueTrackerProps {
  userId: string;
}

const AUTO_SYNC_INTERVAL = 5 * 60 * 1000; // 5 minutes

export function RevenueTracker({ userId }: RevenueTrackerProps) {
  const [entries, setEntries] = useState<McRevenue[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [autoSync, setAutoSync] = useState(false);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);

  const fetchEntries = useCallback(async () => {
    const { data } = await supabase
      .from("mc_revenue")
      .select("*")
      .eq("user_id", userId)
      .order("date", { ascending: false });
    setEntries(data || []);
  }, [userId]);

  useEffect(() => {
    async function load() {
      await fetchEntries();
      setLoading(false);
    }
    load();
  }, [fetchEntries]);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/mc/revenue/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) {
        await fetchEntries();
        setLastSynced(new Date());
      }
    } catch (err) {
      console.error("Sync error:", err);
    } finally {
      setSyncing(false);
    }
  }, [userId, fetchEntries]);

  // Auto-sync interval
  useEffect(() => {
    if (!autoSync) return;
    const interval = setInterval(handleSync, AUTO_SYNC_INTERVAL);
    // Sync immediately when enabled
    handleSync();
    return () => clearInterval(interval);
  }, [autoSync, handleSync]);

  const stats = useMemo(() => {
    const total = entries.reduce((sum, e) => sum + e.amount, 0) / 100;
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const last24h = entries
      .filter((e) => new Date(e.created_at) > dayAgo)
      .reduce((sum, e) => sum + e.amount, 0) / 100;
    const last7d = entries
      .filter((e) => new Date(e.created_at) > weekAgo)
      .reduce((sum, e) => sum + e.amount, 0) / 100;
    const products = new Set(entries.map((e) => e.product)).size;
    return { total, last24h, last7d, products, transactions: entries.length };
  }, [entries]);

  const productBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    entries.forEach((e) => {
      map.set(e.product, (map.get(e.product) || 0) + e.amount);
    });
    const sorted = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    const maxVal = sorted.length > 0 ? sorted[0][1] : 1;
    return sorted.slice(0, 5).map(([name, amount]) => ({
      name,
      amount: amount / 100,
      pct: (amount / maxVal) * 100,
    }));
  }, [entries]);

  if (loading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-20 bg-[rgba(255,255,255,0.04)] rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
          <div className="flex items-center gap-2 mb-1">
            <DollarSign className="w-3.5 h-3.5 text-white" />
            <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase">Total Revenue</span>
          </div>
          <div className="text-xl font-heading font-bold text-white">${stats.total.toLocaleString()}</div>
        </div>
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className="w-3.5 h-3.5 text-white" />
            <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase">Last 24h</span>
          </div>
          <div className="text-xl font-heading font-bold text-white">${stats.last24h.toLocaleString()}</div>
        </div>
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className="w-3.5 h-3.5 text-[#34C759]" />
            <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase">Last 7d</span>
          </div>
          <div className="text-xl font-heading font-bold text-white">${stats.last7d.toLocaleString()}</div>
        </div>
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
          <div className="flex items-center gap-2 mb-1">
            <Package className="w-3.5 h-3.5 text-white" />
            <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase">Products</span>
          </div>
          <div className="text-xl font-heading font-bold text-white">{stats.products}</div>
        </div>
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
          <div className="flex items-center gap-2 mb-1">
            <RefreshCw className={`w-3.5 h-3.5 text-white ${syncing ? "animate-spin" : ""}`} />
            <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase">Transactions</span>
          </div>
          <div className="text-xl font-heading font-bold text-white">{stats.transactions}</div>
        </div>
      </div>

      {/* Sync Controls */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {/* Auto-sync toggle */}
          <button
            onClick={() => setAutoSync(!autoSync)}
            className={`flex items-center gap-2 border rounded-xl px-4 py-2 text-xs transition-colors ${
              autoSync
                ? "border-[rgba(52,199,89,0.3)] bg-[rgba(52,199,89,0.08)] text-[#34C759]"
                : "border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)]"
            }`}
          >
            {autoSync ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
            {autoSync ? "Auto-sync ON (5 min)" : "Enable Auto-sync"}
          </button>

          {lastSynced && (
            <span className="text-[10px] text-[rgba(255,255,255,0.25)]">
              Last synced: {lastSynced.toLocaleTimeString()}
            </span>
          )}
        </div>

        <button
          onClick={handleSync}
          disabled={syncing}
          className="flex items-center gap-2 border border-[rgba(255,255,255,0.08)] rounded-xl px-4 py-2 text-xs text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing..." : "Sync Stripe"}
        </button>
      </div>

      {/* Product Breakdown */}
      {productBreakdown.length > 0 && (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
          <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase mb-4">Product Breakdown</h3>
          <div className="space-y-3">
            {productBreakdown.map((p) => (
              <div key={p.name}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-[rgba(255,255,255,0.6)]">{p.name}</span>
                  <span className="text-xs font-heading text-white">${p.amount.toLocaleString()}</span>
                </div>
                <div className="h-1.5 bg-[rgba(255,255,255,0.04)] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#DA4E24] to-[#FF8918]"
                    style={{ width: `${p.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Transactions */}
      <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
        <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase mb-4">Recent Transactions</h3>
        <div className="space-y-2">
          {entries.slice(0, 10).map((entry) => (
            <div key={entry.id} className="flex items-center justify-between py-1.5 border-b border-[rgba(255,255,255,0.04)] last:border-0">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-white">{entry.product}</span>
                  <span className="text-[10px] text-[rgba(255,255,255,0.3)]">{entry.source}</span>
                </div>
                <span className="text-[10px] text-[rgba(255,255,255,0.2)]">{new Date(entry.date).toLocaleDateString()}</span>
              </div>
              <span className="text-sm font-heading text-white">${(entry.amount / 100).toFixed(2)}</span>
            </div>
          ))}
          {entries.length === 0 && (
            <p className="text-xs text-[rgba(255,255,255,0.2)] text-center py-4">No revenue data yet. Click &quot;Sync Stripe&quot; to import.</p>
          )}
        </div>
      </div>
    </div>
  );
}
