"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { CheckCircle2, XCircle, Key, ExternalLink, Loader2 } from "lucide-react";

type IntegrationCardProps = {
  provider: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  connected: boolean;
  required?: boolean;
  isOAuth?: boolean;
  onConnect: (apiKey: string) => Promise<void>;
  onDisconnect: () => Promise<void>;
  onOAuthConnect?: () => void;
};

export default function IntegrationCard(props: IntegrationCardProps) {
  const { name, description, icon, connected, required, isOAuth, onConnect, onDisconnect, onOAuthConnect } = props;
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleConnect() {
    if (!apiKey.trim()) return;
    setLoading(true);
    try {
      await onConnect(apiKey);
      setApiKey("");
      setShowKeyInput(false);
    } finally {
      setLoading(false);
    }
  }

  async function handleDisconnect() {
    setLoading(true);
    try {
      await onDisconnect();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={cn(
      "glass-card rounded-xl p-5 transition-all duration-300",
      connected && "border-success/20"
    )}>
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center">
            {icon}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-heading font-semibold text-text-primary text-sm">
                {name}
              </h3>
              {required && (
                <span className="text-[10px] text-danger uppercase font-bold">Required</span>
              )}
            </div>
            <p className="text-xs text-text-tertiary">{description}</p>
          </div>
        </div>
        {connected ? (
          <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0" />
        ) : (
          <XCircle className="w-5 h-5 text-text-tertiary flex-shrink-0" />
        )}
      </div>

      {connected ? (
        <div className="flex items-center justify-between pt-3 border-t border-border">
          <span className="badge-success">Connected</span>
          <button
            onClick={handleDisconnect}
            disabled={loading}
            className="text-xs text-text-tertiary hover:text-danger transition-colors"
          >
            {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : "Disconnect"}
          </button>
        </div>
      ) : (
        <div className="pt-3 border-t border-border">
          {isOAuth ? (
            <button
              onClick={onOAuthConnect}
              className="btn-secondary w-full flex items-center justify-center gap-2 text-sm"
            >
              <ExternalLink className="w-4 h-4" />
              Connect with OAuth
            </button>
          ) : showKeyInput ? (
            <div className="space-y-2">
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Enter API key"
                className="input-field w-full text-sm"
                onKeyDown={(e) => e.key === "Enter" && handleConnect()}
              />
              <div className="flex gap-2">
                <button
                  onClick={handleConnect}
                  disabled={loading || !apiKey.trim()}
                  className="btn-primary flex-1 text-sm py-1.5 disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Save"}
                </button>
                <button
                  onClick={() => { setShowKeyInput(false); setApiKey(""); }}
                  className="btn-ghost text-sm"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowKeyInput(true)}
              className="btn-secondary w-full flex items-center justify-center gap-2 text-sm"
            >
              <Key className="w-4 h-4" />
              Enter API Key
            </button>
          )}
        </div>
      )}
    </div>
  );
}
