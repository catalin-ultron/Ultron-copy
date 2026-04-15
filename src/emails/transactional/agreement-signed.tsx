/**
 * Agreement signed — celebratory transactional email.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, InfoCard, P, StatRow } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface AgreementSignedProps {
  firstName?: string;
  agreementName: string;
  signerName: string;
  signerEmail: string;
  amount?: string;
  signedAt?: string;
  viewUrl: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function AgreementSigned({
  firstName = "there",
  agreementName,
  signerName,
  signerEmail,
  amount,
  signedAt = new Date().toISOString(),
  viewUrl,
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: AgreementSignedProps) {
  return (
    <Layout
      preview={`${signerName} signed ${agreementName}`}
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Signed and sealed, {firstName}.</H1>
      <Callout
        title={`${signerName} signed ${agreementName}.`}
        body="Your next move is kickoff. Send the welcome sequence, trigger the onboarding, or let Ultron do it for you."
        footer={<EmailButton href={viewUrl}>Open the deal</EmailButton>}
      />
      <InfoCard>
        <StatRow label="Signer" value={signerName} />
        <StatRow label="Email" value={signerEmail} />
        {amount ? <StatRow label="Deal value" value={amount} /> : null}
        <StatRow label="Signed at" value={new Date(signedAt).toLocaleString()} />
      </InfoCard>
      <P>
        Fast onboarding wins. Companies that ship a kickoff email within the
        first hour of signing retain 22 percent better at day 30. Ultron can
        fire that email for you right now.
      </P>
    </Layout>
  );
}
