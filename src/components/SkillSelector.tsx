"use client";

import { cn } from "@/lib/utils";
import { departments, Department } from "@/lib/skills";
import { Target, Palette, Cpu } from "lucide-react";

type SkillSelectorProps = {
  selected: Department;
  onChange: (department: Department) => void;
};

const departmentIcons: Record<Department, typeof Target> = {
  sales: Target,
  creates: Palette,
  builds: Cpu,
};

const departmentAccents: Record<Department, { bg: string; text: string; border: string; activeBg: string }> = {
  sales: {
    bg: "bg-primary/5",
    text: "text-primary",
    border: "border-primary/30",
    activeBg: "bg-primary/10",
  },
  creates: {
    bg: "bg-secondary/5",
    text: "text-secondary",
    border: "border-secondary/30",
    activeBg: "bg-secondary/10",
  },
  builds: {
    bg: "bg-success/5",
    text: "text-success",
    border: "border-success/30",
    activeBg: "bg-success/10",
  },
};

export default function SkillSelector({ selected, onChange }: SkillSelectorProps) {
  return (
    <div className="flex items-center gap-1 p-1 bg-surface rounded-lg border border-border">
      {(Object.keys(departments) as Department[]).map((key) => {
        const dept = departments[key];
        const Icon = departmentIcons[key];
        const accent = departmentAccents[key];
        const isActive = selected === key;

        return (
          <button
            key={key}
            onClick={() => onChange(key)}
            className={cn(
              "flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-all duration-200",
              isActive
                ? `${accent.activeBg} ${accent.text} ${accent.border} border`
                : "text-text-tertiary hover:text-text-secondary border border-transparent"
            )}
          >
            <Icon className="w-4 h-4" />
            <span className="hidden sm:inline">{dept.name}</span>
          </button>
        );
      })}
    </div>
  );
}
