"use client";


import { SocialAccount } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { PlatformIcon, getPlatformMeta, SUPPORTED_PLATFORMS } from "./PlatformIcon";
import {
  Plus,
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
};

const STATUS_MAP: Record<string, { icon: typeof CheckCircle2; label: string; color: string }> = {
  active: { icon: CheckCircle2, label: "Connected", color: "text-emerald-400" },
  expired: { icon: AlertCircle, label: "Token Expired", color: "text-yellow-400" },
  revoked: { icon: XCircle, label: "Revoked", color: "text-red-400" },
  error: { icon: AlertCircle, label: "Error", color: "text-red-400" },
};

export default function SocialAccounts({ accounts, onConnect, onDisconnect, onRefresh }: Props) {
  const connectedProviders = new Set(accounts.map((a) => a.provider));

  const availablePlatforms = SUPPORTED_PLATFORMS.filter((p) => !connectedProviders.has(p));

  return (
    <div className="space-y-6">
      {/* Connected accounts */}
      <div>
        <h3 className="text-xs text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-3">
          Connected Accounts ({accounts.length})
        </h3>
        {accounts.length === 0 ? (
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-8 text-center">
            <Shield className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
            <h3 className="text-sm font-heading font-semibold text-white mb-1">No accounts connected</h3>
            <p className="text-[rgba(255,255,255,0.85)] text-xs">Connect your social media accounts to start scheduling</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {accounts.map((account) => {
              const meta = getPlatformMeta(account.provider);
              const status = STATUS_MAP[account.status] || STATUS_MAP.error;
              const StatusIcon = status.icon;

              return (
                <div
                  key={account.id}
                  className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4"
                >
                  <div className="flex items-start gap-3">
                    {account.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={account.avatar_url}
                        alt={account.display_name || ""}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                    ) : (
                      <PlatformIcon provider={account.provider} size="md" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-medium text-white truncate">
                          {account.display_name || account.username || "Unknown"}
                        </h4>
                        <StatusIcon className={cn("w-3.5 h-3.5 shrink-0", status.color)} />
                      </div>
                      <p className="text-xs text-white/70 mt-0.5">
                        {meta.label}
                        {account.username && ` @${account.username}`}
                      </p>
                      {account.last_synced_at && (
                        <p className="text-[10px] text-white/60 mt-1 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Last synced: {new Date(account.last_synced_at).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[rgba(255,255,255,0.04)]">
                    {account.status === "expired" && (
                      <button
                        onClick={() => onRefresh(account.id)}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] text-yellow-400 bg-yellow-500/10 hover:bg-yellow-500/20 transition-colors"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Reconnect
                      </button>
                    )}
                    <button
                      onClick={() => onRefresh(account.id)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] text-white/70 hover:text-white/60 hover:bg-white/5 transition-colors"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Sync
                    </button>
                    <div className="flex-1" />
                    <button
                      onClick={() => onDisconnect(account.id)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] text-red-400/50 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      Disconnect
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add new accounts */}
      {availablePlatforms.length > 0 && (
        <div>
          <h3 className="text-xs text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-3">
            Available Platforms
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
            {availablePlatforms.map((provider) => {
              const meta = getPlatformMeta(provider);
              const comingSoon = ["discord", "telegram"].includes(provider);
              return (
                <button
                  key={provider}
                  onClick={() => !comingSoon && onConnect(provider)}
                  disabled={comingSoon}
                  className={cn(
                    "flex flex-col items-center gap-2 p-4 rounded-xl border transition-all group",
                    comingSoon
                      ? "border-[rgba(255,255,255,0.04)] opacity-50 cursor-not-allowed"
                      : "border-[rgba(255,255,255,0.06)] bg-white/[0.02] hover:bg-white/[0.04] hover:border-[rgba(255,255,255,0.12)]"
                  )}
                >
                  <PlatformIcon provider={provider} size="md" />
                  <span className="text-xs text-white/70 group-hover:text-white/90 font-medium">
                    {meta.label}
                  </span>
                  <span className={cn(
                    "text-[10px] flex items-center gap-1",
                    comingSoon ? "text-white/30" : "text-white/60"
                  )}>
                    {comingSoon ? "Coming soon" : <><Plus className="w-3 h-3" /> Connect</>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* OAuth notice */}
      <div className="flex items-start gap-3 p-4 rounded-xl border border-[rgba(255,255,255,0.04)] bg-white/[0.01]">
        <Shield className="w-4 h-4 text-white/20 mt-0.5 shrink-0" />
        <div>
          <p className="text-xs text-[rgba(255,255,255,0.85)]">
            All connections use official OAuth flows. We never store your passwords.
            Tokens are encrypted at rest and can be revoked at any time.
          </p>
        </div>
      </div>
    </div>
  );
}
