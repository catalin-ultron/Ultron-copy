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

/**
 * POST /api/scheduled-tasks/execute
 *
 * Executes a scheduled task by calling the v2 chat route internally.
 * Can be called by the cron runner or by "Run now" from the UI.
 */
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { task_id, cron_secret } = body;

  if (!task_id) {
    return NextResponse.json({ error: "Missing task_id" }, { status: 400 });
  }

  // Auth: either cron secret or user session cookie
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  const isCron = !!(cron_secret && cronSecret && cron_secret === cronSecret);
  const isBearer = authHeader?.startsWith("Bearer ");

  console.log("[Task Execute] Auth check", {
    task_id: task_id?.slice(0, 8),
    hasCronSecretInBody: !!cron_secret,
    hasCronSecretEnv: !!cronSecret,
    cronSecretMatch: isCron,
    hasAuthHeader: !!authHeader,
    isBearer,
  });

  const admin = getAdmin();

  // Fetch the task
  const { data: task, error: taskErr } = await admin
    .from("scheduled_tasks")
    .select("*")
    .eq("id", task_id)
    .single();

  if (taskErr || !task) {
    console.error("[Task Execute] Task not found:", task_id?.slice(0, 8), taskErr?.message);
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  // If not cron, verify the request is from the task owner
  if (!isCron) {
    // Need to authenticate user from cookie
    const cookieHeader = req.headers.get("cookie");
    console.log("[Task Execute] Not cron — checking user auth", {
      hasCookie: !!cookieHeader,
      isBearer,
    });
    if (!cookieHeader && !isBearer) {
      console.error("[Task Execute] Unauthorized — no cookie and no bearer token");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: isBearer
            ? { Authorization: authHeader! }
            : { Cookie: cookieHeader! },
        },
      },
    );
    const { data: { user } } = await userClient.auth.getUser();
    if (!user || user.id !== task.user_id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  // Mark task as running
  await admin
    .from("scheduled_tasks")
    .update({ last_result: "running..." })
    .eq("id", task_id);

  try {
    // Get user's auth token for the v2 chat call
    // We use the service role to generate a session for the user
    const { data: userData } = await admin.auth.admin.getUserById(task.user_id);
    if (!userData?.user) {
      throw new Error("User not found");
    }

    // Create a new conversation for this task execution
    const { data: conv } = await admin
      .from("conversations")
      .insert({
        user_id: task.user_id,
        title: `[Scheduled] ${task.name}`,
        channel: "scheduled",
      })
      .select("id")
      .single();

    const conversationId = conv?.id;

    // Call the v2 chat route internally
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
    const chatBody = {
      message: task.prompt,
      department: task.department || "general",
      conversationId,
      enabledIntegrations: task.integrations || [],
    };

    // Generate a short-lived session token for this user
    // We pass the service key as a special auth mechanism
    const chatRes = await fetch(`${appUrl}/api/chat/v2`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Scheduled-Task": task_id,
        "X-Service-Key": process.env.SUPABASE_SERVICE_ROLE_KEY!,
        "Cookie": "", // No cookie needed for service auth
      },
      body: JSON.stringify(chatBody),
    });

    // Read the SSE stream to get the final response
    let fullResponse = "";
    if (chatRes.ok && chatRes.body) {
      const reader = chatRes.body.getReader();
      const decoder = new TextDecoder();
      let done = false;
      while (!done) {
        const { value, done: streamDone } = await reader.read();
        done = streamDone;
        if (value) {
          const chunk = decoder.decode(value);
          const lines = chunk.split("\n");
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const event = JSON.parse(line.slice(6));
                if (event.text) fullResponse += event.text;
              } catch { /* skip non-JSON lines */ }
            }
          }
        }
      }
    } else {
      const errorText = await chatRes.text().catch(() => "Unknown error");
      throw new Error(`Chat API returned ${chatRes.status}: ${errorText}`);
    }

    // Truncate result for storage
    const resultSummary = fullResponse.length > 2000
      ? fullResponse.slice(0, 2000) + "..."
      : fullResponse;

    // Compute next run
    const nextRun = computeNextRun(task.frequency, task.time, task.timezone, task.day_of_week);

    // Update task with results
    await admin
      .from("scheduled_tasks")
      .update({
        last_run_at: new Date().toISOString(),
        next_run_at: nextRun,
        last_result: resultSummary || "Completed successfully",
        run_count: (task.run_count || 0) + 1,
      })
      .eq("id", task_id);

    return NextResponse.json({
      success: true,
      result: resultSummary,
      conversation_id: conversationId,
    });
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Execution failed";
    console.error(`[ScheduledTask] ${task.name} failed:`, errorMsg);

    await admin
      .from("scheduled_tasks")
      .update({
        last_run_at: new Date().toISOString(),
        last_result: `Error: ${errorMsg}`,
        run_count: (task.run_count || 0) + 1,
      })
      .eq("id", task_id);

    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}

function computeNextRun(frequency: string, time: string, timezone: string, dayOfWeek?: number | null): string {
  const now = new Date();
  const [hours, minutes] = (time || "09:00").split(":").map(Number);
  const target = new Date(now);
  target.setUTCHours(hours, minutes, 0, 0);

  switch (frequency) {
    case "hourly":
      target.setUTCHours(now.getUTCHours() + 1, minutes, 0, 0);
      break;
    case "daily":
      if (target <= now) target.setUTCDate(target.getUTCDate() + 1);
      break;
    case "weekly":
      if (dayOfWeek != null) {
        const currentDay = target.getUTCDay();
        let daysAhead = dayOfWeek - currentDay;
        if (daysAhead < 0 || (daysAhead === 0 && target <= now)) daysAhead += 7;
        target.setUTCDate(target.getUTCDate() + daysAhead);
      } else {
        if (target <= now) target.setUTCDate(target.getUTCDate() + 7);
      }
      break;
    case "monthly":
      if (target <= now) target.setUTCMonth(target.getUTCMonth() + 1);
      break;
    default:
      if (target <= now) target.setUTCDate(target.getUTCDate() + 1);
  }

  return target.toISOString();
}
