/**
 * Welcome email — sent immediately after signup.
 *
 * Goals:
 *   1. Confirm the account is live
 *   2. Land the one-liner on what Ultron does
 *   3. Push the user to the primary activation action (open the dashboard)
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, P, Spacer } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface WelcomeProps {
  firstName?: string;
  appUrl?: string;
}

export default function Welcome({
  firstName = "there",
  appUrl = "https://app.51ultron.com",
}: WelcomeProps) {
  return (
    <Layout
      preview={`Welcome to Ultron. Your AI operator is live.`}
      appUrl={appUrl}
    >
      <H1>Welcome to Ultron, {firstName}.</H1>
      <P>
        Your AI business operator is live. It runs outreach, closes deals, ships
        content, and reports back to you every morning. Stop managing tools.
        Start managing outcomes.
      </P>
      <Callout
        title="Step 1 takes 90 seconds"
        body="Tell Ultron what your business does and who you sell to. It builds a full operating plan from that single brief."
        footer={
          <EmailButton href={`${appUrl}/dashboard/chat`}>
            Start onboarding
          </EmailButton>
        }
      />
      <P>
        Most operators see their first automated task ship within 24 hours. The
        longer you wait, the more hours you hand back to manual work you already
        paid Ultron to handle.
      </P>
      <Spacer />
      <P>
        Catalin, founder of Nexity Network
      </P>
    </Layout>
  );
}
