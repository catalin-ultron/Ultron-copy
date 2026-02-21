"use client";

import { useEffect, useRef } from "react";
import { formatRelativeTime } from "@/lib/utils";
import type { Agent } from "@/lib/supabase";
import { getAgentIcon } from "@/components/mission-control/AgentManager";

interface ActivityEntry {
  id: string;
  description: string;
  created_at: string;
}

/** Extract agent name from "[AgentName] ..." format and return name + remaining text */
function parseAgentFromDescription(desc: string): { agentName: string | null; text: string } {
  const match = desc.match(/^\[([^\]]+)\]\s*/);
  if (match) return { agentName: match[1], text: desc.slice(match[0].length) };
  return { agentName: null, text: desc };
}

export function ActivityFeed({ activities, agents = [] }: { activities: ActivityEntry[]; agents?: Agent[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activities]);

  // Build agent lookup by name (case-insensitive)
  const agentMap = new Map(agents.map((a) => [a.name.toLowerCase(), a]));

  return (
    <div className="flex-1 flex flex-col rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] min-h-0 max-h-[400px]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[rgba(255,255,255,0.08)]">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
          <span className="font-heading text-xs text-[rgba(255,255,255,0.4)] uppercase tracking-wider">
            Live Activity Feed
          </span>
        </div>
        <span className="font-heading text-[10px] text-[rgba(255,255,255,0.15)]">
          {activities.length} events
        </span>
      </div>

      {/* Feed */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="p-3 space-y-1">
          {activities.map((activity) => {
            const { agentName, text } = parseAgentFromDescription(activity.description);
            const agent = agentName ? agentMap.get(agentName.toLowerCase()) : null;
            const config = agent?.config as Record<string, string> | null;
            const iconName = config?.icon || "Shield";
            const color = config?.color || "#DA4E24";
            const IconComponent = agentName ? getAgentIcon(iconName) : null;

            return (
              <div
                key={activity.id}
                className="group flex items-start gap-3 py-1.5 px-2 rounded-lg hover:bg-[rgba(255,255,255,0.02)] transition-colors"
              >
                <span className="font-heading text-[11px] text-[rgba(255,255,255,0.15)] shrink-0 tabular-nums pt-0.5">
                  {formatRelativeTime(activity.created_at)}
                </span>
                <div className="flex-1 min-w-0 flex items-start gap-2">
                  {IconComponent && (
                    <div
                      className="w-5 h-5 rounded flex items-center justify-center flex-shrink-0 mt-px"
                      style={{ backgroundColor: `${color}15` }}
                    >
                      <IconComponent className="w-3 h-3" style={{ color }} />
                    </div>
                  )}
                  <span className="text-xs text-[rgba(255,255,255,0.7)]">
                    {agentName && (
                      <span className="font-heading font-medium mr-1" style={{ color }}>
                        {agentName}
                      </span>
                    )}
                    {text}
                  </span>
                </div>
              </div>
            );
          })}

          {activities.length === 0 && (
            <div className="text-center py-8 text-[rgba(255,255,255,0.15)] font-heading text-xs">
              Waiting for activity...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
