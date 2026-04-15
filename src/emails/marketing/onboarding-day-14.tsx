/**
 * Onboarding Day 14 — habit formation.
 * Conversion goal: convert trial to paid / lock in the habit.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, P, QuoteCard, Spacer } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface OnboardingDay14Props {
  firstName?: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function OnboardingDay14({
  firstName = "there",
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: OnboardingDay14Props) {
  return (
    <Layout
      preview="Two weeks of Ultron. The operators who stay win the next quarter."
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Two weeks in, {firstName}. Time to decide.</H1>
      <P>
        You have seen Ultron ship outbound, close deals, write content, and run
        the reporting layer of your business without supervision. The question
        is no longer whether it works. It is whether you want that operator
        running full time.
      </P>
      <QuoteCard
        text="I cancelled two hires after a month on Ultron. Not because I wanted to save money, because I did not need them anymore."
        author="Founder"
        role="B2B agency, 12 employees"
      />
      <Callout
        title="Lock in the operator"
        body="Upgrade now and Ultron scales with every workflow you add. Pause, and the pipeline goes quiet the moment the trial ends."
        footer={
          <EmailButton href={`${appUrl}/dashboard/chat`}>Upgrade your plan</EmailButton>
        }
      />
      <Spacer />
      <P>
        Any question before you decide? Reply to this email. A real human at
        Nexity Network reads every response.
      </P>
    </Layout>
  );
}
