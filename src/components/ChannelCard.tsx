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
      "glass-card rounded-xl p-6 transition-all duration-300",
      connected && "border-success/20"
    )}>
      <div className="flex items-start gap-4 mb-4">
        <div className="w-12 h-12 rounded-xl bg-surface border border-border flex items-center justify-center">
          {icon}
        </div>
        <div className="flex-1">
          <h3 className="font-heading font-semibold text-text-primary">{name}</h3>
          <p className="text-sm text-text-secondary mt-0.5">{description}</p>
        </div>
      </div>

      {connected ? (
        <div className="p-3 rounded-lg bg-success/5 border border-success/20">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-success" />
            <span className="text-sm text-success font-medium">Connected</span>
          </div>
          {channelUserId && (
            <p className="text-xs text-text-tertiary mt-1">
              Linked ID: {channelUserId}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="p-3 rounded-lg bg-surface border border-border">
            <p className="text-xs text-text-tertiary mb-2">
              Send this command in {name} to link your account:
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-sm font-mono text-primary bg-background px-3 py-2 rounded">
                /connect {workspaceCode}
              </code>
              <button
                onClick={copyCode}
                className="btn-ghost p-2"
                title="Copy command"
              >
                {copied ? (
                  <CheckCircle2 className="w-4 h-4 text-success" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
          <p className="text-xs text-text-tertiary">
            Make sure you have the Ultron bot added to your {name} workspace first.
          </p>
        </div>
      )}
    </div>
  );
}
