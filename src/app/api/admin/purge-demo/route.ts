export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";

const DEMO_TASK_TITLES = [
  "Build landing page v2",
  "Research competitor pricing",
  "Draft outreach emails batch 3",
  "Update social media calendar",
  "Close deal with Acme Corp",
  "Optimize API response times",
];

const DEMO_ACTION_DESCRIPTIONS = [
  "Sent 15 personalized outreach emails",
  "Deployed PR #42 — landing page hero section",
  "Researched 5 competitor pricing models",
  "Published 3 tweets about product launch",
  "Scheduled demo with Acme Corp CTO",
];

const DEMO_BQ_SOURCE_IDS = ["bq-1", "bq-2", "bq-3", "bq-4"];

const DEMO_METRIC_KEYS = [
  "emails_sent",
  "tweets_posted",
  "products_shipped",
  "revenue",
  "active_tasks",
];

const DEMO_ACTIVITY_DESCRIPTIONS = [
  "Sentinel deployed PR #42 to production",
  "Specter sent outreach batch to 15 leads",
  "Cortex completed competitor analysis report",
  "Pulse scheduled 5 tweets for next week",
  "Striker booked demo with Acme Corp",
];

const DEMO_MEMORY_PREFIXES = [
  "Competitor Acme Corp just launched a freemium tier",
  "Best performing cold email subject line this week",
  "Acme Corp CTO (Sarah Chen) prefers async demos",
  "LinkedIn posts with short-form video",
  "API response times degraded to 450ms",
  "Market research: 73% of SMB founders",
];

export async function POST(req: Request) {
  // Auth gate — require webhook secret
  const webhookSecret = process.env.WEBHOOK_SECRET;
  const reqSecret = req.headers.get("x-webhook-secret");
  if (!webhookSecret || !safeCompare(reqSecret, webhookSecret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!url || !key) {
    return Response.json({ error: "Missing env" }, { status: 500 });
  }

  const db = createClient(url, key);
  const log: string[] = [];
  let total = 0;

  // 1. mc_tasks
  for (const title of DEMO_TASK_TITLES) {
    const { data } = await db.from("mc_tasks").delete().eq("title", title).select("id");
    if (data?.length) { total += data.length; log.push(`Deleted ${data.length} mc_tasks: "${title}"`); }
  }

  // 2. mc_action_logs
  for (const action of DEMO_ACTION_DESCRIPTIONS) {
    const { data } = await db.from("mc_action_logs").delete().eq("action", action).select("id");
    if (data?.length) { total += data.length; log.push(`Deleted ${data.length} mc_action_logs: "${action}"`); }
  }

  // 3. mc_build_queue
  for (const sid of DEMO_BQ_SOURCE_IDS) {
    const { data } = await db.from("mc_build_queue").delete().eq("source_id", sid).select("id");
    if (data?.length) { total += data.length; log.push(`Deleted ${data.length} mc_build_queue: "${sid}"`); }
  }

  // 4. mc_metrics — reset to 0
  for (const key2 of DEMO_METRIC_KEYS) {
    const { data } = await db.from("mc_metrics").delete().eq("key", key2).select("id");
    if (data?.length) { total += data.length; log.push(`Deleted mc_metrics: "${key2}"`); }
  }

  // 5. activity_feed
  for (const desc of DEMO_ACTIVITY_DESCRIPTIONS) {
    const { data } = await db.from("activity_feed").delete().eq("description", desc).select("id");
    if (data?.length) { total += data.length; log.push(`Deleted ${data.length} activity_feed: "${desc}"`); }
  }

  // 6. agent_memories
  for (const prefix of DEMO_MEMORY_PREFIXES) {
    const { data } = await db.from("agent_memories").delete().like("text", `${prefix}%`).select("id");
    if (data?.length) { total += data.length; log.push(`Deleted ${data.length} agent_memories`); }
  }

  // 7. mc_revenue (demo entries)
  const { data: revData } = await db.from("mc_revenue").delete().like("stripe_payment_id", "demo_ch_%").select("id");
  if (revData?.length) { total += revData.length; log.push(`Deleted ${revData.length} mc_revenue demo entries`); }

  return Response.json({ ok: true, total_deleted: total, log });
}
