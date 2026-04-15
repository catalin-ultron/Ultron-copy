/**
 * Winback 30 — 30 days inactive. Reminder + social proof.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, P, QuoteCard } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface Winback30Props {
  firstName?: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function Winback30({
  firstName = "there",
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: Winback30Props) {
  return (
    <Layout
      preview="A month without Ultron. Here is what other operators shipped in the same window."
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Thirty days, {firstName}. Here is the cost.</H1>
      <P>
        In the month you were away, the median active Ultron user shipped
        around 80 pieces of outreach, closed 3 to 5 deals, and pulled in a
        full week of content output. The operator does not need breaks. You
        do.
      </P>
      <QuoteCard
        text="I ghosted Ultron for five weeks chasing a new launch. The day I came back, it caught my pipeline up in 20 minutes. I will not do that again."
        author="Early access founder"
        role="B2B SaaS"
      />
      <Callout
        title="Pick the next 30 days back up"
        body="Your account is intact. Your workflows are paused, not deleted. Turn them on and the operator goes back to work tonight."
        footer={
          <EmailButton href={`${appUrl}/dashboard/chat`}>
            Restart my operator
          </EmailButton>
        }
      />
      <P>
        Not the right tool for you right now? Tell me why in a one line reply.
        Real feedback shapes the roadmap more than anything else.
      </P>
    </Layout>
  );
}
