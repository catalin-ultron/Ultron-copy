"use client";

import {
  Search,
  Globe,
  Mail,
  Calendar,
  Users,
  Bug,
  Building2,
  StickyNote,
  Megaphone,
  Workflow,
  MessageCircle,
  Send,
  Sheet,
  Plug,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const CURATED_TOOLS = [
  { id: "search", label: "Search", icon: Search, description: "Web search via Brave" },
  { id: "browser", label: "Browser", icon: Globe, description: "Web browsing and scraping" },
  { id: "gmail", label: "Gmail", icon: Mail, description: "Send and read email" },
  { id: "calendar", label: "Calendar", icon: Calendar, description: "Google Calendar access" },
  { id: "apollo", label: "Apollo", icon: Users, description: "Lead enrichment and prospecting" },
  { id: "apify", label: "Apify", icon: Bug, description: "Web scraping automations" },
  { id: "hubspot", label: "HubSpot", icon: Building2, description: "CRM integration" },
  { id: "notion", label: "Notion", icon: StickyNote, description: "Docs and databases" },
  { id: "mailchimp", label: "Mailchimp", icon: Megaphone, description: "Email campaigns" },
  { id: "n8n", label: "n8n", icon: Workflow, description: "Workflow automation" },
  { id: "slack", label: "Slack", icon: MessageCircle, description: "Team messaging" },
  { id: "telegram", label: "Telegram", icon: Send, description: "Telegram messaging" },
  { id: "spreadsheets", label: "Spreadsheets", icon: Sheet, description: "Google Sheets access" },
  { id: "custom_api", label: "Custom API", icon: Plug, description: "Custom HTTP endpoints" },
] as const;

interface ToolToggleListProps {
  selected: string[];
  onChange: (tools: string[]) => void;
}

export default function ToolToggleList({ selected, onChange }: ToolToggleListProps) {
  const toggle = (id: string) => {
    if (selected.includes(id)) {
      onChange(selected.filter((t) => t !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
      {CURATED_TOOLS.map((tool) => {
        const active = selected.includes(tool.id);
        const Icon = tool.icon;
        return (
          <button
            key={tool.id}
            type="button"
            onClick={() => toggle(tool.id)}
            className={cn(
              "flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left transition-all duration-200 text-xs",
              active
                ? "border-[rgba(218,78,36,0.4)] bg-[rgba(218,78,36,0.08)] text-white"
                : "border-[rgba(255,255,255,0.08)] bg-transparent text-[rgba(255,255,255,0.5)] hover:border-[rgba(255,255,255,0.15)]"
            )}
          >
            <Icon
              className={cn(
                "w-4 h-4 flex-shrink-0",
                active ? "text-[#DA4E24]" : "text-[rgba(255,255,255,0.25)]"
              )}
            />
            <div className="min-w-0">
              <div className="font-medium truncate">{tool.label}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
