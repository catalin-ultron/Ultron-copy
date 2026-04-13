"use client";

import React, { useState, useCallback } from "react";
import {
  X, FileText, Clock, CheckCircle2, AlertCircle, PenTool,
  Plus, Trash2, Send, ChevronRight, Mail, User, Shield,
  Eye, Edit3, UserPlus, ArrowRight, Check,
} from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────

type DocumentStatus = "draft" | "pending" | "signed" | "completed" | "expired";
type RecipientRole = "signer" | "approver" | "viewer" | "cc";
type SigningStatus = "not_signed" | "signed" | "rejected";

interface Signer {
  name: string;
  email: string;
  role: RecipientRole;
  status: SigningStatus;
  order: number;
}

interface BrainDocument {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  status: DocumentStatus;
  createdAt: string;
  updatedAt: string;
  signers?: { name: string; email: string; signed: boolean }[];
  url?: string;
}

interface DocumentDetailModalProps {
  document: BrainDocument;
  open: boolean;
  onClose: () => void;
  onUpdateDocument: (doc: BrainDocument) => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<DocumentStatus, { label: string; icon: typeof Clock; color: string; bg: string; border: string }> = {
  draft: { label: "Draft", icon: Edit3, color: "text-[rgba(255,255,255,0.6)]", bg: "bg-[rgba(255,255,255,0.06)]", border: "border-[rgba(255,255,255,0.1)]" },
  pending: { label: "Pending Signatures", icon: Clock, color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/20" },
  signed: { label: "Signed", icon: PenTool, color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/20" },
  completed: { label: "Completed", icon: CheckCircle2, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/20" },
  expired: { label: "Expired", icon: AlertCircle, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/20" },
};

const ROLE_CONFIG: Record<RecipientRole, { label: string; icon: typeof User; desc: string }> = {
  signer: { label: "Signer", icon: PenTool, desc: "Must sign to complete" },
  approver: { label: "Approver", icon: Shield, desc: "Must approve to complete" },
  viewer: { label: "Viewer", icon: Eye, desc: "Must view to complete" },
  cc: { label: "CC", icon: Mail, desc: "Receives a copy" },
};

const SIGNER_COLORS = ["#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#06B6D4", "#F97316"];

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

type TabId = "details" | "signers";

// ── Component ──────────────────────────────────────────────────────────────

export default function DocumentDetailModal({ document: doc, open, onClose, onUpdateDocument }: DocumentDetailModalProps) {
  const [activeTab, setActiveTab] = useState<TabId>("details");
  const [signers, setSigners] = useState<Signer[]>(() =>
    (doc.signers || []).map((s, i) => ({
      name: s.name, email: s.email, role: "signer" as RecipientRole,
      status: s.signed ? "signed" as SigningStatus : "not_signed" as SigningStatus, order: i + 1,
    }))
  );
  const [newSignerName, setNewSignerName] = useState("");
  const [newSignerEmail, setNewSignerEmail] = useState("");
  const [newSignerRole, setNewSignerRole] = useState<RecipientRole>("signer");
  const [showAddSigner, setShowAddSigner] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState(doc.title);
  const [sendConfirm, setSendConfirm] = useState(false);

  if (!open) return null;

  const statusCfg = STATUS_CONFIG[doc.status];
  const StatusIcon = statusCfg.icon;
  const signedCount = signers.filter(s => s.status === "signed").length;
  const isDraft = doc.status === "draft";
  const isPending = doc.status === "pending";

  const addSigner = () => {
    if (!newSignerName.trim() || !newSignerEmail.trim()) return;
    const signer: Signer = {
      name: newSignerName.trim(), email: newSignerEmail.trim(),
      role: newSignerRole, status: "not_signed", order: signers.length + 1,
    };
    const updated = [...signers, signer];
    setSigners(updated);
    setNewSignerName(""); setNewSignerEmail(""); setNewSignerRole("signer"); setShowAddSigner(false);
    onUpdateDocument({ ...doc, signers: updated.map(s => ({ name: s.name, email: s.email, signed: s.status === "signed" })) });
  };

  const removeSigner = (index: number) => {
    const updated = signers.filter((_, i) => i !== index).map((s, i) => ({ ...s, order: i + 1 }));
    setSigners(updated);
    onUpdateDocument({ ...doc, signers: updated.map(s => ({ name: s.name, email: s.email, signed: s.status === "signed" })) });
  };

  const toggleSignerStatus = (index: number) => {
    const updated = signers.map((s, i) => i === index ? { ...s, status: (s.status === "signed" ? "not_signed" : "signed") as SigningStatus } : s);
    setSigners(updated);
    const allSigned = updated.filter(s => s.role !== "cc").every(s => s.status === "signed");
    const newStatus: DocumentStatus = allSigned && updated.length > 0 ? "completed" : doc.status;
    onUpdateDocument({ ...doc, status: newStatus, signers: updated.map(s => ({ name: s.name, email: s.email, signed: s.status === "signed" })) });
  };

  const sendForSigning = () => {
    onUpdateDocument({ ...doc, status: "pending", updatedAt: new Date().toISOString() });
    setSendConfirm(false);
  };

  const changeStatus = (status: DocumentStatus) => {
    onUpdateDocument({ ...doc, status, updatedAt: new Date().toISOString() });
  };

  const saveTitle = () => {
    if (titleValue.trim()) {
      onUpdateDocument({ ...doc, title: titleValue.trim() });
    }
    setEditingTitle(false);
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[85vh] bg-[#141414] border border-[rgba(255,255,255,0.1)] rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* ── Header ── */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[rgba(255,255,255,0.07)] shrink-0">
          <div className="w-9 h-9 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4 text-[rgba(255,255,255,0.35)]" />
          </div>
          <div className="flex-1 min-w-0">
            {editingTitle && isDraft ? (
              <input value={titleValue} onChange={e => setTitleValue(e.target.value)} onBlur={saveTitle}
                onKeyDown={e => { if (e.key === "Enter") saveTitle(); if (e.key === "Escape") { setTitleValue(doc.title); setEditingTitle(false); }}}
                autoFocus className="w-full bg-transparent text-[15px] text-white font-medium focus:outline-none border-b border-blue-500/50 pb-0.5" />
            ) : (
              <p className="text-[15px] text-white font-medium truncate cursor-pointer group" onClick={() => isDraft && setEditingTitle(true)}>
                {doc.title}
                {isDraft && <Edit3 className="w-3 h-3 inline ml-1.5 text-[rgba(255,255,255,0.2)] group-hover:text-[rgba(255,255,255,0.5)]" />}
              </p>
            )}
            <p className="text-[11px] text-[rgba(255,255,255,0.35)]">{doc.fileName} · {formatFileSize(doc.fileSize)}</p>
          </div>
          <div className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-medium border ${statusCfg.bg} ${statusCfg.color} ${statusCfg.border}`}>
            <StatusIcon className="w-3 h-3" /> {statusCfg.label}
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── Tabs ── */}
        <div className="flex items-center gap-0 px-5 border-b border-[rgba(255,255,255,0.07)] shrink-0">
          {(["details", "signers"] as TabId[]).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 text-[12px] font-medium transition-all border-b-2 ${
                activeTab === tab ? "text-white border-white" : "text-[rgba(255,255,255,0.4)] border-transparent hover:text-white"
              }`}>
              {tab === "details" ? "Details" : `Signers (${signers.length})`}
            </button>
          ))}
        </div>

        {/* ── Content ── */}
        <div className="flex-1 min-h-0 overflow-y-auto [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[rgba(255,255,255,0.12)] [&::-webkit-scrollbar-thumb]:rounded-full">
          {activeTab === "details" ? (
            <div className="p-5 flex flex-col gap-4">
              {/* Status section */}
              <div className="flex flex-col gap-3">
                <h3 className="text-[11px] font-medium text-[rgba(255,255,255,0.35)] uppercase tracking-wider">Status</h3>
                <div className="flex items-center gap-2 flex-wrap">
                  {(["draft", "pending", "signed", "completed"] as DocumentStatus[]).map(status => {
                    const cfg = STATUS_CONFIG[status];
                    const Icon = cfg.icon;
                    const isActive = doc.status === status;
                    return (
                      <button key={status} onClick={() => changeStatus(status)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium border transition-all ${
                          isActive ? `${cfg.bg} ${cfg.color} ${cfg.border}` : "border-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)] hover:border-[rgba(255,255,255,0.12)]"
                        }`}>
                        <Icon className="w-3 h-3" /> {cfg.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Info grid */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "File Name", value: doc.fileName },
                  { label: "File Size", value: formatFileSize(doc.fileSize) },
                  { label: "Created", value: new Date(doc.createdAt).toLocaleDateString() },
                  { label: "Last Updated", value: new Date(doc.updatedAt).toLocaleDateString() },
                ].map(item => (
                  <div key={item.label} className="p-3 rounded-xl bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)]">
                    <p className="text-[10px] text-[rgba(255,255,255,0.3)] mb-1">{item.label}</p>
                    <p className="text-[13px] text-white truncate">{item.value}</p>
                  </div>
                ))}
              </div>

              {/* Signing progress */}
              {signers.length > 0 && (
                <div>
                  <h3 className="text-[11px] font-medium text-[rgba(255,255,255,0.35)] uppercase tracking-wider mb-2">Signing Progress</h3>
                  <div className="h-2 rounded-full bg-[rgba(255,255,255,0.06)] overflow-hidden">
                    <div className="h-full rounded-full bg-green-500 transition-all duration-500"
                      style={{ width: `${signers.length > 0 ? (signedCount / signers.length) * 100 : 0}%` }} />
                  </div>
                  <p className="text-[11px] text-[rgba(255,255,255,0.35)] mt-1.5">{signedCount} of {signers.length} signed</p>
                </div>
              )}
            </div>
          ) : (
            /* ── Signers Tab ── */
            <div className="p-5 flex flex-col gap-3">
              {/* Existing signers */}
              {signers.map((signer, i) => {
                const roleCfg = ROLE_CONFIG[signer.role];
                const RoleIcon = roleCfg.icon;
                const color = SIGNER_COLORS[i % SIGNER_COLORS.length];
                return (
                  <div key={i} className="flex items-center gap-3 p-3 rounded-xl border border-[rgba(255,255,255,0.07)] bg-[rgba(255,255,255,0.02)] group">
                    {/* Avatar */}
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-bold shrink-0"
                      style={{ backgroundColor: color + "20", color }}>
                      {signer.name.charAt(0).toUpperCase()}
                    </div>
                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] text-white font-medium truncate">{signer.name}</p>
                      <p className="text-[11px] text-[rgba(255,255,255,0.35)] truncate">{signer.email}</p>
                    </div>
                    {/* Role badge */}
                    <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[rgba(255,255,255,0.05)] text-[10px] text-[rgba(255,255,255,0.45)] shrink-0">
                      <RoleIcon className="w-2.5 h-2.5" /> {roleCfg.label}
                    </div>
                    {/* Status */}
                    <button onClick={() => (isPending || isDraft) && toggleSignerStatus(i)} title="Toggle signed status"
                      className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 transition-all ${
                        signer.status === "signed" ? "bg-green-500/10 text-green-400 border border-green-500/20" :
                        signer.status === "rejected" ? "bg-red-500/10 text-red-400 border border-red-500/20" :
                        "bg-[rgba(255,255,255,0.04)] text-[rgba(255,255,255,0.35)] border border-[rgba(255,255,255,0.06)] hover:border-[rgba(255,255,255,0.15)]"
                      }`}>
                      {signer.status === "signed" ? <><Check className="w-2.5 h-2.5" /> Signed</> :
                       signer.status === "rejected" ? <><AlertCircle className="w-2.5 h-2.5" /> Rejected</> :
                       <><Clock className="w-2.5 h-2.5" /> Pending</>}
                    </button>
                    {/* Remove */}
                    {isDraft && (
                      <button onClick={() => removeSigner(i)}
                        className="p-1 rounded-md opacity-0 group-hover:opacity-100 text-[rgba(255,255,255,0.3)] hover:text-red-400 hover:bg-red-500/10 transition-all">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}

              {/* Add signer form */}
              {isDraft && (
                showAddSigner ? (
                  <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-blue-400" />
                      <span className="text-[13px] text-white font-medium">Add Signer</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input value={newSignerName} onChange={e => setNewSignerName(e.target.value)} placeholder="Full name"
                        className="bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-[12px] text-white placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-blue-500/40" />
                      <input value={newSignerEmail} onChange={e => setNewSignerEmail(e.target.value)} placeholder="Email address" type="email"
                        className="bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-[12px] text-white placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-blue-500/40" />
                    </div>
                    {/* Role selector */}
                    <div className="flex items-center gap-1.5">
                      {(["signer", "approver", "viewer", "cc"] as RecipientRole[]).map(role => {
                        const cfg = ROLE_CONFIG[role];
                        const Icon = cfg.icon;
                        return (
                          <button key={role} onClick={() => setNewSignerRole(role)}
                            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-medium transition-all ${
                              newSignerRole === role ? "bg-blue-500/15 text-blue-400 border border-blue-500/30" : "text-[rgba(255,255,255,0.4)] border border-[rgba(255,255,255,0.06)] hover:text-white hover:border-[rgba(255,255,255,0.12)]"
                            }`}>
                            <Icon className="w-2.5 h-2.5" /> {cfg.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2 justify-end">
                      <button onClick={() => { setShowAddSigner(false); setNewSignerName(""); setNewSignerEmail(""); }}
                        className="px-3 py-1.5 text-[11px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors">Cancel</button>
                      <button onClick={addSigner} disabled={!newSignerName.trim() || !newSignerEmail.trim()}
                        className="px-4 py-1.5 text-[11px] font-medium rounded-lg bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 transition-all disabled:opacity-30">
                        Add
                      </button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => setShowAddSigner(true)}
                    className="flex items-center justify-center gap-1.5 p-3 rounded-xl border border-dashed border-[rgba(255,255,255,0.1)] text-[12px] text-[rgba(255,255,255,0.35)] hover:text-white hover:border-[rgba(255,255,255,0.2)] hover:bg-[rgba(255,255,255,0.02)] transition-all">
                    <Plus className="w-3.5 h-3.5" /> Add Signer
                  </button>
                )
              )}

              {signers.length === 0 && !showAddSigner && (
                <div className="flex flex-col items-center justify-center py-8 gap-2 text-[rgba(255,255,255,0.25)]">
                  <UserPlus className="w-6 h-6" />
                  <p className="text-[12px]">No signers yet</p>
                  {isDraft && <p className="text-[10px] text-[rgba(255,255,255,0.2)]">Add signers to send this document for signatures</p>}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-[rgba(255,255,255,0.07)] shrink-0 bg-[#141414]">
          <button onClick={onClose} className="px-3 py-1.5 text-[11px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors">Close</button>
          <div className="flex items-center gap-2">
            {isDraft && signers.length > 0 && (
              sendConfirm ? (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-amber-400">Send to {signers.length} recipient{signers.length > 1 ? "s" : ""}?</span>
                  <button onClick={() => setSendConfirm(false)} className="px-3 py-1.5 text-[11px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors">Cancel</button>
                  <button onClick={sendForSigning}
                    className="flex items-center gap-1.5 px-4 py-1.5 text-[11px] font-medium rounded-lg bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 transition-all">
                    <Send className="w-3 h-3" /> Confirm Send
                  </button>
                </div>
              ) : (
                <button onClick={() => setSendConfirm(true)}
                  className="flex items-center gap-1.5 px-4 py-1.5 text-[11px] font-medium rounded-lg bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 transition-all">
                  <Send className="w-3 h-3" /> Send for Signing
                </button>
              )
            )}
            {isPending && signedCount === signers.length && signers.length > 0 && (
              <button onClick={() => changeStatus("completed")}
                className="flex items-center gap-1.5 px-4 py-1.5 text-[11px] font-medium rounded-lg bg-green-500/15 text-green-400 border border-green-500/30 hover:bg-green-500/25 transition-all">
                <CheckCircle2 className="w-3 h-3" /> Mark Complete
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
