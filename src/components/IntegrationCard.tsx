"use client";

import { useState, useEffect, useRef } from "react";
import { Loader2, X } from "lucide-react";

type IntegrationCardProps = {
  provider: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  connected: boolean;
  isOAuth?: boolean;
  onConnect: (apiKey: string, metadata?: Record<string, unknown>) => Promise<void>;
  onDisconnect: () => Promise<void>;
  onOAuthConnect?: () => void;
  comingSoon?: boolean;
  statusLabel?: string;
  inputPlaceholder?: string;
  secondInputPlaceholder?: string;
  accessToken?: string | null;
};

export default function IntegrationCard(props: IntegrationCardProps) {
  const {
    provider, name, description, icon, connected, isOAuth,
    onConnect, onDisconnect, onOAuthConnect,
    comingSoon, statusLabel, inputPlaceholder, secondInputPlaceholder, accessToken,
  } = props;
  const [showModal, setShowModal] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [secondInput, setSecondInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input when modal opens
  useEffect(() => {
    if (showModal && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [showModal]);

  // Close modal on Escape
  useEffect(() => {
    if (!showModal) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showModal]);

  function closeModal() {
    setShowModal(false);
    setApiKey("");
    setSecondInput("");
    setValidationError(null);
  }

  async function handleSave() {
    if (!apiKey.trim()) return;
    if (secondInputPlaceholder && !secondInput.trim()) return;
    setLoading(true);
    setValidationError(null);

    // For two-field providers, pack as JSON
    const keyToSave = secondInputPlaceholder
      ? JSON.stringify({ base_url: apiKey.trim().replace(/\/+$/, ""), api_key: secondInput.trim() })
      : apiKey;

    try {
      // Validate the key first
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;
      const res = await fetch("/api/integrations/validate", {
        method: "POST",
        headers,
        body: JSON.stringify({ provider, api_key: keyToSave }),
      });

      const result = await res.json();

      if (!result.valid) {
        setValidationError(result.error || "Invalid key");
        setLoading(false);
        return;
      }

      // Key is valid — save it (parent handles encryption via /api/integrations/save)
      await onConnect(keyToSave, result.details || undefined);
      closeModal();
    } catch {
      setValidationError("Validation failed. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDisconnect() {
    setDisconnecting(true);
    try {
      await onDisconnect();
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <>
      <div
        className={`border rounded-xl p-5 transition-all duration-200 flex flex-col min-h-[180px] ${
          comingSoon
            ? "border-[rgba(255,255,255,0.05)] opacity-50 pointer-events-none"
            : connected
              ? "border-[rgba(255,255,255,0.12)]"
              : "border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.12)]"
        }`}
      >
        {/* Top: Icon + Name + Description */}
        <div className="flex items-start gap-4 mb-4">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.04)]">
            {icon}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-heading font-semibold text-white text-sm">{name}</h3>
            <p className="text-xs text-[rgba(255,255,255,0.55)] mt-0.5 line-clamp-2">{description}</p>
          </div>
        </div>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Bottom: Status + Action */}
        <div className="flex items-center justify-between pt-3 border-t border-[rgba(255,255,255,0.06)]">
          <div className="flex items-center gap-2">
            {connected ? (
              <>
                <span className="w-2 h-2 rounded-full bg-[#34C759] flex-shrink-0" />
                <span className="text-xs text-[rgba(255,255,255,0.5)] font-medium truncate max-w-[180px]">
                  {statusLabel || "Connected"}
                </span>
              </>
            ) : comingSoon ? (
              <span className="text-xs text-[rgba(255,255,255,0.5)] font-medium">Coming soon</span>
            ) : (
              <span className="text-xs text-[rgba(255,255,255,0.5)]">Not configured</span>
            )}
          </div>

          {!comingSoon && (
            connected ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => isOAuth ? onOAuthConnect?.() : setShowModal(true)}
                  className="text-xs font-medium px-3 py-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] hover:text-white hover:border-[rgba(255,255,255,0.15)] transition-all"
                >
                  Reconnect
                </button>
                <button
                  onClick={handleDisconnect}
                  disabled={disconnecting}
                  className="text-xs font-medium px-3 py-1.5 rounded-lg border border-[rgba(255,69,58,0.2)] text-[rgba(255,69,58,0.6)] hover:text-[#FF453A] hover:border-[rgba(255,69,58,0.4)] transition-all"
                >
                  {disconnecting ? <Loader2 className="w-3 h-3 animate-spin" /> : "Disconnect"}
                </button>
              </div>
            ) : isOAuth ? (
              <button
                onClick={onOAuthConnect}
                className="text-xs font-medium px-3 py-1.5 rounded-lg bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-all"
              >
                Connect
              </button>
            ) : (
              <button
                onClick={() => setShowModal(true)}
                className="text-xs font-medium px-3 py-1.5 rounded-lg bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-all"
              >
                Connect
              </button>
            )
          )}
        </div>
      </div>

      {/* API Key Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}
        >
          <div className="bg-[#0A0A0A] border border-[rgba(255,255,255,0.1)] rounded-2xl p-6 w-full max-w-md mx-4 shadow-2xl">
            {/* Modal header */}
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg flex items-center justify-center border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.04)]">
                  {icon}
                </div>
                <h3 className="font-heading font-semibold text-white text-base">
                  {connected ? `Reconnect ${name}` : `Connect ${name}`}
                </h3>
              </div>
              <button
                onClick={closeModal}
                className="text-[rgba(255,255,255,0.3)] hover:text-white transition-colors p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Input */}
            <div className="space-y-3">
              <input
                ref={inputRef}
                type={secondInputPlaceholder ? "text" : "password"}
                value={apiKey}
                onChange={(e) => { setApiKey(e.target.value); setValidationError(null); }}
                placeholder={inputPlaceholder || "Enter API key"}
                className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-4 py-3 text-sm text-white placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(218,78,36,0.4)] transition-colors"
                onKeyDown={(e) => e.key === "Enter" && !secondInputPlaceholder && handleSave()}
              />

              {secondInputPlaceholder && (
                <input
                  type="password"
                  value={secondInput}
                  onChange={(e) => { setSecondInput(e.target.value); setValidationError(null); }}
                  placeholder={secondInputPlaceholder}
                  className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-4 py-3 text-sm text-white placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(218,78,36,0.4)] transition-colors"
                  onKeyDown={(e) => e.key === "Enter" && handleSave()}
                />
              )}

              {validationError && (
                <p className="text-xs text-[#FF453A]">{validationError}</p>
              )}

              {/* Buttons */}
              <div className="flex gap-3 pt-1">
                <button
                  onClick={handleSave}
                  disabled={loading || !apiKey.trim() || (!!secondInputPlaceholder && !secondInput.trim())}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#DA4E24] text-white text-sm font-medium hover:bg-[#E8622C] transition-all disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Validating...
                    </>
                  ) : "Save"}
                </button>
                <button
                  onClick={closeModal}
                  className="px-4 py-2.5 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] text-sm font-medium hover:text-white hover:border-[rgba(255,255,255,0.15)] transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
