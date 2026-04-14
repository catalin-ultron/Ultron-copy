"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import SignaturePad from "@/components/SignaturePad";
import {
  FileText, Loader2, CheckCircle2, AlertCircle,
  ChevronDown, Shield, Clock,
} from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────

interface AgreementInfo {
  id: string;
  title: string;
  file_name: string;
  file_path: string;
  file_size: number;
}

interface RecipientInfo {
  id: string;
  name: string;
  email: string;
  role: string;
  signing_status: string;
}

interface FieldInfo {
  id: string;
  type: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  required: boolean;
  inserted: boolean;
}

// ── Component ──────────────────────────────────────────────────────────────

export default function SigningPage() {
  const params = useParams();
  const router = useRouter();
  const token = params?.token as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [agreement, setAgreement] = useState<AgreementInfo | null>(null);
  const [recipient, setRecipient] = useState<RecipientInfo | null>(null);
  const [fields, setFields] = useState<FieldInfo[]>([]);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [signature, setSignature] = useState<{ type: string; value: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [completed, setCompleted] = useState(false);

  const STORAGE_BUCKET = "canvas-exports";
  const supabase = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );

  // Load agreement data
  useEffect(() => {
    if (!token) return;

    fetch(`/api/agreements/sign?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Failed to load agreement");
        }
        return res.json();
      })
      .then((data) => {
        setAgreement(data.agreement);
        setRecipient(data.recipient);
        setFields(data.fields || []);

        // Already signed
        if (data.recipient.signing_status === "signed") {
          setSubmitted(true);
        }

        // Load PDF
        if (data.agreement.file_path) {
          supabase.storage
            .from(STORAGE_BUCKET)
            .createSignedUrl(data.agreement.file_path, 3600)
            .then(({ data: urlData }) => {
              if (urlData?.signedUrl) setPdfUrl(urlData.signedUrl);
            });
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token, supabase]);

  // Submit signature
  const handleSubmit = async () => {
    if (!signature || !recipient || submitting) return;

    setSubmitting(true);
    try {
      // Build signatures array — if there are fields, attach to each signature field;
      // if no fields defined, create a single "general" signature
      const signatureFields = fields.filter(
        (f) => f.type === "signature" && !f.inserted
      );
      const signatures =
        signatureFields.length > 0
          ? signatureFields.map((f) => ({
              field_id: f.id,
              signature_image:
                signature.type === "draw" || signature.type === "upload"
                  ? signature.value
                  : null,
              typed_signature:
                signature.type === "type" ? signature.value : null,
            }))
          : [
              {
                field_id: fields[0]?.id || null,
                signature_image:
                  signature.type === "draw" || signature.type === "upload"
                    ? signature.value
                    : null,
                typed_signature:
                  signature.type === "type" ? signature.value : null,
              },
            ];

      const res = await fetch("/api/agreements/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, signatures }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to submit signature");
      }

      const result = await res.json();
      setSubmitted(true);
      setCompleted(result.completed || false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Loading state ──
  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-[rgba(255,255,255,0.3)] animate-spin" />
          <p className="text-[14px] text-[rgba(255,255,255,0.5)]">
            Loading agreement...
          </p>
        </div>
      </div>
    );
  }

  // ── Error state ──
  if (error && !agreement) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center px-6">
        <div className="max-w-md w-full text-center">
          <div className="w-16 h-16 rounded-full bg-[rgba(255,80,80,0.1)] border border-[rgba(255,80,80,0.2)] flex items-center justify-center mx-auto mb-6">
            <AlertCircle className="w-7 h-7 text-red-400" />
          </div>
          <h1 className="text-[22px] text-white font-semibold mb-2">
            Unable to Load Agreement
          </h1>
          <p className="text-[14px] text-[rgba(255,255,255,0.5)] mb-6">
            {error}
          </p>
          <p className="text-[12px] text-[rgba(255,255,255,0.3)]">
            If you believe this is an error, contact the person who sent you
            this link.
          </p>
        </div>
      </div>
    );
  }

  // ── Success state ──
  if (submitted) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center px-6">
        <div className="max-w-md w-full text-center">
          <div className="w-16 h-16 rounded-full bg-[rgba(80,255,120,0.1)] border border-[rgba(80,255,120,0.2)] flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-7 h-7 text-green-400" />
          </div>
          <h1 className="text-[22px] text-white font-semibold mb-2">
            {completed ? "Agreement Complete" : "Signature Submitted"}
          </h1>
          <p className="text-[14px] text-[rgba(255,255,255,0.5)] mb-2">
            {completed
              ? "All parties have signed. The agreement is now complete."
              : `Thank you, ${recipient?.name || ""}. Your signature has been recorded.`}
          </p>
          {!completed && (
            <p className="text-[12px] text-[rgba(255,255,255,0.3)]">
              Waiting for other signers to complete.
            </p>
          )}
          <div className="mt-8 flex items-center justify-center gap-2 text-[11px] text-[rgba(255,255,255,0.25)]">
            <Shield className="w-3.5 h-3.5" />
            <span>Secured by Ultron</span>
          </div>
        </div>
      </div>
    );
  }

  // ── Signing view ──
  return (
    <div className="min-h-screen bg-[#0a0a0a]">
      {/* Header */}
      <div className="border-b border-[rgba(255,255,255,0.08)] bg-[#111]">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center">
              <FileText className="w-4 h-4 text-[rgba(255,255,255,0.4)]" />
            </div>
            <div>
              <h1 className="text-[15px] text-white font-medium">
                {agreement?.title}
              </h1>
              <p className="text-[11px] text-[rgba(255,255,255,0.4)]">
                Signing as {recipient?.name} ({recipient?.email})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[rgba(255,255,255,0.3)]">
            <Shield className="w-3.5 h-3.5" />
            <span>Secure signing</span>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-8 space-y-8">
        {/* Document preview */}
        <div>
          <h2 className="text-[13px] text-[rgba(255,255,255,0.5)] uppercase tracking-wider font-medium mb-3">
            Document
          </h2>
          {pdfUrl ? (
            <div className="h-[500px] rounded-xl border border-[rgba(255,255,255,0.08)] overflow-hidden bg-white">
              <object
                data={pdfUrl}
                type="application/pdf"
                className="w-full h-full"
              >
                <iframe
                  src={pdfUrl}
                  className="w-full h-full border-0"
                  title={agreement?.file_name}
                />
              </object>
            </div>
          ) : (
            <div className="h-[300px] rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] flex flex-col items-center justify-center gap-3">
              <FileText className="w-10 h-10 text-[rgba(255,255,255,0.15)]" />
              <p className="text-[12px] text-[rgba(255,255,255,0.3)]">
                {agreement?.file_name || "Document"}
              </p>
            </div>
          )}
        </div>

        {/* Signature section */}
        <div>
          <h2 className="text-[13px] text-[rgba(255,255,255,0.5)] uppercase tracking-wider font-medium mb-3">
            Your Signature
          </h2>
          <SignaturePad
            onChange={setSignature}
            defaultName={recipient?.name}
          />
        </div>

        {/* Agreement text */}
        <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] p-5">
          <p className="text-[12px] text-[rgba(255,255,255,0.5)] leading-relaxed">
            By clicking &ldquo;Sign Agreement&rdquo; below, I agree that my
            electronic signature is the legal equivalent of my handwritten
            signature. I consent to be legally bound by this agreement.
          </p>
        </div>

        {/* Error message */}
        {error && (
          <div className="rounded-xl border border-[rgba(255,80,80,0.2)] bg-[rgba(255,80,80,0.05)] p-4 flex items-center gap-3">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <p className="text-[12px] text-red-300">{error}</p>
          </div>
        )}

        {/* Submit button */}
        <div className="flex items-center justify-between pt-2 pb-8">
          <div className="flex items-center gap-2 text-[11px] text-[rgba(255,255,255,0.25)]">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {new Date().toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </span>
          </div>
          <button
            onClick={handleSubmit}
            disabled={!signature || submitting}
            className="px-8 py-3 rounded-xl bg-white text-[#0a0a0a] text-[14px] font-semibold hover:bg-[rgba(255,255,255,0.9)] transition-all disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {submitting && (
              <Loader2 className="w-4 h-4 animate-spin" />
            )}
            {submitting ? "Signing..." : "Sign Agreement"}
          </button>
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-[rgba(255,255,255,0.06)] py-6">
        <div className="max-w-3xl mx-auto px-6 flex items-center justify-between">
          <p className="text-[11px] text-[rgba(255,255,255,0.2)]">
            Powered by Ultron
          </p>
          <p className="text-[11px] text-[rgba(255,255,255,0.2)]">
            This document is legally binding once signed by all parties.
          </p>
        </div>
      </div>
    </div>
  );
}
