/**
 * Onboarding Day 1 — first 24h activation push.
 * Conversion goal: connect first integration (Gmail, Stripe, or Google Calendar).
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, H2, P } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface OnboardingDay1Props {
  firstName?: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function OnboardingDay1({
  firstName = "there",
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: OnboardingDay1Props) {
  return (
    <Layout
      preview="Connect one tool today and Ultron starts operating in the background."
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Plug Ultron into your stack, {firstName}.</H1>
      <P>
        A business operator without access is just a chatbot. Ultron becomes
        lethal the moment you connect your first real tool.
      </P>
      <H2>Start with the one that moves revenue</H2>
      <P>
        Gmail for outbound. Stripe for pipeline health. Google Calendar for
        bookings. Pick one. Ultron will pull the data, enrich it, and start
        acting on it inside an hour.
      </P>
      <Callout
        title="One click, one integration, one operator"
        body="Connect your first tool and watch Ultron start filling your pipeline tonight."
        footer={
          <EmailButton href={`${appUrl}/dashboard/chat`}>
            Connect integrations
          </EmailButton>
        }
      />
      <P>
        Founders who connect at least one integration in the first 48 hours are
        5 times more likely to close a deal through Ultron inside the first
        week.
      </P>
    </Layout>
  );
}
