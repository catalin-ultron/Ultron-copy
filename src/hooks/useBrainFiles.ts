"use client";

import { useState, useEffect, useCallback } from "react";

interface BrainFile {
  id: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
  url?: string;
  status?: string;
  chunksCount?: number;
  errorMessage?: string;
}

export function useBrainFiles() {
  const [files, setFiles] = useState<BrainFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const fetchFiles = useCallback(async () => {
    try {
      const res = await fetch("/api/brain/files", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch files");
      const data = await res.json();
      setFiles(data.files || []);
    } catch (err) {
      console.error("[BrainFiles] Fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFiles();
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
    async (fileId: string) => {
      try {
        const res = await fetch(`/api/brain/files/${fileId}`, {
          method: "DELETE",
          credentials: "include",
        });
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
      const res = await fetch(`/api/brain/files/${file.id}`, {
        credentials: "include",
      });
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
