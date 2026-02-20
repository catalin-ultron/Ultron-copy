"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

type IntegrationCardProps = {
  provider: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  connected: boolean;
  required?: boolean;
  isOAuth?: boolean;
  onConnect: (apiKey: string, metadata?: Record<string, unknown>) => Promise<void>;
  onDisconnect: () => Promise<void>;
  onOAuthConnect?: () => void;
  comingSoon?: boolean;
  statusLabel?: string;
  inputPlaceholder?: string;
};

export default function IntegrationCard(props: IntegrationCardProps) {
  const {
    provider, name, description, icon, connected, isOAuth,
    onConnect, onDisconnect, onOAuthConnect,
    comingSoon, statusLabel, inputPlaceholder,
  } = props;
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  async function handleConnect() {
    if (!apiKey.trim()) return;
    setLoading(true);
    setValidationError(null);

    try {
      // Validate the key first
      const res = await fetch("/api/integrations/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, api_key: apiKey }),
      });

      const result = await res.json();

      if (!result.valid) {
        setValidationError(result.error || "Invalid key");
        setLoading(false);
        return;
      }

      // Key is valid — save it with metadata
      await onConnect(apiKey, result.details || undefined);
      setApiKey("");
      setShowKeyInput(false);
      setValidationError(null);
    } catch {
      setValidationError("Validation failed. Try again.");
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
    <div
      className={cn(
        "border rounded-xl p-5 transition-all duration-200 flex flex-col min-h-[180px]",
        comingSoon
          ? "border-[rgba(255,255,255,0.05)] opacity-50 pointer-events-none"
          : connected
            ? "border-[rgba(255,255,255,0.12)]"
            : "border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.12)]"
      )}
    >
      {/* Top: Icon + Name + Description */}
      <div className="flex items-start gap-4 mb-4">
        <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.04)]">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-heading font-semibold text-white text-sm">{name}</h3>
          <p className="text-xs text-[rgba(255,255,255,0.4)] mt-0.5 line-clamp-2">{description}</p>
        </div>
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Bottom: Status + Action */}
      <div className="flex items-center justify-between pt-3 border-t border-[rgba(255,255,255,0.06)]">
        <div className="flex items-center gap-2">
          {connected ? (
            <span className="text-xs text-[rgba(255,255,255,0.5)] font-medium truncate max-w-[180px]">
              {statusLabel || "Connected"}
            </span>
          ) : comingSoon ? (
            <span className="text-xs text-[rgba(255,255,255,0.25)] font-medium">Coming soon</span>
          ) : (
            <span className="text-xs text-[rgba(255,255,255,0.3)]">Not configured</span>
          )}
        </div>

        {!comingSoon && (
          connected ? (
            <button
              onClick={handleDisconnect}
              disabled={loading}
              className="text-xs font-medium px-3 py-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] hover:text-white hover:border-[rgba(255,255,255,0.15)] transition-all"
            >
              {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : "Manage"}
            </button>
          ) : isOAuth ? (
            <button
              onClick={onOAuthConnect}
              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-all"
            >
              Connect
            </button>
          ) : !showKeyInput ? (
            <button
              onClick={() => setShowKeyInput(true)}
              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-all"
            >
              Connect
            </button>
          ) : null
        )}
      </div>

      {/* API Key input (slides in below) */}
      {!connected && !isOAuth && !comingSoon && showKeyInput && (
        <div className="mt-3 pt-3 border-t border-[rgba(255,255,255,0.06)] space-y-2">
          <input
            type="password"
            value={apiKey}
            onChange={(e) => { setApiKey(e.target.value); setValidationError(null); }}
            placeholder={inputPlaceholder || "Enter API key"}
            className="input-field text-sm"
            onKeyDown={(e) => e.key === "Enter" && handleConnect()}
          />
          {validationError && (
            <p className="text-xs text-[rgba(255,255,255,0.5)]">{validationError}</p>
          )}
          <div className="flex gap-2">
            <button
              onClick={handleConnect}
              disabled={loading || !apiKey.trim()}
              className="btn-primary flex-1 text-sm py-2 disabled:opacity-50"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Validating...
                </span>
              ) : "Save"}
            </button>
            <button
              onClick={() => { setShowKeyInput(false); setApiKey(""); setValidationError(null); }}
              className="btn-ghost text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
