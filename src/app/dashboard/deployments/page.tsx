"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Rocket, Plus, Loader2 } from "lucide-react";
import DeploymentCard from "@/components/DeploymentCard";
import type { DeploymentWithBlueprint } from "@/lib/supabase";

export default function DeploymentsPage() {
  const [deployments, setDeployments] = useState<DeploymentWithBlueprint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/deployments")
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setDeployments(data.deployments);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="p-6 lg:p-8 flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-6 h-6 animate-spin text-[rgba(255,255,255,0.3)]" />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-heading font-bold text-white">Deployments</h1>
          <p className="text-sm text-[rgba(255,255,255,0.45)] mt-1">
            Client-specific agent instances
          </p>
        </div>
        <Link
          href="/dashboard/deployments/new"
          className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm"
        >
          <Plus className="w-4 h-4" />
          New Deployment
        </Link>
      </div>

      {error && (
        <div className="bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] rounded-xl px-4 py-3 text-sm text-[#FF453A]">
          {error}
        </div>
      )}

      {deployments.length === 0 ? (
        <div className="text-center py-16">
          <Rocket className="w-12 h-12 text-[rgba(255,255,255,0.1)] mx-auto mb-4" />
          <h2 className="text-lg font-heading font-semibold text-white mb-2">
            No deployments yet
          </h2>
          <p className="text-sm text-[rgba(255,255,255,0.45)] max-w-md mx-auto mb-6">
            Create a deployment from a blueprint to set up a client-specific agent instance.
          </p>
          <Link
            href="/dashboard/deployments/new"
            className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
          >
            <Plus className="w-4 h-4" />
            Create Deployment
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {deployments.map((d) => (
            <DeploymentCard key={d.id} deployment={d} />
          ))}
        </div>
      )}
    </div>
  );
}
