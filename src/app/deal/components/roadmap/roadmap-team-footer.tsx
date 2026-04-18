import { Linkedin } from "lucide-react";

import type { RoadmapTeamMember } from "./roadmap-data";

type RoadmapTeamFooterProps = {
  team: RoadmapTeamMember[];
};

export function RoadmapTeamFooter({ team }: RoadmapTeamFooterProps) {
  return (
    <div className="grid gap-8 border-t border-border-ultron pt-10 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
      <div>
        <p className="font-mono text-micro uppercase tracking-[0.24em] text-text-tertiary">Built by</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {team.map((member, index) => (
            <a
              key={`${member.name}-${member.role}-${index}`}
              href={member.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 rounded-[22px] border border-border-ultron bg-surface px-4 py-4 transition-colors hover:border-border-light hover:bg-surface-hover"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border-ultron bg-surface-hover font-season text-md text-text-primary">
                {member.name.charAt(0)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-small text-text-primary">{member.name}</span>
                <span className="mt-1 block text-caption uppercase tracking-[0.18em] text-text-tertiary">{member.role}</span>
              </span>
              <Linkedin className="h-4 w-4 shrink-0 text-text-tertiary transition-colors group-hover:text-primary-ultron" />
            </a>
          ))}
        </div>
      </div>

      <div className="rounded-[28px] border border-border-ultron bg-surface p-6 lg:justify-self-end">
        <p className="font-mono text-micro uppercase tracking-[0.24em] text-text-tertiary">Running now</p>
        <p className="mt-4 font-season text-[clamp(2.4rem,5vw,3.5rem)] font-[430] leading-none tracking-[-0.04em] text-text-primary">
          50 agents
        </p>
        <p className="mt-3 text-small leading-[1.7] text-text-secondary">
          Internal workflows spanning outbound, content, research, and ops orchestration.
        </p>
      </div>
    </div>
  );
}