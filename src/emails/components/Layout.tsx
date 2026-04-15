/**
 * Base layout every Ultron email inherits from.
 *
 * Enforces:
 *   - light/dark-safe neutral palette
 *   - system-font stack that degrades well across clients
 *   - branded header (logo wordmark)
 *   - consistent footer (legal, address, unsubscribe)
 *
 * Visual direction is intentionally Apollo-adjacent: off-white outer canvas,
 * white inner card, one accent block per message, black CTA buttons.
 */
import {
  Body,
  Container,
  Head,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import * as React from "react";

// ── Brand tokens ──────────────────────────────────────────────────────────
// Keep these in sync with globals.css so the emails look like the app.
export const brand = {
  canvas: "#f4f4f5", // page background (zinc-100)
  card: "#ffffff",
  ink: "#0a0a0a", // near-black headings + CTA
  text: "#27272a", // body copy (zinc-800)
  muted: "#71717a", // secondary text (zinc-500)
  line: "#e4e4e7", // hairlines (zinc-200)
  accent: "#fef08a", // soft yellow highlight (yellow-200) — used sparingly
  accentInk: "#0a0a0a",
  link: "#0a0a0a",
} as const;

const fontStack =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export interface LayoutProps {
  preview: string;
  children: React.ReactNode;
  /** Optional opt-out token — when set, renders an Unsubscribe link in the footer. */
  unsubscribeToken?: string;
  /** Override the base URL used for asset links. Defaults to the prod app. */
  appUrl?: string;
}

export function Layout({
  preview,
  children,
  unsubscribeToken,
  appUrl = "https://app.51ultron.com",
}: LayoutProps) {
  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: brand.canvas,
          fontFamily: fontStack,
          margin: 0,
          padding: "32px 0",
        }}
      >
        <Container
          style={{
            backgroundColor: brand.card,
            borderRadius: 12,
            margin: "0 auto",
            maxWidth: 560,
            padding: "40px 32px",
          }}
        >
          {/* Header: wordmark */}
          <Section style={{ paddingBottom: 24 }}>
            <Text
              style={{
                color: brand.ink,
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: "-0.02em",
                margin: 0,
              }}
            >
              Ultron
            </Text>
          </Section>

          {/* Body */}
          {children}

          {/* Footer */}
          <Hr
            style={{
              borderColor: brand.line,
              borderTop: `1px solid ${brand.line}`,
              margin: "40px 0 24px",
            }}
          />
          <Section>
            <Text
              style={{
                color: brand.muted,
                fontSize: 12,
                lineHeight: "18px",
                margin: 0,
              }}
            >
              Ultron by Nexity Network
              <br />
              Your AI business operator
            </Text>
            <Text
              style={{
                color: brand.muted,
                fontSize: 12,
                lineHeight: "18px",
                margin: "12px 0 0",
              }}
            >
              <Link
                href={`${appUrl}/dashboard/chat`}
                style={{ color: brand.muted, textDecoration: "underline" }}
              >
                Open app
              </Link>
              {unsubscribeToken ? (
                <>
                  {" · "}
                  <Link
                    href={`${appUrl}/api/email/unsubscribe/${unsubscribeToken}`}
                    style={{ color: brand.muted, textDecoration: "underline" }}
                  >
                    Unsubscribe
                  </Link>
                </>
              ) : null}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
