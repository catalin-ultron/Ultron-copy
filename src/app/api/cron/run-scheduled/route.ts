import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 300;

function getAdmin() {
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
 * Cron job: runs every 15 minutes via Vercel Cron
 * Finds all enabled scheduled_tasks where next_run_at <= now
 * and executes them by calling /api/scheduled-tasks/execute
 */
export async function GET(req: NextRequest) {
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = getAdmin();
  const now = new Date().toISOString();

  // Find all due tasks
  const { data: dueTasks, error } = await admin
    .from("scheduled_tasks")
    .select("id, name, user_id")
    .eq("enabled", true)
    .lte("next_run_at", now)
    .order("next_run_at", { ascending: true })
    .limit(20);

  if (error) {
    console.error("[Cron] Failed to fetch scheduled tasks:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!dueTasks || dueTasks.length === 0) {
    return NextResponse.json({ message: "No tasks due", count: 0 });
  }

  console.log(`[Cron] Found ${dueTasks.length} due scheduled tasks`);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
  const cronSecret = process.env.CRON_SECRET;
  const results: Array<{ id: string; name: string; status: string }> = [];

  // Execute tasks sequentially to avoid overwhelming the chat API
  for (const task of dueTasks) {
    try {
      const res = await fetch(`${appUrl}/api/scheduled-tasks/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task_id: task.id,
          cron_secret: cronSecret,
        }),
      });

      if (res.ok) {
        results.push({ id: task.id, name: task.name, status: "success" });
        console.log(`[Cron] ✓ ${task.name}`);
      } else {
        const err = await res.text().catch(() => "Unknown error");
        results.push({ id: task.id, name: task.name, status: `failed: ${err}` });
        console.error(`[Cron] ✗ ${task.name}: ${err}`);
      }
    } catch (err) {
      results.push({ id: task.id, name: task.name, status: `error: ${err instanceof Error ? err.message : "unknown"}` });
      console.error(`[Cron] ✗ ${task.name}:`, err);
    }
  }

  return NextResponse.json({
    message: `Processed ${results.length} tasks`,
    count: results.length,
    results,
  });
}
