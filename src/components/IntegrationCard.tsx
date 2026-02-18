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
      "border rounded-xl p-5 transition-colors",
      connected
        ? "border-[rgba(52,199,89,0.2)]"
        : "border-[rgba(255,255,255,0.08)]"
    )}>
      <div className="flex items-start gap-4 mb-4">
        <div className="w-10 h-10 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.06)] flex items-center justify-center flex-shrink-0">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-heading font-semibold text-white text-sm">{name}</h3>
            {required && (
              <span className="text-[10px] text-[#FF453A] uppercase font-bold">Required</span>
            )}
          </div>
          <p className="text-xs text-[rgba(255,255,255,0.45)] mt-0.5">{description}</p>
        </div>
        {connected ? (
          <CheckCircle2 className="w-5 h-5 text-[#34C759] flex-shrink-0" />
        ) : (
          <XCircle className="w-5 h-5 text-[rgba(255,255,255,0.15)] flex-shrink-0" />
        )}
      </div>

      {connected ? (
        <div className="flex items-center justify-between pt-3 border-t border-[rgba(255,255,255,0.06)]">
          <span className="badge-success">Connected</span>
          <button
            onClick={handleDisconnect}
            disabled={loading}
            className="text-xs text-[rgba(255,255,255,0.3)] hover:text-[#FF453A] transition-colors"
          >
            {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : "Disconnect"}
          </button>
        </div>
      ) : (
        <div className="pt-3 border-t border-[rgba(255,255,255,0.06)]">
          {isOAuth ? (
            <button
              onClick={onOAuthConnect}
              className="w-full flex items-center justify-center gap-2 text-sm py-2 px-4 rounded-xl border border-[rgba(255,255,255,0.08)] text-white hover:bg-[rgba(255,255,255,0.04)] transition-all font-medium"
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
                className="input-field text-sm"
                onKeyDown={(e) => e.key === "Enter" && handleConnect()}
              />
              <div className="flex gap-2">
                <button
                  onClick={handleConnect}
                  disabled={loading || !apiKey.trim()}
                  className="btn-primary flex-1 text-sm py-2 disabled:opacity-50"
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
              className="w-full flex items-center justify-center gap-2 text-sm py-2 px-4 rounded-xl bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-all font-medium"
            >
              <Key className="w-4 h-4" />
              Connect
            </button>
          )}
        </div>
      )}
    </div>
  );
}
