"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import BlueprintEditor from "@/components/BlueprintEditor";

export default function NewBlueprintPage() {
  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard/agents"
          className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-xl font-heading font-bold text-white">New Blueprint</h1>
          <p className="text-sm text-[rgba(255,255,255,0.45)] mt-0.5">
            Define a reusable agent template
          </p>
        </div>
      </div>

      <BlueprintEditor mode="create" />
    </div>
  );
}
