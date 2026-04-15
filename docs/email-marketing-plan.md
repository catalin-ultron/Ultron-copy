# Ultron Email Marketing Plan

This document is the operating map for every email Ultron sends. It covers the
first-week-after-signup onboarding sequence, the weekly digest, and the
long-term lifecycle emails (upgrade, milestone, winback, churn save).

All copy follows the brand voice rules:

- No quotation marks
- No em dashes
- Short, operator-focused language
- Every email drives to one clear conversion action

Sending stack:

- Provider: Brevo transactional API (`src/lib/email/provider.ts`)
- Templates: React Email components in `src/emails/`
- Registry: `src/emails/render.ts`
- Preview: `/preview/<slug>` in dev or with `?key=WEBHOOK_SECRET` in prod
- Test send: `POST /api/admin/email-test` (or GET with query params)
- Unsubscribe: `/api/email/unsubscribe/<token>` with HMAC token

## 1. First Week After Signup

Timezone: all times are local to the user (fall back to UTC if we do not have
the timezone yet).

| When             | Slug                 | Category      | Conversion goal                                 | Send rule                                         |
|------------------|----------------------|---------------|-------------------------------------------------|---------------------------------------------------|
| Immediately      | `welcome`            | transactional | Confirm signup, push to onboarding              | Trigger on auth signup webhook                    |
| +2h same day     | `onboarding-day-0`   | marketing     | Complete the 90 second brief                    | Skip if onboarding already marked complete        |
| Day 1 (9am)      | `onboarding-day-1`   | marketing     | Connect first integration (Gmail/Stripe/Cal)    | Skip if integrations_count > 0                    |
| Day 3 (10am)     | `onboarding-day-3`   | marketing     | Activate first workflow                         | Skip if at least 1 workflow is live               |
| Day 7 (8am)      | `onboarding-day-7`   | marketing     | Review + invite second workflow                 | Always send if still on trial or inside month 1   |
| Day 14 (9am)     | `onboarding-day-14`  | marketing     | Convert trial to paid                           | Skip if already upgraded; trigger upgrade flow    |

Subject lines (locked in the registry, repeated here for reviewability):

1. `welcome` — Welcome to Ultron
2. `onboarding-day-0` — Ninety seconds from real output
3. `onboarding-day-1` — Plug Ultron into your stack today
4. `onboarding-day-3` — Switch Ultron on
5. `onboarding-day-7` — Week one: here is the receipt
6. `onboarding-day-14` — Two weeks in. Time to decide.

### Activation signals we check before sending

- `onboarding_complete` (from `profiles`)
- `integrations_count` (Gmail, Stripe, Google Calendar, HubSpot, etc.)
- `workflows_active_count`
- `billing_plan` (skip the nudges that no longer apply)

Implementation note: a single cron job (`onboarding-drip`) runs every 15
minutes, queries users whose `signup_at` puts them in one of the above
windows, and checks the skip rules before dispatching through the admin
send endpoint.

## 2. Weekly Digest

- Slug: `weekly-digest`
- Day: Monday 8am user-local
- Scope: last 7 calendar days
- Pulls from: `mc_tasks`, `mc_action_logs`, `mc_revenue`, `scheduled_actions`

Contents:

- Tasks shipped
- Outreach sent
- Meetings booked
- Revenue closed
- Top win (selected by highest-impact row last week)
- Pending approvals (only the count, with a CTA to the approvals page)

Suppression: users can flip the digest from weekly to fortnightly or off from
their settings page. That toggle writes to `email_suppressions` with a custom
category `weekly-digest` (we can extend the CHECK constraint later, or treat
the category column as free-form if suppression variety grows).

## 3. Lifecycle + Revenue Emails

