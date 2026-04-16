/**
 * Agreement sent — notifies the owner that their agreement went out.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { H1, InfoCard, P, StatRow, Spacer } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface AgreementSentProps {
  firstName?: string;
  agreementName: string;
  recipientEmail: string;
  sentAt?: string;
  viewUrl: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function AgreementSent({
  firstName = "there",
  agreementName,
  recipientEmail,
  sentAt = new Date().toISOString(),
  viewUrl,
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: AgreementSentProps) {
  return (
    <Layout
      preview={`Agreement sent to ${recipientEmail}`}
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Your agreement is out the door, {firstName}.</H1>
      <P>
        {agreementName} was sent to {recipientEmail}. Ultron will ping you the
        moment it is opened, viewed, or signed, so you can follow up at the
        exact right moment.
      </P>
      <InfoCard>
        <StatRow label="Agreement" value={agreementName} />
        <StatRow label="Sent to" value={recipientEmail} />
        <StatRow label="Sent at" value={new Date(sentAt).toLocaleString()} />
      </InfoCard>
      <EmailButton href={viewUrl}>Track agreement</EmailButton>
      <Spacer />
      <P>
        Signed agreements close faster when you nudge at the 48 hour mark.
        Ultron will remind you automatically if it goes quiet.
      </P>
    </Layout>
  );
}
