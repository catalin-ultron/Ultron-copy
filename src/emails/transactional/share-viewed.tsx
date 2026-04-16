/**
 * Shared link viewed — notifies owner when a recipient opens their share.
 * Branded replacement for the inline HTML in src/lib/email/share-notifications.ts.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, InfoCard, P, StatRow } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface ShareViewedProps {
  firstName?: string;
  linkName: string;
  resourceType: string;
  viewer: string;
  viewedAt?: string;
  dashboardUrl: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function ShareViewed({
  firstName = "there",
  linkName,
  resourceType,
  viewer,
  viewedAt = new Date().toISOString(),
  dashboardUrl,
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: ShareViewedProps) {
  return (
    <Layout
      preview={`${viewer} opened ${linkName}`}
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Someone is reading your work, {firstName}.</H1>
      <Callout
        title={`${viewer} opened ${linkName}.`}
        body="Hot signals die fast. Follow up in the next hour while you are still top of mind."
        footer={
          <EmailButton href={dashboardUrl}>See full analytics</EmailButton>
        }
      />
      <InfoCard>
        <StatRow label="Link" value={linkName} />
        <StatRow label="Resource" value={resourceType} />
        <StatRow label="Viewer" value={viewer} />
        <StatRow label="Opened at" value={new Date(viewedAt).toLocaleString()} />
      </InfoCard>
      <P>
        Prospects who open a share twice inside 24 hours close at 4x the rate.
        Ultron tracks every second look and alerts you the moment it happens.
      </P>
    </Layout>
  );
}
