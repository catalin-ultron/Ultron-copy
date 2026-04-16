/**
 * Churn save — sent after cancel request.
 * Goal: offer an alternative (pause, downgrade) before the charge cancels.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, H2, P, Spacer } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface ChurnSaveProps {
  firstName?: string;
  cancelledPlan: string;
  accessUntil: string;
  pauseUrl: string;
  downgradeUrl: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function ChurnSave({
  firstName = "there",
  cancelledPlan,
  accessUntil,
  pauseUrl,
  downgradeUrl,
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: ChurnSaveProps) {
  return (
    <Layout
      preview="Before you go, two softer options that keep Ultron alive."
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Before you close the door, {firstName}.</H1>
      <P>
        Your {cancelledPlan} plan is scheduled to end on{" "}
        {new Date(accessUntil).toLocaleDateString()}. Ultron will stop
        operating on your workflows after that.
      </P>
      <H2>Two ways to keep the option open</H2>
      <P>
        Pause for 30 or 60 days instead of cancelling. Your workflows, data,
        and integrations stay exactly where they are. No billing. One click to
        resume when you come back.
      </P>
      <P>
        Or downgrade to the lightest paid tier. You keep the operator running
        on your highest value workflow and pay less than the cost of a team
        lunch.
      </P>
      <Callout
        title="Pause for 60 days. Pay nothing."
        body="Your workspace stays warm. You walk away with zero risk."
        footer={<EmailButton href={pauseUrl}>Pause my account</EmailButton>}
      />
      <P>
        Prefer to downgrade instead?{" "}
        <a href={downgradeUrl} style={{ color: "#0a0a0a" }}>
          Pick a lighter plan
        </a>
        .
      </P>
      <Spacer />
      <P>
        If Ultron truly is not the right fit, I want to hear why. Reply and
        tell me. I read every message.
      </P>
      <P>Catalin</P>
    </Layout>
  );
}
