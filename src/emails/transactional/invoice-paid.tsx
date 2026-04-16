/**
 * Invoice paid — Stripe webhook trigger.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, InfoCard, P, StatRow } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface InvoicePaidProps {
  firstName?: string;
  customerName: string;
  amount: string;
  invoiceNumber: string;
  paidAt?: string;
  receiptUrl?: string;
  dashboardUrl: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function InvoicePaid({
  firstName = "there",
  customerName,
  amount,
  invoiceNumber,
  paidAt = new Date().toISOString(),
  receiptUrl,
  dashboardUrl,
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: InvoicePaidProps) {
  return (
    <Layout
      preview={`${amount} in from ${customerName}`}
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Cash landed, {firstName}.</H1>
      <Callout
        title={`${customerName} paid ${amount}.`}
        body="Ultron logged the revenue, updated the deal, and queued a thank-you message. All you have to do is keep building."
        footer={
          <EmailButton href={dashboardUrl}>Open revenue dashboard</EmailButton>
        }
      />
      <InfoCard>
        <StatRow label="Customer" value={customerName} />
        <StatRow label="Amount" value={amount} />
        <StatRow label="Invoice" value={invoiceNumber} />
        <StatRow label="Paid at" value={new Date(paidAt).toLocaleString()} />
      </InfoCard>
      {receiptUrl ? (
        <P>
          Need the receipt? Grab it here:{" "}
          <a href={receiptUrl} style={{ color: "#0a0a0a" }}>
            View receipt
          </a>
        </P>
      ) : null}
    </Layout>
  );
}
