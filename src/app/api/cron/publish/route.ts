import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { publishToplatform } from "@/lib/social-publish";

// Use service role key for cron jobs (no user session)
function getServiceSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

// Verify cron secret to prevent unauthorized access
function verifyCronSecret(req: NextRequest): boolean {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return true; // No secret configured, allow (dev mode)
  return authHeader === `Bearer ${cronSecret}`;
}

/**
 * Cron job: runs every minute via Vercel Cron
 * 1. Finds posts where scheduled_at <= now AND status = 'scheduled'
 * 2. Marks them as 'publishing'
 * 3. Attempts to publish to each platform (stub for now)
 * 4. Marks as 'published' or 'failed'
 * 5. Evaluates automation rules triggered by publishing
 */
export async function GET(req: NextRequest) {
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getServiceSupabase();
  const now = new Date().toISOString();

  // 1. Find posts due for publishing
  const { data: duePosts, error: fetchError } = await supabase
    .from("social_posts")
    .select("*")
    .eq("status", "scheduled")
    .lte("scheduled_at", now)
    .order("scheduled_at", { ascending: true })
    .limit(20);

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message, published: 0 }, { status: 500 });
  }

  if (!duePosts || duePosts.length === 0) {
    return NextResponse.json({ message: "No posts due", published: 0 });
  }

  const results: { id: string; status: string; error?: string }[] = [];

  for (const post of duePosts) {
    // 2. Mark as publishing
    await supabase
      .from("social_posts")
      .update({ status: "publishing" })
      .eq("id", post.id);

    try {
      // 3. Publish to each platform
      const publishResults: Record<string, { success: boolean; post_id?: string; error?: string }> = {};

      for (const platform of post.platforms) {
        try {
          const result = await publishToplatform(
            supabase,
            post.user_id as string,
            platform as string,
            (post.plain_text as string) || "",
            (post.media_urls as string[]) || undefined
          );
          publishResults[platform] = {
            success: result.success,
            post_id: result.post_id,
            error: result.error,
          };
        } catch (platformError: unknown) {
          const errorMessage = platformError instanceof Error ? platformError.message : "Unknown error";
          publishResults[platform] = {
            success: false,
            error: errorMessage,
          };
        }
      }

      const allSucceeded = Object.values(publishResults).every((r) => r.success);
      const anySucceeded = Object.values(publishResults).some((r) => r.success);

      // 4. Update post status
      await supabase
        .from("social_posts")
        .update({
          status: allSucceeded ? "published" : anySucceeded ? "published" : "failed",
          published_at: anySucceeded ? now : null,
          publish_results: publishResults,
        })
        .eq("id", post.id);

      results.push({ id: post.id, status: allSucceeded ? "published" : "failed" });

      // 5. Evaluate automation rules for "post_published" trigger
      if (anySucceeded) {
        await evaluateAutomationRules(supabase, post, "post_published");
      }
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : "Unknown error";
      await supabase
        .from("social_posts")
        .update({ status: "failed", publish_results: { error: errorMessage } })
        .eq("id", post.id);

      results.push({ id: post.id, status: "failed", error: errorMessage });
    }
  }

  return NextResponse.json({
    message: `Processed ${results.length} post(s)`,
    published: results.filter((r) => r.status === "published").length,
    failed: results.filter((r) => r.status === "failed").length,
    results,
  });
}

/**
 * Evaluate automation rules triggered by an event
 */
async function evaluateAutomationRules(
  supabase: ReturnType<typeof getServiceSupabase>,
  post: Record<string, unknown>,
  triggerType: string,
) {
  // Fetch active rules matching this trigger type
  const { data: rules } = await supabase
    .from("automation_rules")
    .select("*")
    .eq("user_id", post.user_id)
    .eq("is_active", true)
    .eq("trigger_type", triggerType);

  if (!rules || rules.length === 0) return;

  for (const rule of rules) {
    // Check if rule applies to this post's platforms
    if (rule.platforms.length > 0) {
      const postPlatforms = (post.platforms as string[]) || [];
      const hasOverlap = rule.platforms.some((p: string) => postPlatforms.includes(p));
      if (!hasOverlap) continue;
    }

    // Execute the action
    await executeRuleAction(supabase, rule, post);

    // Update trigger count
    await supabase
      .from("automation_rules")
      .update({
        trigger_count: (rule.trigger_count || 0) + 1,
        last_triggered_at: new Date().toISOString(),
      })
      .eq("id", rule.id);
  }
}

/**
 * Execute a single automation rule action
 */
async function executeRuleAction(
  supabase: ReturnType<typeof getServiceSupabase>,
  rule: Record<string, unknown>,
  post: Record<string, unknown>,
) {
  const actionType = rule.action_type as string;
  const actionConfig = (rule.action_config || {}) as Record<string, unknown>;

  switch (actionType) {
    case "repost": {
      // Create a new post on the target platform
      const targetPlatform = actionConfig.target_platform as string;
      if (!targetPlatform) break;

      await supabase.from("social_posts").insert({
        user_id: post.user_id,
        plain_text: post.plain_text,
        platforms: [targetPlatform],
        status: "scheduled",
        scheduled_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(), // 5 min from now
        tags: (post.tags as string[]) || [],
        media_urls: (post.media_urls as string[]) || [],
        metadata: { source_rule_id: rule.id, source_post_id: post.id },
      });
      break;
    }

    case "notify": {
      // TODO: Send notification via email/Slack/webhook
      // For now, log to console
      console.log(`[Automation] Rule "${rule.name}" triggered: Notify for post ${post.id}`);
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
            post_text: post.plain_text,
            platforms: post.platforms,
            triggered_at: new Date().toISOString(),
          }),
        });
      } catch {
        console.error(`[Automation] Webhook failed for rule "${rule.name}"`);
      }
      break;
    }

    case "create_post": {
      // Create a new follow-up post
      const template = (actionConfig.template as string) || `Follow-up: ${post.plain_text}`;
      await supabase.from("social_posts").insert({
        user_id: post.user_id,
        plain_text: template,
        platforms: (rule.platforms as string[]) || (post.platforms as string[]) || [],
        status: "draft",
        tags: (post.tags as string[]) || [],
        media_urls: [],
        metadata: { source_rule_id: rule.id, source_post_id: post.id },
      });
      break;
    }

    case "auto_reply": {
      // TODO: Implement via platform APIs
      console.log(`[Automation] Rule "${rule.name}": Auto-reply action (not yet wired to platform APIs)`);
      break;
    }

    default:
      console.log(`[Automation] Unknown action type: ${actionType}`);
  }
}
