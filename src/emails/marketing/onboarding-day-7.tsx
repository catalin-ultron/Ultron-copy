/**
 * Onboarding Day 7 — first-week review.
 * Conversion goal: retention + upgrade consideration.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, H2, InfoCard, P, StatRow } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface OnboardingDay7Props {
  firstName?: string;
  tasksCompleted?: number;
  emailsSent?: number;
  revenueTracked?: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function OnboardingDay7({
  firstName = "there",
  tasksCompleted = 0,
  emailsSent = 0,
  revenueTracked = "$0",
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: OnboardingDay7Props) {
  return (
    <Layout
      preview={`Week one: ${tasksCompleted} tasks shipped, ${emailsSent} emails sent`}
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Seven days in, {firstName}. Here is the receipt.</H1>
      <P>
        Most tools sell you the promise. Ultron shows you the output. This is
        what happened in your account this week.
      </P>
      <InfoCard>
        <StatRow label="Tasks shipped" value={tasksCompleted} />
        <StatRow label="Outreach sent" value={emailsSent} />
        <StatRow label="Revenue tracked" value={revenueTracked} />
      </InfoCard>
      <H2>Week two is where it compounds</H2>
      <P>
        Add a second workflow. Give Ultron a clearer brief. Connect the tool
        you have been avoiding. Every added signal makes the operator sharper,
        faster, and more valuable.
      </P>
      <Callout
        title="Double your operator surface area"
        body="Founders who activate 2 plus workflows in week 2 stay on Ultron 4x longer than those who stop at 1."
        footer={
          <EmailButton href={`${appUrl}/dashboard/chat`}>
            Expand your setup
          </EmailButton>
        }
      />
    </Layout>
  );
}
