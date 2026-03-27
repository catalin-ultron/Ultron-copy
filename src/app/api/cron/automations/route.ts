import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getServiceSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

function verifyCronSecret(req: NextRequest): boolean {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return true;
  return authHeader === `Bearer ${cronSecret}`;
}

/**
 * Cron job: runs every 5 minutes via Vercel Cron
 * Evaluates non-publish automation rules:
 * - engagement_threshold: checks if any post exceeded engagement thresholds
 * - schedule: runs rules on a cron schedule
 */
export async function GET(req: NextRequest) {
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getServiceSupabase();
  let triggered = 0;

  // 1. Evaluate engagement threshold rules
  const { data: engagementRules } = await supabase
    .from("automation_rules")
    .select("*")
    .eq("is_active", true)
    .eq("trigger_type", "engagement_threshold");

  if (engagementRules && engagementRules.length > 0) {
    for (const rule of engagementRules) {
      const config = rule.trigger_config || {};
      const metric = (config.metric as string) || "likes";
      const threshold = (config.threshold as number) || 100;

      // Find posts with analytics exceeding threshold
      // Only check posts from the last 7 days to avoid re-triggering old posts
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

      const { data: analytics } = await supabase
        .from("post_analytics")
        .select("post_id, platform, impressions, likes, comments, shares, clicks")
        .eq("user_id", rule.user_id)
        .gte("measured_at", sevenDaysAgo);

      if (!analytics) continue;

      // Group by post and sum the metric
      const postMetrics = new Map<string, number>();
      for (const a of analytics) {
        const val = (a as Record<string, unknown>)[metric] as number || 0;
        postMetrics.set(a.post_id, (postMetrics.get(a.post_id) || 0) + val);
      }

      // Check which posts exceed threshold
      const postEntries = Array.from(postMetrics.entries());
      for (const [postId, total] of postEntries) {
        if (total < threshold) continue;

        // Check if we already triggered for this post (stored in metadata)
        const { data: existingMeta } = await supabase
          .from("social_posts")
          .select("metadata")
          .eq("id", postId)
          .single();

        const metadata = (existingMeta?.metadata || {}) as Record<string, unknown>;
        const alreadyTriggered = ((metadata.automation_triggers || []) as string[]).includes(rule.id);
        if (alreadyTriggered) continue;

        // Get the post
        const { data: post } = await supabase
          .from("social_posts")
          .select("*")
          .eq("id", postId)
          .single();

        if (!post) continue;

        // Check platform overlap
        if (rule.platforms.length > 0) {
          const hasOverlap = rule.platforms.some((p: string) => post.platforms.includes(p));
          if (!hasOverlap) continue;
        }

        // Execute action
        await executeAction(supabase, rule, post);

        // Mark as triggered for this post
        const triggers = ((metadata.automation_triggers || []) as string[]);
        triggers.push(rule.id);
        await supabase
          .from("social_posts")
          .update({ metadata: { ...metadata, automation_triggers: triggers } })
          .eq("id", postId);

        // Update rule trigger count
        await supabase
          .from("automation_rules")
          .update({
            trigger_count: (rule.trigger_count || 0) + 1,
            last_triggered_at: new Date().toISOString(),
          })
          .eq("id", rule.id);

        triggered++;
      }
    }
  }

  // 2. Evaluate scheduled rules
  const { data: scheduledRules } = await supabase
    .from("automation_rules")
    .select("*")
    .eq("is_active", true)
    .eq("trigger_type", "schedule");

  if (scheduledRules && scheduledRules.length > 0) {
    for (const rule of scheduledRules) {
      const config = rule.trigger_config || {};
      const intervalMinutes = (config.interval_minutes as number) || 60;
      const lastTriggered = rule.last_triggered_at ? new Date(rule.last_triggered_at) : new Date(0);
      const minutesSinceLast = (Date.now() - lastTriggered.getTime()) / (1000 * 60);

      if (minutesSinceLast < intervalMinutes) continue;

      // Execute action with a synthetic "post" context
      await executeAction(supabase, rule, { user_id: rule.user_id, platforms: rule.platforms });

      await supabase
        .from("automation_rules")
        .update({
          trigger_count: (rule.trigger_count || 0) + 1,
          last_triggered_at: new Date().toISOString(),
        })
        .eq("id", rule.id);

      triggered++;
    }
  }

  return NextResponse.json({
    message: `Evaluated automation rules`,
    triggered,
  });
}

async function executeAction(
  supabase: ReturnType<typeof getServiceSupabase>,
  rule: Record<string, unknown>,
  post: Record<string, unknown>,
) {
  const actionType = rule.action_type as string;
  const actionConfig = (rule.action_config || {}) as Record<string, unknown>;

  switch (actionType) {
    case "repost": {
      const targetPlatform = actionConfig.target_platform as string;
      if (!targetPlatform || !post.plain_text) break;
      await supabase.from("social_posts").insert({
        user_id: post.user_id,
        plain_text: post.plain_text,
        platforms: [targetPlatform],
        status: "scheduled",
        scheduled_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        tags: (post.tags as string[]) || [],
        media_urls: (post.media_urls as string[]) || [],
        metadata: { source_rule_id: rule.id, source_post_id: post.id },
      });
      break;
    }

    case "notify": {
      console.log(`[Automation] Rule "${rule.name}" triggered for engagement threshold`);
      break;
    }

    case "webhook": {
      const webhookUrl = actionConfig.webhook_url as string;
      if (!webhookUrl) break;
      try {
        await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: "automation_triggered",
            rule_id: rule.id,
            rule_name: rule.name,
            post_id: post.id,
            triggered_at: new Date().toISOString(),
          }),
        });
      } catch {
        console.error(`[Automation] Webhook failed for rule "${rule.name}"`);
      }
      break;
    }

    case "create_post": {
      const template = (actionConfig.template as string) || "Auto-generated post";
      await supabase.from("social_posts").insert({
        user_id: post.user_id,
        plain_text: template,
        platforms: (rule.platforms as string[]) || [],
        status: "draft",
        tags: [],
        media_urls: [],
        metadata: { source_rule_id: rule.id },
      });
      break;
    }

    default:
      break;
  }
}
