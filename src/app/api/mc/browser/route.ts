import { createClient } from "@supabase/supabase-js";
import { createSession, closeSession } from "@/lib/browserbase";
import { corsHeaders } from "@/lib/mc-auth";
import { safeCompare } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120; // seconds — browser tasks can take time

const webhookSecret = process.env.WEBHOOK_SECRET!;
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// ---------------------------------------------------------------------------
// Allowed task types — keep the surface area small and auditable
// ---------------------------------------------------------------------------
const ALLOWED_TASKS = ["navigate", "scrape", "fill_form", "post_content"] as const;
type TaskType = (typeof ALLOWED_TASKS)[number];

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * POST /api/mc/browser
 *
 * Paid-plan only. Creates an isolated Browserbase session, executes a
 * browser task, returns structured results, and tears down the session.
 *
 * Body:
 *   workspace_code  — required
 *   task            — "navigate" | "scrape" | "fill_form" | "post_content"
 *   url             — target URL
 *   instructions    — what to do (selectors, form data, content)
 */
export async function POST(req: Request) {
  let sessionId: string | null = null;

  try {
    // ── Auth ────────────────────────────────────────────────────────────
    if (!safeCompare(req.headers.get("x-webhook-secret"), webhookSecret)) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401, headers: corsHeaders }
      );
    }

    const body = await req.json();
    const { workspace_code, task, url, instructions } = body as {
      workspace_code?: string;
      task?: string;
      url?: string;
      instructions?: Record<string, unknown>;
    };

    if (!workspace_code) {
      return Response.json(
        { error: "workspace_code is required" },
        { status: 400, headers: corsHeaders }
      );
    }
    if (!task || !ALLOWED_TASKS.includes(task as TaskType)) {
      return Response.json(
        { error: `task must be one of: ${ALLOWED_TASKS.join(", ")}` },
        { status: 400, headers: corsHeaders }
      );
    }
    if (!url) {
      return Response.json(
        { error: "url is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    // ── Plan gate ───────────────────────────────────────────────────────
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, serviceRoleKey);

    const { data: profiles, error: dbErr } = await supabase
      .from("profiles")
      .select("id, plan, credit_balance")
      .eq("workspace_code", workspace_code)
      .limit(1);

    const profile = profiles?.[0];
    if (dbErr || !profile) {
      return Response.json(
        { error: "Invalid workspace code" },
        { status: 401, headers: corsHeaders }
      );
    }

    const plan = (profile.plan as string) || "free";
    if (plan === "free") {
      return Response.json(
        {
          error: "Browser automation requires a paid plan. Upgrade at https://app.51ultron.com/dashboard/settings to unlock this capability.",
          code: "PLAN_UPGRADE_REQUIRED",
        },
        { status: 403, headers: corsHeaders }
      );
    }

    // ── Create Browserbase session ──────────────────────────────────────
    const session = await createSession(workspace_code);
    sessionId = session.id;
    console.log(`[browserbase] session created: ${sessionId} url: ${url} task: ${task} workspace: ${workspace_code}`);

    // ── Connect via CDP ─────────────────────────────────────────────────
    // webpackIgnore tells webpack to skip this import entirely — resolved
    // at Node.js runtime only. No webpack config needed, no impact on edge.
    const { chromium } = await import(/* webpackIgnore: true */ "playwright-core");
    const browser = await chromium.connectOverCDP(session.connectUrl);
    const context = browser.contexts()[0];
    const page = context.pages()[0] || (await context.newPage());

    let result: Record<string, unknown>;

    try {
      switch (task as TaskType) {
        case "navigate":
          result = await doNavigate(page, url);
          break;
        case "scrape":
          result = await doScrape(page, url, instructions);
          break;
        case "fill_form":
          result = await doFillForm(page, url, instructions);
          break;
        case "post_content":
          result = await doPostContent(page, url, instructions);
          break;
        default:
          result = { error: "Unknown task type" };
      }
    } finally {
      await page.close().catch(() => {});
      await browser.close().catch(() => {});
    }

    return Response.json(
      { ok: true, sessionId, task, url, result },
      { headers: corsHeaders }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[mc/browser] Error:", msg);
    return Response.json(
      { error: msg },
      { status: 500, headers: corsHeaders }
    );
  } finally {
    // Always release the session to stop billing
    if (sessionId) {
      await closeSession(sessionId).catch(() => {});
    }
  }
}

// ---------------------------------------------------------------------------
// Task implementations
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type BrowserPage = any;

/**
 * navigate — go to URL, return page title + text content
 */
async function doNavigate(
  page: BrowserPage,
  url: string
): Promise<Record<string, unknown>> {
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const title = await page.title();
  const text = await page.evaluate(() => {
    const el = document.body;
    return el ? el.innerText.slice(0, 10_000) : "";
  });

  return {
    title,
    statusCode: response?.status() ?? null,
    textContent: text,
    finalUrl: page.url(),
  };
}

/**
 * scrape — navigate to URL, extract data via CSS selectors
 *
 * instructions.selectors: Record<string, string>
 *   e.g. { "headline": "h1", "price": ".price-tag", "items": "ul.products li" }
 */
async function doScrape(
  page: BrowserPage,
  url: string,
  instructions?: Record<string, unknown>
): Promise<Record<string, unknown>> {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });

  const selectors = (instructions?.selectors || {}) as Record<string, string>;
  const extracted: Record<string, string | string[]> = {};

  for (const [key, selector] of Object.entries(selectors)) {
    const elements = await page.$$(selector);
    if (elements.length === 1) {
      extracted[key] = (await elements[0].textContent()) || "";
    } else {
      extracted[key] = await Promise.all(
        elements.map(async (el: BrowserPage) => (await el.textContent()) || "")
      );
    }
  }

  // Also return full page text as fallback
  const text = await page.evaluate(() => {
    const el = document.body;
    return el ? el.innerText.slice(0, 10_000) : "";
  });

  return {
    title: await page.title(),
    finalUrl: page.url(),
    extracted,
    textContent: text,
  };
}

