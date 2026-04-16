/**
 * Winback 60 — final reactivation push. Offer or last call.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, P, Spacer } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface Winback60Props {
  firstName?: string;
  offerText?: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function Winback60({
  firstName = "there",
  offerText = "Come back this week and your next month is on us.",
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: Winback60Props) {
  return (
    <Layout
      preview="Last call. Ultron is about to archive your workspace."
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Last call, {firstName}.</H1>
      <P>
        Sixty days without activity means Ultron is about to archive your
        workspace. Your data is safe, but the live workflows will stop
        maintaining themselves.
      </P>
      <Callout
        title="One last shot"
        body={offerText}
        footer={
          <EmailButton href={`${appUrl}/dashboard/chat`}>
            Reactivate my account
          </EmailButton>
        }
      />
      <P>
        If the tool stopped fitting your business, say the word and we will
        close the account cleanly. No hard feelings. Every answer helps the
        product get sharper.
      </P>
      <Spacer />
      <P>Catalin</P>
    </Layout>
  );
}
