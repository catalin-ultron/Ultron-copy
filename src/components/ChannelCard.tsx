"use client";

import { cn } from "@/lib/utils";
import { CheckCircle2, Copy } from "lucide-react";
import { useState } from "react";

type ChannelCardProps = {
  channel: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  connected: boolean;
  channelUserId?: string | null;
  workspaceCode: string;
};

export default function ChannelCard(props: ChannelCardProps) {
  const { name, description, icon, connected, channelUserId, workspaceCode } = props;
  const [copied, setCopied] = useState(false);

  function copyCode() {
    navigator.clipboard.writeText(`/connect ${workspaceCode}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className={cn(
      "border rounded-xl p-5 transition-colors",
      connected ? "border-[rgba(52,199,89,0.2)]" : "border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.12)]"
    )}>
      <div className="flex items-start gap-4 mb-4">
        <div className="w-11 h-11 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.06)] flex items-center justify-center">
          {icon}
        </div>
        <div className="flex-1">
          <h3 className="font-heading font-semibold text-white text-sm">{name}</h3>
          <p className="text-xs text-[rgba(255,255,255,0.4)] mt-0.5">{description}</p>
        </div>
      </div>

      {connected ? (
        <div className="p-3 rounded-lg border border-[rgba(52,199,89,0.15)]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#34C759]" />
            <span className="text-sm text-[#34C759] font-medium">Connected</span>
          </div>
          {channelUserId && (
            <p className="text-xs text-[rgba(255,255,255,0.3)] mt-1">
              Linked ID: {channelUserId}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="p-3 rounded-lg border border-[rgba(255,255,255,0.06)]">
            <p className="text-xs text-[rgba(255,255,255,0.35)] mb-2">
              Send this command in {name} to link your account:
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-sm font-mono text-[#DA4E24] bg-[rgba(255,255,255,0.03)] px-3 py-2 rounded border border-[rgba(255,255,255,0.04)]">
                /connect {workspaceCode}
              </code>
              <button
                onClick={copyCode}
                className="p-2 rounded-lg text-[rgba(255,255,255,0.3)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-all"
                title="Copy command"
              >
                {copied ? (
                  <CheckCircle2 className="w-4 h-4 text-[#34C759]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
