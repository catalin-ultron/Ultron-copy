/**
 * Branded CTA button. Solid black on light or yellow backgrounds.
 *
 * Uses inline-block + padding instead of the Button component from
 * react-email because older clients (Outlook, some Gmail web builds) render
 * that as table-cell which sometimes collapses the padding. Anchor-with-
 * padding is the most portable pattern.
 */
import { Link } from "@react-email/components";
import * as React from "react";
import { brand } from "./Layout";

export interface EmailButtonProps {
  href: string;
  children: React.ReactNode;
  /** "primary" = solid black; "secondary" = outlined. Default primary. */
  variant?: "primary" | "secondary";
  /** Full-width on larger screens. Defaults to false (inline). */
  block?: boolean;
}

export function EmailButton({
  href,
  children,
  variant = "primary",
  block = false,
}: EmailButtonProps) {
  const base: React.CSSProperties = {
    borderRadius: 8,
    display: block ? "block" : "inline-block",
    fontSize: 14,
    fontWeight: 600,
    lineHeight: "20px",
    padding: "12px 20px",
    textAlign: "center",
    textDecoration: "none",
  };
  const primary: React.CSSProperties = {
    backgroundColor: brand.ink,
    color: "#ffffff",
  };
  const secondary: React.CSSProperties = {
    backgroundColor: "#ffffff",
    border: `1px solid ${brand.line}`,
    color: brand.ink,
  };
  return (
    <Link
      href={href}
      style={{ ...base, ...(variant === "primary" ? primary : secondary) }}
    >
      {children}
    </Link>
  );
}
