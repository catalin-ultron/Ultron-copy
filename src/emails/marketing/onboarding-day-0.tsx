/**
 * Onboarding Day 0 — sent 2 hours after signup if user has not completed setup.
 * Conversion goal: complete the setup brief.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, P, Spacer } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface OnboardingDay0Props {
  firstName?: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function OnboardingDay0({
  firstName = "there",
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: OnboardingDay0Props) {
  return (
    <Layout
      preview="Ninety seconds between you and an AI operator running your business."
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>{firstName}, you are one step from autopilot.</H1>
      <P>
        Ultron cannot start working until you tell it what to do. That part
        takes 90 seconds. Once the brief is in, it builds your outreach, your
        content calendar, and your revenue pipeline in the background.
      </P>
      <Callout
        title="Finish the 90 second brief"
        body="Describe your business, your ideal customer, and your goal for the next 30 days. Ultron turns that into an operating plan automatically."
        footer={
          <EmailButton href={`${appUrl}/dashboard/chat`}>
            Finish setup
          </EmailButton>
        }
      />
      <P>
        Every hour you wait is an hour of manual work Ultron could already be
        handling. The founders who finish setup on day one get 3x the value
        from their first month.
      </P>
      <Spacer />
      <P>
        Catalin
      </P>
    </Layout>
  );
}
