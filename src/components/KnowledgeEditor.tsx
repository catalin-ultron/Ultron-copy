"use client";

import { Plus, Trash2, FileText, Globe, Type } from "lucide-react";
import type { BlueprintKnowledgeItem } from "@/lib/supabase";
import { cn } from "@/lib/utils";

interface KnowledgeEditorProps {
  items: BlueprintKnowledgeItem[];
  onChange: (items: BlueprintKnowledgeItem[]) => void;
}

const typeIcons = {
  text: Type,
  file: FileText,
  url: Globe,
};

export default function KnowledgeEditor({ items, onChange }: KnowledgeEditorProps) {
  const add = (type: BlueprintKnowledgeItem["type"]) => {
    onChange([...items, { type, name: "", content: "" }]);
  };

  const remove = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
  };

  const update = (index: number, field: keyof BlueprintKnowledgeItem, value: string) => {
    const updated = items.map((item, i) =>
      i === index ? { ...item, [field]: value } : item
    );
    onChange(updated);
  };

  return (
    <div className="space-y-3">
      {items.map((item, i) => {
        const Icon = typeIcons[item.type];
        return (
          <div
            key={i}
            className="border border-[rgba(255,255,255,0.08)] rounded-lg p-3 space-y-2"
          >
            <div className="flex items-center gap-2">
              <Icon className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)] flex-shrink-0" />
              <span className="text-[10px] uppercase tracking-wider text-[rgba(255,255,255,0.3)] font-medium">
                {item.type}
              </span>
              <input
                type="text"
                placeholder="Name"
                value={item.name}
                onChange={(e) => update(i, "name", e.target.value)}
                className="input-field text-xs flex-1"
              />
              <button
                type="button"
                onClick={() => remove(i)}
                className="p-1.5 rounded hover:bg-[rgba(255,69,58,0.1)] text-[rgba(255,255,255,0.3)] hover:text-[#FF453A] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            {item.type === "text" ? (
              <textarea
                placeholder="Enter knowledge content..."
                value={item.content}
                onChange={(e) => update(i, "content", e.target.value)}
                className="input-field text-xs h-20 resize-none w-full"
              />
            ) : (
              <input
                type={item.type === "url" ? "url" : "text"}
                placeholder={item.type === "url" ? "https://..." : "File path or reference"}
                value={item.content}
                onChange={(e) => update(i, "content", e.target.value)}
                className="input-field text-xs w-full"
              />
            )}
          </div>
        );
      })}

      <div className="flex items-center gap-2">
        {(["text", "url", "file"] as const).map((type) => {
          const Icon = typeIcons[type];
          return (
            <button
              key={type}
              type="button"
              onClick={() => add(type)}
              className={cn(
                "flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border",
                "border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)]",
                "hover:border-[rgba(255,255,255,0.15)] hover:text-white transition-all"
              )}
            >
              <Plus className="w-3 h-3" />
              <Icon className="w-3 h-3" />
              {type}
            </button>
          );
        })}
      </div>
    </div>
  );
}