/**
 * fill_form — navigate, fill input fields, submit
 *
 * instructions.fields: Array<{ selector: string, value: string }>
 * instructions.submitSelector: string (CSS selector for submit button)
 */
async function doFillForm(
  page: BrowserPage,
  url: string,
  instructions?: Record<string, unknown>
): Promise<Record<string, unknown>> {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });

  const fields = (instructions?.fields || []) as Array<{
    selector: string;
    value: string;
  }>;

  for (const { selector, value } of fields) {
    await page.fill(selector, value);
  }

  const submitSelector = instructions?.submitSelector as string | undefined;
  if (submitSelector) {
    await page.click(submitSelector);
    await page.waitForLoadState("domcontentloaded", { timeout: 15_000 }).catch(() => {});
  }

  return {
    title: await page.title(),
    finalUrl: page.url(),
    fieldsFilled: fields.length,
    submitted: !!submitSelector,
  };
}

/**
 * post_content — navigate, fill content fields, submit (for LinkedIn, etc.)
 *
 * instructions.steps: Array<{ action: "click" | "fill" | "wait", selector?: string, value?: string, ms?: number }>
 */
async function doPostContent(
  page: BrowserPage,
  url: string,
  instructions?: Record<string, unknown>
): Promise<Record<string, unknown>> {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });

  const steps = (instructions?.steps || []) as Array<{
    action: "click" | "fill" | "wait";
    selector?: string;
    value?: string;
    ms?: number;
  }>;

  const results: string[] = [];

  for (const step of steps) {
    switch (step.action) {
      case "click":
        if (step.selector) {
          await page.click(step.selector, { timeout: 10_000 });
          results.push(`clicked ${step.selector}`);
        }
        break;
      case "fill":
        if (step.selector && step.value) {
          await page.fill(step.selector, step.value);
          results.push(`filled ${step.selector}`);
        }
        break;
      case "wait":
        await page.waitForTimeout(Math.min(step.ms || 1000, 5000));
        results.push(`waited ${step.ms || 1000}ms`);
        break;
    }
  }

  return {
    title: await page.title(),
    finalUrl: page.url(),
    stepsCompleted: results.length,
    stepResults: results,
  };
}
