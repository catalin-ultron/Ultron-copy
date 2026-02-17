"use client";

import { cn } from "@/lib/utils";
import { departments, Department } from "@/lib/skills";
import { Target, Palette, Cpu, Lock } from "lucide-react";

type SkillSelectorProps = {
  selected: Department;
  onChange: (department: Department) => void;
  userPlan?: string;
};

const departmentIcons: Record<Department, typeof Target> = {
  sales: Target,
  creates: Palette,
  builds: Cpu,
};

const FREE_DEPARTMENTS: Department[] = ["creates"];

export default function SkillSelector({ selected, onChange, userPlan = "free" }: SkillSelectorProps) {
  const isFree = userPlan === "free";

  return (
    <div className="flex items-center gap-2">
      {(Object.keys(departments) as Department[]).map((key) => {
        const dept = departments[key];
        const Icon = departmentIcons[key];
        const isActive = selected === key;
        const isLocked = isFree && !FREE_DEPARTMENTS.includes(key);

        return (
          <button
            key={key}
            onClick={() => onChange(key)}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all duration-200",
              isActive ? "pill-active" : "pill",
              isLocked && "opacity-60"
            )}
            title={isLocked ? `Upgrade to Pro to unlock ${dept.name}` : dept.description}
          >
            <Icon className="w-4 h-4" />
            <span className="hidden sm:inline">{dept.name}</span>
            {isLocked && <Lock className="w-3 h-3 ml-0.5" />}
          </button>
        );
      })}
    </div>
  );
}
