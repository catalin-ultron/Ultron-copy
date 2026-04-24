"use client";

// ============================================================
// Declarative CTA tracking — no inline onClick analytics sprawl.
//
// Usage:
//   <TrackedLink href="/signup" location="hero" label="Try Ultron">
//     Try Ultron
//   </TrackedLink>
//
// For external URLs that open in a new tab, set `external`:
//   <TrackedLink href={DECK_URL} external location="deal_closing" label="Investment deck">
//     View investment deck
//   </TrackedLink>
//
// For non-link buttons use <TrackedButton>.
// ============================================================

import Link from "next/link";
import { track } from "@/lib/analytics/track";
import { Events, type EventProps } from "@/lib/analytics/events";

type ExtraProps = Omit<EventProps[typeof Events.CTA_CLICKED], "location" | "label" | "destination" | "page">;

interface TrackedLinkProps {
  href: string;
  location: string;
  label: string;
  external?: boolean;
  extra?: ExtraProps;
  className?: string;
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}

export function TrackedLink({ href, location, label, external, extra, className, children, onClick }: TrackedLinkProps) {
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    try {
      track(Events.CTA_CLICKED, {
        location,
        label,
        destination: href,
        page: typeof window !== "undefined" ? window.location.pathname : undefined,
        ...(extra ?? {}),
      });
    } catch {
      // noop
    }
    onClick?.(e);
  };

  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        onClick={handleClick}
      >
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={className} onClick={handleClick}>
      {children}
    </Link>
  );
}

interface TrackedButtonProps {
  location: string;
  label: string;
  extra?: ExtraProps;
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

export function TrackedButton({ location, label, extra, className, disabled, type = "button", children, onClick }: TrackedButtonProps) {
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    try {
      track(Events.CTA_CLICKED, {
        location,
        label,
        page: typeof window !== "undefined" ? window.location.pathname : undefined,
        ...(extra ?? {}),
      });
    } catch {
      // noop
    }
    onClick?.(e);
  };

  return (
    <button type={type} className={className} disabled={disabled} onClick={handleClick}>
      {children}
    </button>
  );
}
