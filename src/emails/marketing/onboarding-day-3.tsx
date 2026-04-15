/**
 * Onboarding Day 3 — show what Ultron does when fully fed.
 * Conversion goal: activate first automation (outreach sequence, content plan, or revenue digest).
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, H2, P, QuoteCard } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface OnboardingDay3Props {
  firstName?: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function OnboardingDay3({
  firstName = "there",
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: OnboardingDay3Props) {
  return (
    <Layout
      preview="You have the brief and the integrations. Now turn on the operator."
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Switch Ultron on, {firstName}.</H1>
      <P>
        Most founders spend day 1 exploring. Day 3 is where the work actually
        compounds. Flip on a single automation today and watch Ultron deliver
        output while you sleep.
      </P>
      <H2>Pick one to start</H2>
      <P>
        Outbound: 20 personalized emails a day to your ideal customer list.
        <br />
        Content: a week of social posts written from your real positioning.
        <br />
        Revenue: a daily digest of every deal, paid invoice, and risk in the
        pipeline.
      </P>
      <Callout
        title="One automation. One afternoon. Real output."
        body="Activate your first workflow and Ultron ships its first result before dinner."
        footer={
          <EmailButton href={`${appUrl}/dashboard/chat`}>
            Activate a workflow
          </EmailButton>
        }
      />
      <QuoteCard
        text="We turned on the outbound workflow on a Tuesday. By Friday we had three booked demos and a signed contract."
        author="Early access founder"
        role="SaaS, Series A"
      />
    </Layout>
  );
}
