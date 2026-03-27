"use client";

// This file is no longer used — deals panel is now inline in ChatInterface.
// Kept as empty export to avoid import errors during transition.
export default function DealsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  void open; void onClose;
  return null;
}
