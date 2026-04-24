"use client";

// ============================================================
// useSectionView — IntersectionObserver-based section view tracking.
//
// Fires Events.SECTION_VIEWED once per (section, page) per session
// as soon as the ref'd element enters ≥40% of the viewport.
//
// Usage:
//   export default function Pricing() {
//     const ref = useSectionView("pricing", "enterprise");
//     return <section ref={ref}>...</section>;
//   }
// ============================================================

import { useEffect, useRef } from "react";
import { track } from "@/lib/analytics/track";
import { Events } from "@/lib/analytics/events";

const firedKeys = new Set<string>();

/**
 * Returns a ref to attach to the section element. Once the element
 * becomes visible, fires `section_viewed` with { section, page } and
 * then stops observing.
 */
export function useSectionView<T extends HTMLElement = HTMLElement>(
  section: string,
  page: string,
  options: { threshold?: number } = {},
) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const key = `${page}::${section}`;
    if (firedKeys.has(key)) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        if (firedKeys.has(key)) return;
        firedKeys.add(key);
        try {
          track(Events.SECTION_VIEWED, { section, page });
        } catch {
          // noop
        }
        io.disconnect();
      },
      { threshold: options.threshold ?? 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [section, page, options.threshold]);

  return ref;
}
