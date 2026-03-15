"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Rocket } from "lucide-react";
import BlueprintEditor from "@/components/BlueprintEditor";
import type { Blueprint } from "@/lib/supabase";

export default function EditBlueprintPage() {
  const params = useParams();
  const id = params.id as string;
  const [blueprint, setBlueprint] = useState<Blueprint | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/blueprints/${id}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setBlueprint(data.blueprint);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="p-6 lg:p-8 flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-6 h-6 animate-spin text-[rgba(255,255,255,0.3)]" />
      </div>
    );
  }

  if (error || !blueprint) {
    return (
      <div className="p-6 lg:p-8">
        <div className="bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] rounded-xl px-4 py-3 text-sm text-[#FF453A]">
          {error || "Blueprint not found"}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/blueprints"
            className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl font-heading font-bold text-white">
              {blueprint.name}
            </h1>
            <p className="text-sm text-[rgba(255,255,255,0.45)] mt-0.5">
              {blueprint.deployment_count} deployment{blueprint.deployment_count !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
        <Link
          href={`/dashboard/deployments/new?blueprint=${blueprint.id}`}
          className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm"
        >
          <Rocket className="w-4 h-4" />
          Deploy
        </Link>
      </div>

      <BlueprintEditor initial={blueprint} mode="edit" />
    </div>
  );
}
