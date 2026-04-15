/**
 * Upgrade prompt — triggered when a user hits a plan limit.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, H2, InfoCard, P, StatRow } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface UpgradePromptProps {
  firstName?: string;
  limitReached: string;
  currentPlan: string;
  suggestedPlan: string;
  upgradeUrl: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function UpgradePrompt({
  firstName = "there",
  limitReached,
  currentPlan,
  suggestedPlan,
  upgradeUrl,
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: UpgradePromptProps) {
  return (
    <Layout
      preview={`You just hit the ${limitReached} ceiling on ${currentPlan}.`}
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>You outgrew the plan, {firstName}.</H1>
      <P>
        You just hit the {limitReached} limit on {currentPlan}. Ultron has
        paused that workflow so your account stays clean. The good news: that
        ceiling disappears on {suggestedPlan}.
      </P>
      <InfoCard>
        <StatRow label="Current plan" value={currentPlan} />
        <StatRow label="Hit ceiling on" value={limitReached} />
        <StatRow label="Next tier" value={suggestedPlan} />
      </InfoCard>
      <Callout
        title={`Move to ${suggestedPlan}`}
        body="Instant unlock. Your paused workflows resume the moment the upgrade goes through."
        footer={<EmailButton href={upgradeUrl}>Upgrade now</EmailButton>}
      />
      <H2>Why founders upgrade</H2>
      <P>
        Every paused workflow is a pipeline gap. One missed outreach day costs
        more than a month of plan difference. Close the gap while the signal is
        still fresh.
      </P>
    </Layout>
  );
}
