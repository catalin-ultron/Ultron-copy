/**
 * Email OTP for gated shared links.
 */
import * as React from "react";
import { Section, Text } from "@react-email/components";
import { Layout } from "../components/Layout";
import { H1, P } from "../components/Blocks";
import { brand } from "../components/Layout";

export interface ShareOtpProps {
  code: string;
  linkName: string;
  expiresInMinutes: number;
  appUrl?: string;
}

export default function ShareOtp({
  code,
  linkName,
  expiresInMinutes,
  appUrl = "https://app.51ultron.com",
}: ShareOtpProps) {
  return (
    <Layout preview={`Your verification code: ${code}`} appUrl={appUrl}>
      <H1>Verify your email</H1>
      <P>
        You are accessing <strong>{linkName}</strong>. Enter this code to
        continue.
      </P>
      <Section
        style={{
          backgroundColor: brand.accent,
          borderRadius: 12,
          margin: "12px 0 20px",
          padding: "24px",
          textAlign: "center",
        }}
      >
        <Text
          style={{
            color: brand.accentInk,
            fontSize: 36,
            fontWeight: 800,
            letterSpacing: "0.5em",
            margin: 0,
          }}
        >
          {code}
        </Text>
      </Section>
      <P>
        This code expires in {expiresInMinutes} minute
        {expiresInMinutes === 1 ? "" : "s"}. If you did not request this,
        ignore this message.
      </P>
    </Layout>
  );
}