| Trigger                                      | Slug              | Conversion goal                              |
|----------------------------------------------|-------------------|----------------------------------------------|
| User hits plan limit                         | `upgrade-prompt`  | Upgrade tier instantly                       |
| First 10 closed deals / first $10k tracked   | `milestone`       | Celebrate + re-engage, push deeper adoption  |
| 14 days no meaningful activity               | `winback-14`      | Soft nudge back                              |
| 30 days inactive                             | `winback-30`      | Stronger nudge + social proof                |
| 60 days inactive (pre-archive)               | `winback-60`      | Last call, optional reactivation offer       |
| User cancels subscription                    | `churn-save`      | Pause / downgrade instead of cancel          |

### Definitions

- "Meaningful activity" = any of: chat message sent, workflow run, integration
  synced, approval actioned, deal moved.
- Plan limit hit = workflow paused due to quota exhaustion on outbound,
  content, tasks, or credits.
- Milestone triggers are opinionated. Keep the list short. Every milestone
  email must feel earned, not automated spam.

## 4. Transactional Fires (no drip, event-driven)

| Event                                          | Slug              | Destination         |
|------------------------------------------------|-------------------|---------------------|
| Signup                                         | `welcome`         | Signed-up user      |
| Agreement dispatched                           | `agreement-sent`  | Owner               |
| Agreement countersigned                        | `agreement-signed`| Owner               |
| Stripe invoice paid                            | `invoice-paid`    | Owner               |
| Shared link opened (if notify-on-view is on)   | `share-viewed`    | Link owner          |
| Gated share email verification                 | `share-otp`       | Recipient           |

These bypass all suppression checks. Receipts, agreements, and OTPs must reach
the recipient. Only hard bounces or explicit account closures suppress them.

## 5. Sending Guardrails

1. **Suppression check** — every marketing email must SELECT from
   `email_suppressions` before sending. Transactional skips this.
2. **Dedupe by idempotency_key** — same logic as the existing
   `email_sends.idempotency_key` column. Re-triggers inside 5 minutes are no-ops.
3. **Category tagging** — every insert to `email_sends` must set `category`
   (`transactional` | `marketing` | `test`).
4. **Per-category cadence cap** — no user should receive more than one
   marketing email per 24 hours. Enforce in the drip cron job.
5. **From addresses** —
   - Transactional: `noreply@51ultron.com` (fast, high-volume lane)
   - Marketing: `catalin@nexitynetwork.org` (high-reply lane, founder-voice)
6. **Reply-to** — always a real inbox. Founder-led emails build the brand.

## 6. Testing + Previewing

Local preview:

```
http://localhost:3000/preview/welcome
```

Production preview (gated):

```
https://app.51ultron.com/preview/welcome?key=<WEBHOOK_SECRET>
```

Test send (one-off, against real Brevo):

```
curl -X POST "https://app.51ultron.com/api/admin/email-test" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -H "content-type: application/json" \
  -d '{"template":"welcome","to":"catalin@nexitynetwork.org"}'
```

Or from a browser using GET (equivalent):

```
https://app.51ultron.com/api/admin/email-test?template=welcome&to=catalin@nexitynetwork.org&key=<WEBHOOK_SECRET>
```

Full test sweep (all 18 templates, sequentially):

```
for t in welcome agreement-sent agreement-signed invoice-paid share-viewed share-otp onboarding-day-0 onboarding-day-1 onboarding-day-3 onboarding-day-7 onboarding-day-14 weekly-digest upgrade-prompt milestone winback-14 winback-30 winback-60 churn-save; do
  curl -s -X POST "https://app.51ultron.com/api/admin/email-test" \
    -H "x-webhook-secret: $WEBHOOK_SECRET" \
    -H "content-type: application/json" \
    -d "{\"template\":\"$t\",\"to\":\"catalin@nexitynetwork.org\"}"
  echo
  sleep 3
done
```

## 7. Future Additions (not in this ship)

- Preference table (per-user, per-category toggles in the UI). Stub in
  `email_suppressions` handles the data model; UI to come.
- A/B subject line testing (store variant in `email_sends.event_data`).
- In-product banners mirroring upgrade-prompt and milestone events.
- Localised copy (English only for v1).
