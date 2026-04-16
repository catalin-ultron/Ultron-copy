/**
 * Weekly digest — Monday 8am local time.
 * Shows what Ultron shipped last week + flags what needs the founder.
 */
import * as React from "react";
import { Layout } from "../components/Layout";
import { Callout, H1, H2, InfoCard, P, StatRow } from "../components/Blocks";
import { EmailButton } from "../components/Button";

export interface WeeklyDigestProps {
  firstName?: string;
  tasksCompleted: number;
  emailsSent: number;
  meetingsBooked: number;
  revenueClosed: string;
  pendingApprovals: number;
  topWin?: string;
  appUrl?: string;
  unsubscribeToken?: string;
}

export default function WeeklyDigest({
  firstName = "there",
  tasksCompleted,
  emailsSent,
  meetingsBooked,
  revenueClosed,
  pendingApprovals,
  topWin,
  appUrl = "https://app.51ultron.com",
  unsubscribeToken,
}: WeeklyDigestProps) {
  return (
    <Layout
      preview={`Last week: ${tasksCompleted} tasks shipped, ${revenueClosed} closed`}
      appUrl={appUrl}
      unsubscribeToken={unsubscribeToken}
    >
      <H1>Monday briefing, {firstName}.</H1>
      <P>Here is what Ultron shipped for your business last week.</P>
      <InfoCard>
        <StatRow label="Tasks shipped" value={tasksCompleted} />
        <StatRow label="Outreach sent" value={emailsSent} />
        <StatRow label="Meetings booked" value={meetingsBooked} />
        <StatRow label="Revenue closed" value={revenueClosed} />
      </InfoCard>
      {topWin ? (
        <>
          <H2>Top win</H2>
          <P>{topWin}</P>
        </>
      ) : null}
      {pendingApprovals > 0 ? (
        <Callout
          title={`${pendingApprovals} action${pendingApprovals === 1 ? "" : "s"} need your call`}
          body="Ultron queued the work but wants your sign off before it ships. Approve in one click."
          footer={
            <EmailButton href={`${appUrl}/dashboard/chat`}>
              Review approvals
            </EmailButton>
          }
        />
      ) : (
        <Callout
          title="Inbox zero on approvals"
          body="Ultron cleared everything it could handle autonomously. Your move this week is strategy."
          footer={
            <EmailButton href={`${appUrl}/dashboard/chat`}>
              Open dashboard
            </EmailButton>
          }
        />
      )}
      <P>
        Want a quieter inbox? Turn the digest to fortnightly from your settings.
      </P>
    </Layout>
  );
}
