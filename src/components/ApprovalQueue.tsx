"use client";

import { useEffect, useState } from "react";
import { Loader2, ClipboardCheck } from "lucide-react";
import OutputCard from "./OutputCard";
import type { DeploymentOutput } from "@/lib/supabase";

type ApprovalItem = DeploymentOutput & {
  deployments: { client_name: string; client_company: string | null };
};

export default function ApprovalQueue() {
  const [items, setItems] = useState<ApprovalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [approving, setApproving] = useState<string | null>(null);

  const load = () => {
    fetch("/api/approvals")
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setItems(data.approvals || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleApprove = async (outputId: string) => {
    setApproving(outputId);
    try {
      const res = await fetch(`/api/approvals/${outputId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approved" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setItems((prev) => prev.filter((i) => i.id !== outputId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to approve");
    } finally {
      setApproving(null);
    }
  };

  const handleReject = async (outputId: string, note: string) => {
    setApproving(outputId);
    try {
      const res = await fetch(`/api/approvals/${outputId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rejected", note }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setItems((prev) => prev.filter((i) => i.id !== outputId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reject");
    } finally {
      setApproving(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <Loader2 className="w-6 h-6 animate-spin text-[rgba(255,255,255,0.3)]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] rounded-xl px-4 py-3 text-sm text-[#FF453A]">
        {error}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-16">
        <ClipboardCheck className="w-12 h-12 text-[rgba(255,255,255,0.1)] mx-auto mb-4" />
        <h2 className="text-lg font-heading font-semibold text-white mb-2">No pending approvals</h2>
        <p className="text-sm text-[rgba(255,255,255,0.45)] max-w-md mx-auto">
          When outputs require approval, they will appear here for you to review.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <OutputCard
          key={item.id}
          output={item}
          clientName={item.deployments.client_name}
          showDeployment
          onApprove={handleApprove}
          onReject={handleReject}
          approving={approving}
        />
      ))}
    </div>
  );
}
