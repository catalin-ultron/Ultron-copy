/**
 * Milestone — celebrates a big result (first 10 deals, first $10k, 100 emails, etc.).
 * Keeps retention strong via positive reinforcement.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, P, QuoteCard, Spacer } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface MilestoneProps {
  firstName?: string;
  milestoneTitle: string;
  milestoneDetail: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function Milestone({
  firstName = "there",
  milestoneTitle,
  milestoneDetail,
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: MilestoneProps) {
  return (
    <Layout
      preview={`You hit ${milestoneTitle}`}
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Big one, {firstName}.</H1>
      <Callout
        title={milestoneTitle}
        body={milestoneDetail}
        footer={
          <EmailButton href={`${appUrl}/dashboard/chat`}>
            Open dashboard
          </EmailButton>
        }
      />
      <P>
        This is the compounding part of Ultron. The operator gets sharper with
        every workflow you run. Keep feeding it and the next milestone arrives
        faster than the last one.
      </P>
      <QuoteCard
        text="The first 10 closed deals took six weeks. The next 10 took nine days. That is the Ultron curve."
        author="Founder"
        role="Growth agency"
      />
      <Spacer />
      <P>
        Celebrate loud. Post it, share it, tell your team. You earned this one.
      </P>
    </Layout>
  );
}
