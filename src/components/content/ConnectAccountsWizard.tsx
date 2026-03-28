"use client";

import { cn } from "@/lib/utils";
import { SocialAccount } from "@/lib/supabase";
import { PlatformIcon, getPlatformMeta, SUPPORTED_PLATFORMS } from "./PlatformIcon";
import {
  X,
  CheckCircle2,
  AlertCircle,
  XCircle,
  RefreshCw,
  Trash2,
  Shield,
  Clock,
} from "lucide-react";

type Props = {
  accounts: SocialAccount[];
  onConnect: (provider: string) => void;
  onDisconnect: (id: string) => void;
  onRefresh: (id: string) => void;
  onClose: () => void;
};

const STATUS_MAP: Record<string, { icon: typeof CheckCircle2; label: string; color: string }> = {
  active: { icon: CheckCircle2, label: "Connected", color: "text-emerald-400" },
  expired: { icon: AlertCircle, label: "Token Expired", color: "text-yellow-400" },
  revoked: { icon: XCircle, label: "Revoked", color: "text-red-400" },
  error: { icon: AlertCircle, label: "Error", color: "text-red-400" },
};

export default function ConnectAccountsWizard({ accounts, onConnect, onDisconnect, onRefresh, onClose }: Props) {
  const connectedProviders = new Set(accounts.map((a) => a.provider));

  // Build a unified list: all platforms, connected ones first, then available ones
  const connectedPlatforms = SUPPORTED_PLATFORMS.filter((p) => connectedProviders.has(p));
  const availablePlatforms = SUPPORTED_PLATFORMS.filter((p) => !connectedProviders.has(p));

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative w-full max-w-2xl mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)] max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <div>
            <h2 className="text-lg font-heading font-bold text-white">Social Accounts</h2>
            <p className="text-sm text-[rgba(255,255,255,0.85)] mt-0.5">
              Connect your social media platforms to schedule and publish content
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Divider */}
        <div className="border-t border-[rgba(255,255,255,0.08)]" />

        {/* Content — single flat list */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-2">
          {/* Connected accounts */}
          {connectedPlatforms.map((provider) => {
            const account = accounts.find((a) => a.provider === provider);
            if (!account) return null;
            const meta = getPlatformMeta(provider);
            const status = STATUS_MAP[account.status] || STATUS_MAP.error;
            const StatusIcon = status.icon;

            return (
              <div
                key={account.id}
                className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)]"
              >
                {account.avatar_url ? (
                  <img src={account.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover" />
                ) : (
                  <PlatformIcon provider={provider} size="md" />
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-white truncate">
                      {account.display_name || account.username || meta.label}
                    </span>
                    <StatusIcon className={cn("w-3.5 h-3.5 shrink-0", status.color)} />
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[11px] text-[rgba(255,255,255,0.80)]">
                      {meta.label}
                      {account.username && ` · @${account.username}`}
                    </span>
                    {account.last_synced_at && (
                      <span className="text-[10px] text-[rgba(255,255,255,0.60)] flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(account.last_synced_at).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {account.status === "expired" && (
                    <button
                      onClick={() => onRefresh(account.id)}
                      className="p-1.5 rounded-lg text-yellow-400 hover:bg-yellow-500/10 transition-colors"
                      title="Reconnect"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => onRefresh(account.id)}
                    className="p-1.5 rounded-lg text-[rgba(255,255,255,0.5)] hover:text-[rgba(255,255,255,0.8)] hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                    title="Sync"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onDisconnect(account.id)}
                    className="p-1.5 rounded-lg text-[rgba(255,255,255,0.2)] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    title="Disconnect"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {/* Available (not connected) platforms */}
          {availablePlatforms.map((provider) => {
            const meta = getPlatformMeta(provider);
            const comingSoon = ["discord", "telegram", "youtube"].includes(provider);
            return (
              <button
                key={provider}
                onClick={() => !comingSoon && onConnect(provider)}
                disabled={comingSoon}
                className={cn(
                  "w-full flex items-center gap-3 px-4 py-3.5 rounded-xl border text-left transition-all group",
                  comingSoon
                    ? "border-[rgba(255,255,255,0.04)] opacity-50 cursor-not-allowed"
                    : "border-[rgba(255,255,255,0.06)] hover:border-[rgba(255,255,255,0.15)] hover:bg-[rgba(255,255,255,0.03)]"
                )}
              >
                <PlatformIcon provider={provider} size="md" />
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-medium text-[rgba(255,255,255,0.80)] group-hover:text-white block">
                    {meta.label}
                  </span>
                </div>
                <span className={cn(
                  "text-[11px] transition-colors",
                  comingSoon
                    ? "text-[rgba(255,255,255,0.3)]"
                    : "text-[rgba(255,255,255,0.55)] group-hover:text-[rgba(255,255,255,0.80)]"
                )}>
                  {comingSoon ? "Coming soon" : "Connect"}
                </span>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="border-t border-[rgba(255,255,255,0.08)]" />
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2 text-[rgba(255,255,255,0.60)]">
            <Shield className="w-3.5 h-3.5" />
            <span className="text-[11px]">Secured with OAuth 2.0</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm text-[rgba(255,255,255,0.8)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
