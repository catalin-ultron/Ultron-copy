/**
 * Composable building blocks shared across all templates.
 *
 *   <H1>, <H2>        Hierarchy
 *   <P>               Body paragraph
 *   <Callout>         Yellow accent panel (Apollo-style hero)
 *   <InfoCard>        White framed card for stats / metadata
 *   <StatRow>         Label + big number row for digests
 *   <QuoteCard>       Social-proof block (no quote marks rendered)
 */
import { Section, Text } from "@react-email/components";
import * as React from "react";
import { brand } from "./Layout";

export function H1({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        color: brand.ink,
        fontSize: 28,
        fontWeight: 700,
        letterSpacing: "-0.02em",
        lineHeight: "34px",
        margin: "0 0 12px",
      }}
    >
      {children}
    </Text>
  );
}

export function H2({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        color: brand.ink,
        fontSize: 20,
        fontWeight: 700,
        letterSpacing: "-0.01em",
        lineHeight: "26px",
        margin: "24px 0 8px",
      }}
    >
      {children}
    </Text>
  );
}

export function P({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        color: brand.text,
        fontSize: 15,
        lineHeight: "24px",
        margin: "0 0 16px",
      }}
    >
      {children}
    </Text>
  );
}

/** Yellow accent hero panel. Keep to one per email. */
export function Callout({
  title,
  body,
  footer,
}: {
  title: string;
  body?: string;
  footer?: React.ReactNode;
}) {
  return (
    <Section
      style={{
        backgroundColor: brand.accent,
        borderRadius: 12,
        margin: "12px 0 24px",
        padding: "28px 24px",
      }}
    >
      <Text
        style={{
          color: brand.accentInk,
          fontSize: 22,
          fontWeight: 700,
          letterSpacing: "-0.01em",
          lineHeight: "28px",
          margin: "0 0 8px",
        }}
      >
        {title}
      </Text>
      {body ? (
        <Text
          style={{
            color: brand.accentInk,
            fontSize: 15,
            lineHeight: "22px",
            margin: "0 0 16px",
          }}
        >
          {body}
        </Text>
      ) : null}
      {footer}
    </Section>
  );
}

export function InfoCard({ children }: { children: React.ReactNode }) {
  return (
    <Section
      style={{
        backgroundColor: brand.card,
        border: `1px solid ${brand.line}`,
        borderRadius: 10,
        margin: "12px 0 24px",
        padding: "20px 20px",
      }}
    >
      {children}
    </Section>
  );
}

export function StatRow({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <Section
      style={{
        padding: "10px 0",
      }}
    >
      <table
        role="presentation"
        cellPadding={0}
        cellSpacing={0}
        style={{ width: "100%", borderCollapse: "collapse" }}
      >
        <tbody>
          <tr>
            <td style={{ color: brand.muted, fontSize: 13, textAlign: "left" }}>
              {label}
            </td>
            <td
              style={{
                color: brand.ink,
                fontSize: 20,
                fontWeight: 700,
                textAlign: "right",
              }}
            >
              {value}
            </td>
          </tr>
        </tbody>
      </table>
    </Section>
  );
}

/** Social-proof card. Note: no quotation marks around the text by design. */
export function QuoteCard({
  text,
  author,
  role,
}: {
  text: string;
  author: string;
  role?: string;
}) {
  return (
    <Section
      style={{
        backgroundColor: "#fafafa",
        borderLeft: `3px solid ${brand.ink}`,
        borderRadius: 6,
        margin: "8px 0 16px",
        padding: "14px 18px",
      }}
    >
      <Text
        style={{
          color: brand.ink,
          fontSize: 15,
          fontStyle: "italic",
          lineHeight: "22px",
          margin: "0 0 6px",
        }}
      >
        {text}
      </Text>
      <Text
        style={{
          color: brand.muted,
          fontSize: 13,
          margin: 0,
        }}
      >
        {author}
        {role ? `, ${role}` : ""}
      </Text>
    </Section>
  );
}

export function Spacer({ size = 16 }: { size?: number }) {
  return <div style={{ height: size, lineHeight: "1px" }}>&nbsp;</div>;
}
