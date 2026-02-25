"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { McBuildQueueItem } from "@/lib/supabase";

type QueuePriority = "P0" | "P1" | "P2";
type QueueStatus = "queued" | "in_progress" | "shipped";

const statusStyles: Record<QueueStatus, string> = {
  queued: "text-[rgba(255,255,255,0.6)] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.04)]",
  in_progress: "text-[#FFD60A] border-[rgba(255,214,10,0.2)] bg-[rgba(255,214,10,0.08)]",
  shipped: "text-[#34C759] border-[rgba(52,199,89,0.2)] bg-[rgba(52,199,89,0.08)]",
};

const priorityStyles: Record<QueuePriority, string> = {
  P0: "text-[#FF453A] border-[rgba(255,69,58,0.2)] bg-[rgba(255,69,58,0.08)]",
  P1: "text-[#FFD60A] border-[rgba(255,214,10,0.2)] bg-[rgba(255,214,10,0.08)]",
  P2: "text-[#0098F3] border-[rgba(0,152,243,0.2)] bg-[rgba(0,152,243,0.08)]",
};

export function BuildQueue() {
  const [items, setItems] = useState<McBuildQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPriority, setSelectedPriority] = useState<"all" | QueuePriority>("all");
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      setUserId(session.user.id);

      const { data } = await supabase
        .from("mc_build_queue")
        .select("*")
        .eq("user_id", session.user.id)
        .order("sort_order", { ascending: true });

      setItems(data || []);
      setLoading(false);
    }
    load();
  }, []);

  // Real-time — filtered by user_id
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel("mc_build_queue_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mc_build_queue", filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const item = payload.new as McBuildQueueItem;
            if (item.user_id && item.user_id !== userId) return;
            setItems((prev) => [...prev, item]);
          } else if (payload.eventType === "UPDATE") {
            const item = payload.new as McBuildQueueItem;
            if (item.user_id && item.user_id !== userId) return;
            setItems((prev) => prev.map((i) => (i.id === item.id ? item : i)));
          } else if (payload.eventType === "DELETE") {
            setItems((prev) => prev.filter((i) => i.id !== (payload.old as { id: string }).id));
          }
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId]);

  const filteredItems = useMemo(() => {
    if (selectedPriority === "all") return items;
    return items.filter((item) => item.priority === selectedPriority);
  }, [items, selectedPriority]);

  const counts = useMemo(() => {
    const queued = items.filter((i) => i.status === "queued").length;
    const inProgress = items.filter((i) => i.status === "in_progress").length;
    const shipped = items.filter((i) => i.status === "shipped").length;
    return { queued, inProgress, shipped };
  }, [items]);

  const handlePriorityChange = async (itemId: string, priority: QueuePriority) => {
    if (!userId) return;
    setBusyItemId(itemId);
    try {
      await supabase
        .from("mc_build_queue")
        .update({ priority, priority_overridden: true, updated_at: new Date().toISOString() })
        .eq("id", itemId)
        .eq("user_id", userId);

      setItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, priority, priority_overridden: true } : i))
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleStatusChange = async (itemId: string, status: QueueStatus) => {
    if (!userId) return;
    setBusyItemId(itemId);
    try {
      await supabase
        .from("mc_build_queue")
        .update({ status, status_overridden: true, updated_at: new Date().toISOString() })
        .eq("id", itemId)
        .eq("user_id", userId);

      setItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, status, status_overridden: true } : i))
      );
    } finally {
      setBusyItemId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <h2 className="font-heading text-sm text-[#DA4E24] tracking-widest uppercase">Build Queue</h2>
        <div className="animate-pulse space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-20 bg-[rgba(255,255,255,0.04)] rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-sm text-[#DA4E24] tracking-widest uppercase">Build Queue</h2>
        <span className="font-heading text-xs text-[rgba(255,255,255,0.3)]">
          {items.length} items
        </span>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2">
        <div className="border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] rounded-lg px-3 py-2">
          <div className="font-heading text-xs text-[rgba(255,255,255,0.4)] uppercase">Queued</div>
          <div className="font-heading text-xl text-white">{counts.queued}</div>
        </div>
        <div className="border border-[rgba(255,214,10,0.15)] bg-[rgba(255,214,10,0.04)] rounded-lg px-3 py-2">
          <div className="font-heading text-xs text-[#FFD60A] uppercase">In Progress</div>
          <div className="font-heading text-xl text-white">{counts.inProgress}</div>
        </div>
        <div className="border border-[rgba(52,199,89,0.15)] bg-[rgba(52,199,89,0.04)] rounded-lg px-3 py-2">
          <div className="font-heading text-xs text-[#34C759] uppercase">Shipped</div>
          <div className="font-heading text-xl text-white">{counts.shipped}</div>
        </div>
      </div>

      {/* Priority filter pills */}
      <div className="flex gap-1 p-1 bg-[#0A0A0A] border border-[rgba(255,255,255,0.08)] rounded-lg inline-flex">
        {(["all", "P0", "P1", "P2"] as const).map((priority) => (
          <button
            key={priority}
            onClick={() => setSelectedPriority(priority)}
            className={`px-3 py-1 font-heading text-xs uppercase tracking-wider rounded-md transition-colors ${
              selectedPriority === priority
                ? "bg-[rgba(218,78,36,0.15)] text-[#DA4E24] border border-[rgba(218,78,36,0.2)]"
                : "text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] border border-transparent"
            }`}
          >
            {priority === "all" ? "ALL" : priority}
          </button>
        ))}
      </div>

      {/* Queue items */}
      <div className="space-y-2 max-h-[520px] overflow-auto">
        {filteredItems.map((item) => (
          <div key={item.id} className="border border-[rgba(255,255,255,0.08)] rounded-lg p-3 bg-[#0A0A0A]">
            <div className="flex items-start gap-2 mb-2">
              <span className={`px-2 py-0.5 rounded border font-heading text-xs uppercase ${statusStyles[item.status]}`}>
                {item.status.replace("_", " ")}
              </span>
              <span className={`px-2 py-0.5 rounded border font-heading text-xs ${priorityStyles[item.priority]}`}>
                {item.priority}
              </span>
              <div className="text-sm text-white font-medium leading-tight flex-1">{item.title}</div>
            </div>

            {item.description && (
              <p className="text-xs text-[rgba(255,255,255,0.4)] mb-3">{item.description}</p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-[rgba(255,255,255,0.4)] font-heading">
                Priority
                <select
                  value={item.priority}
                  disabled={busyItemId === item.id}
                  onChange={(e) => handlePriorityChange(item.id, e.target.value as QueuePriority)}
                  className="input-field w-full mt-1 text-xs"
                >
                  <option value="P0">P0</option>
                  <option value="P1">P1</option>
                  <option value="P2">P2</option>
                </select>
              </label>

              <label className="text-xs text-[rgba(255,255,255,0.4)] font-heading">
                Status
                <select
                  value={item.status}
                  disabled={busyItemId === item.id}
                  onChange={(e) => handleStatusChange(item.id, e.target.value as QueueStatus)}
                  className="input-field w-full mt-1 text-xs"
                >
                  <option value="queued">Queued</option>
                  <option value="in_progress">In Progress</option>
                  <option value="shipped">Shipped</option>
                </select>
              </label>
            </div>
          </div>
        ))}

        {filteredItems.length === 0 && (
          <div className="text-center py-8">
            <p className="text-sm text-[rgba(255,255,255,0.3)]">No items in the build queue.</p>
          </div>
        )}
      </div>
    </div>
  );
}
