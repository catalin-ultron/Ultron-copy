/**
 * Winback 14 — sent 14 days after last meaningful activity.
 * Goal: soft reactivation, reminder of value.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, P, Spacer } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface Winback14Props {
  firstName?: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function Winback14({
  firstName = "there",
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: Winback14Props) {
  return (
    <Layout
      preview="Your operator has been waiting. Two minutes to put it back to work."
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Ultron is ready when you are, {firstName}.</H1>
      <P>
        Fourteen days of quiet. No pressure. Life gets loud, and pipelines
        still need to run. Two minutes is all it takes to put your operator
        back on the field.
      </P>
      <Callout
        title="Pick up where you left off"
        body="Your workflows, integrations, and data are exactly where you left them. One click wakes it all up."
        footer={
          <EmailButton href={`${appUrl}/dashboard/chat`}>Resume Ultron</EmailButton>
        }
      />
      <Spacer />
      <P>
        Stuck on something? Reply and tell me what is blocking you. I read
        every response personally.
      </P>
      <P>Catalin</P>
    </Layout>
  );
}
