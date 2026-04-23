"use client";

import { useState, useEffect, useCallback } from "react";

// A BrainFile represents ANY persisted artifact in the user's Brain → Files panel.
// Two sources are merged:
//   - `brain_files`      — user-uploaded documents (PDF/DOCX/CSV/images/audio/video)
//   - `brain_artifacts`  — swarm-generated artifacts (carousels, captions, hooks, videos)
//
// Consumers only care about the BrainFile shape; the `kind` discriminator tells
// them how to render / open the item.
export type BrainFileKind = "upload" | "carousel" | "caption" | "hook" | "video";

export interface BrainFile {
  id: string;
  kind: BrainFileKind;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
  url?: string;
  status?: string;
  chunksCount?: number;
  errorMessage?: string;

  // Artifact-only fields (populated when kind !== "upload")
  hook?: string;
  caption?: string;
  slideCount?: number;
  thumbnailUrl?: string;
  previewUrl?: string;
  swarmFormatId?: string;
  payload?: Record<string, unknown>;
}

interface BrainArtifactRow {
  id: string;
  kind: string;
  title?: string | null;
  hook?: string | null;
  caption?: string | null;
  slide_count?: number | null;
  thumbnail_url?: string | null;
  preview_url?: string | null;
  swarm_format_id?: string | null;
  status?: string;
  created_at: string;
  updated_at?: string;
}

export function useBrainFiles() {
  const [files, setFiles] = useState<BrainFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const fetchFiles = useCallback(async () => {
    try {
      // Fire both requests in parallel. Artifact fetch failures are non-fatal —
      // we still show uploaded files if the artifacts API is down.
      const [filesRes, artifactsRes] = await Promise.all([
        fetch("/api/brain/files", { credentials: "include" }),
        fetch("/api/brain/artifacts", { credentials: "include" }).catch(() => null),
      ]);

      const uploaded: BrainFile[] = filesRes.ok
        ? ((await filesRes.json()).files ?? []).map((f: BrainFile) => ({ ...f, kind: "upload" as const }))
        : [];

      let artifacts: BrainFile[] = [];
      if (artifactsRes && artifactsRes.ok) {
        const payload = (await artifactsRes.json()) as { artifacts?: BrainArtifactRow[] };
        artifacts = (payload.artifacts ?? []).map((a) => ({
          id: a.id,
          kind: (a.kind as BrainFileKind) ?? "carousel",
          name: a.title || `${a.kind} artifact`,
          size: 0, // blobs live in R2; size not tracked in the row
          type: a.kind,
          uploadedAt: a.created_at,
          status: a.status,
          hook: a.hook ?? undefined,
          caption: a.caption ?? undefined,
          slideCount: a.slide_count ?? undefined,
          thumbnailUrl: a.thumbnail_url ?? undefined,
          previewUrl: a.preview_url ?? undefined,
          swarmFormatId: a.swarm_format_id ?? undefined,
        }));
      }

      // Merge, newest first.
      const merged = [...uploaded, ...artifacts].sort(
        (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
      );
      setFiles(merged);
    } catch (err) {
      console.error("[BrainFiles] Fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFiles();
    // Re-fetch when a swarm artifact is saved elsewhere in the app (e.g. from
    // the SwarmCarousel "Save to Brain" button or the generate_carousel tool).
    const handler = () => fetchFiles();
    window.addEventListener("ultron:brain-artifact-saved", handler);
    return () => window.removeEventListener("ultron:brain-artifact-saved", handler);
  }, [fetchFiles]);

  const uploadFiles = useCallback(
    async (fileList: File[]) => {
      setUploading(true);
      try {
        for (const file of fileList) {
          const formData = new FormData();
          formData.append("file", file);
          const res = await fetch("/api/brain/files", {
            method: "POST",
            credentials: "include",
            body: formData,
          });
          if (!res.ok) {
            const data = await res.json();
            throw new Error(data.error || "Upload failed");
          }
        }
        await fetchFiles();
      } catch (err) {
        console.error("[BrainFiles] Upload error:", err);
        throw err;
      } finally {
        setUploading(false);
      }
    },
    [fetchFiles]
  );

  const deleteFile = useCallback(
    async (fileId: string, kind: BrainFileKind = "upload") => {
      try {
        const endpoint = kind === "upload"
          ? `/api/brain/files/${fileId}`
          : `/api/brain/artifacts?id=${encodeURIComponent(fileId)}`;
        const res = await fetch(endpoint, { method: "DELETE", credentials: "include" });
        if (!res.ok) throw new Error("Delete failed");
        setFiles((prev) => prev.filter((f) => f.id !== fileId));
      } catch (err) {
        console.error("[BrainFiles] Delete error:", err);
      }
    },
    []
  );

  const downloadFile = useCallback(async (file: BrainFile) => {
    try {
      // Artifacts: open the hosted preview URL in a new tab; no local blob.
      if (file.kind !== "upload") {
        if (file.previewUrl) window.open(file.previewUrl, "_blank", "noopener,noreferrer");
        return;
      }
      const res = await fetch(`/api/brain/files/${file.id}`, { credentials: "include" });
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error("[BrainFiles] Download error:", err);
    }
  }, []);

  return {
    files,
    loading,
    uploading,
    uploadFiles,
    deleteFile,
    downloadFile,
    refresh: fetchFiles,
  };
}
