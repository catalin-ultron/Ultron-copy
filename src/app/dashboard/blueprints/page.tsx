"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LayoutTemplate, Plus, Loader2 } from "lucide-react";
import BlueprintCard from "@/components/BlueprintCard";
import type { Blueprint } from "@/lib/supabase";

export default function BlueprintsPage() {
  const [blueprints, setBlueprints] = useState<Blueprint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/blueprints")
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setBlueprints(data.blueprints);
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
          <h1 className="text-xl font-heading font-bold text-white">Blueprints</h1>
          <p className="text-sm text-[rgba(255,255,255,0.45)] mt-1">
            Reusable agent templates for client deployments
          </p>
        </div>
        <Link
          href="/dashboard/blueprints/new"
          className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm"
        >
          <Plus className="w-4 h-4" />
          New Blueprint
        </Link>
      </div>

      {error && (
        <div className="bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] rounded-xl px-4 py-3 text-sm text-[#FF453A]">
          {error}
        </div>
      )}

      {/* Blueprint grid */}
      {blueprints.length === 0 ? (
        <div className="text-center py-16">
          <LayoutTemplate className="w-12 h-12 text-[rgba(255,255,255,0.1)] mx-auto mb-4" />
          <h2 className="text-lg font-heading font-semibold text-white mb-2">
            No blueprints yet
          </h2>
          <p className="text-sm text-[rgba(255,255,255,0.45)] max-w-md mx-auto mb-6">
            Create your first blueprint to define a reusable agent system that can be deployed for multiple clients.
          </p>
          <Link
            href="/dashboard/blueprints/new"
            className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
          >
            <Plus className="w-4 h-4" />
            Create Blueprint
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {blueprints.map((bp) => (
            <BlueprintCard key={bp.id} blueprint={bp} />
          ))}
        </div>
      )}
    </div>
  );
}
