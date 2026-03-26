"use client";

import { useState } from "react";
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
  Link2,
  Settings,
} from "lucide-react";

type Props = {
  accounts: SocialAccount[];
  onConnect: (provider: string) => void;
  onDisconnect: (id: string) => void;
  onRefresh: (id: string) => void;
  onClose: () => void;
};

type WizardTab = "connect" | "manage";

const STATUS_MAP: Record<string, { icon: typeof CheckCircle2; label: string; color: string }> = {
  active: { icon: CheckCircle2, label: "Connected", color: "text-emerald-400" },
  expired: { icon: AlertCircle, label: "Token Expired", color: "text-yellow-400" },
  revoked: { icon: XCircle, label: "Revoked", color: "text-red-400" },
  error: { icon: AlertCircle, label: "Error", color: "text-red-400" },
};

export default function ConnectAccountsWizard({ accounts, onConnect, onDisconnect, onRefresh, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<WizardTab>(accounts.length > 0 ? "manage" : "connect");
  const connectedProviders = new Set(accounts.map((a) => a.provider));
  const availablePlatforms = SUPPORTED_PLATFORMS.filter((p) => !connectedProviders.has(p));

  const tabs: { id: WizardTab; label: string; icon: typeof Link2 }[] = [
    { id: "connect", label: "Connect", icon: Link2 },
    { id: "manage", label: "Manage", icon: Settings },
  ];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative w-full max-w-2xl mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)] max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-2">
          <div>
            <h2 className="text-lg font-heading font-bold text-white">Social Accounts</h2>
            <p className="text-sm text-[rgba(255,255,255,0.45)] mt-0.5">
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

        {/* Tabs */}
        <div className="flex items-center gap-1 px-6 pb-4 pt-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm transition-colors",
                  activeTab === tab.id
                    ? "bg-[rgba(255,255,255,0.1)] text-white font-medium"
                    : "text-[rgba(255,255,255,0.45)] hover:text-white hover:bg-[rgba(255,255,255,0.05)]",
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
                {tab.id === "manage" && accounts.length > 0 && (
                  <span className="ml-1 text-[10px] bg-[rgba(255,255,255,0.1)] px-1.5 py-0.5 rounded-full">
                    {accounts.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Divider */}
        <div className="border-t border-[rgba(255,255,255,0.08)]" />

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {activeTab === "connect" && (
            <div className="space-y-4">
              <p className="text-sm text-[rgba(255,255,255,0.55)]">
                Select a platform to connect. You&apos;ll be redirected to authorize access.
              </p>

              <div className="grid grid-cols-2 gap-2">
                {availablePlatforms.map((provider) => {
                  const meta = getPlatformMeta(provider);
                  return (
                    <button
                      key={provider}
                      onClick={() => onConnect(provider)}
                      className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] hover:bg-[rgba(255,255,255,0.03)] text-left transition-all group"
                    >
                      <PlatformIcon provider={provider} size="md" />
                      <div className="flex-1 min-w-0">
                        <span className="text-sm font-medium text-[rgba(255,255,255,0.7)] group-hover:text-white block">
                          {meta.label}
                        </span>
                        <span className="text-[11px] text-[rgba(255,255,255,0.3)]">
                          Click to connect
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {availablePlatforms.length === 0 && (
                <div className="text-center py-8">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400/40 mx-auto mb-3" />
                  <p className="text-sm text-[rgba(255,255,255,0.55)]">All platforms connected!</p>
                </div>
              )}
            </div>
          )}

          {activeTab === "manage" && (
            <div className="space-y-3">
              {accounts.length === 0 ? (
                <div className="text-center py-8">
                  <Shield className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
                  <p className="text-sm text-[rgba(255,255,255,0.55)] mb-3">No accounts connected yet</p>
                  <button
                    onClick={() => setActiveTab("connect")}
                    className="text-sm text-[#DA4E24] hover:text-[#E8622C] transition-colors font-medium"
                  >
                    Connect your first account
                  </button>
                </div>
              ) : (
                accounts.map((account) => {
                  const meta = getPlatformMeta(account.provider);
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
                        <PlatformIcon provider={account.provider} size="md" />
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-white truncate">
                            {account.display_name || account.username || meta.label}
                          </span>
                          <StatusIcon className={cn("w-3.5 h-3.5 shrink-0", status.color)} />
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[11px] text-[rgba(255,255,255,0.4)]">
                            {meta.label}
                            {account.username && ` · @${account.username}`}
                          </span>
                          {account.last_synced_at && (
                            <span className="text-[10px] text-[rgba(255,255,255,0.2)] flex items-center gap-1">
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
                          className="p-1.5 rounded-lg text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)] hover:bg-[rgba(255,255,255,0.05)] transition-colors"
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
                })
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[rgba(255,255,255,0.08)]" />
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2 text-[rgba(255,255,255,0.3)]">
            <Shield className="w-3.5 h-3.5" />
            <span className="text-[11px]">Secured with OAuth 2.0</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm text-[rgba(255,255,255,0.6)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
