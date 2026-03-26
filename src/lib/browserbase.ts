import Browserbase from "@browserbasehq/sdk";
import type { SessionCreateResponse } from "@browserbasehq/sdk/resources/sessions/sessions";

// ---------------------------------------------------------------------------
// Browserbase session management — full browser automation layer.
//
// Env vars:
//   BROWSERBASE_API_KEY     — API key (bb_live_…)
//   BROWSERBASE_PROJECT_ID  — project to create sessions under
// ---------------------------------------------------------------------------

let _client: Browserbase | null = null;

function getClient(): Browserbase {
  if (_client) return _client;

  const apiKey = process.env.BROWSERBASE_API_KEY;
  if (!apiKey) throw new Error("BROWSERBASE_API_KEY is not set");

  _client = new Browserbase({ apiKey });
  return _client;
}

function getProjectId(): string {
  const id = process.env.BROWSERBASE_PROJECT_ID;
  if (!id) throw new Error("BROWSERBASE_PROJECT_ID is not set");
  return id;
}

/**
 * Create an isolated Browserbase browser session.
 * Returns the full session response including `connectUrl` (CDP WebSocket).
 */
export async function createSession(
  workspaceCode: string,
  opts?: { contextId?: string; timeout?: number }
): Promise<SessionCreateResponse> {
  const bb = getClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const params: any = {
    projectId: getProjectId(),
    timeout: opts?.timeout || 120,
    browserSettings: {
      blockAds: true,
      solveCaptchas: true,
    },
    userMetadata: {
      workspaceCode,
      source: "ultron-mc",
    },
  };
  if (opts?.contextId) {
    params.browserContext = { id: opts.contextId, persist: true };
  }
  const session = await bb.sessions.create(params);

  console.log(
    `[browserbase] Created session ${session.id} for workspace ${workspaceCode}${opts?.contextId ? ` (context: ${opts.contextId})` : ""}`
  );
  return session;
}

/**
 * Release a Browserbase session so it stops incurring charges.
 */
export async function closeSession(sessionId: string): Promise<void> {
  const bb = getClient();

  try {
    await bb.sessions.update(sessionId, {
      projectId: getProjectId(),
      status: "REQUEST_RELEASE",
    });
    console.log(`[browserbase] Released session ${sessionId}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[browserbase] Release session ${sessionId} warning: ${msg}`);
  }
}

/**
 * Create a persistent browser context — preserves cookies, auth, localStorage across sessions.
 */
export async function createContext(name: string): Promise<string> {
  const bb = getClient();
  const ctx = await (bb as unknown as { contexts: { create: (opts: Record<string, unknown>) => Promise<{ id: string }> } }).contexts.create({
    projectId: getProjectId(),
    name,
  });
  console.log(`[browserbase] Created context ${ctx.id} (${name})`);
  return ctx.id;
}

/**
 * Get session recording/debug URL for a completed session.
 */
export function getSessionDebugUrl(sessionId: string): string {
  return `https://www.browserbase.com/sessions/${sessionId}`;
}

/**
 * Get session logs (network requests, console logs).
 */
export async function getSessionLogs(sessionId: string): Promise<unknown[]> {
  const bb = getClient();
  try {
    const logs = await (bb as unknown as { sessions: { logs: { list: (id: string) => Promise<unknown[]> } } }).sessions.logs.list(sessionId);
    return Array.isArray(logs) ? logs : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// High-level Playwright helpers — used by scrape_website and browser_action
// ---------------------------------------------------------------------------

export interface BrowserResult {
  sessionId: string;
  title: string;
  url: string;
  content: string;
  screenshot?: string; // base64 PNG
  debugUrl: string;
}

/**
 * Open a URL in a Browserbase session, wait for it to load, extract content.
 * Full JS rendering — handles SPAs, dynamic content, etc.
 */
export async function browseUrl(
  url: string,
  opts?: { screenshot?: boolean; waitFor?: string; contextId?: string; timeout?: number }
): Promise<BrowserResult> {
  const { chromium } = await import(/* webpackIgnore: true */ "playwright-core");

  const session = await createSession("ultron-browse", {
    contextId: opts?.contextId,
    timeout: opts?.timeout || 60,
  });
  const connectUrl = (session as unknown as { connectUrl: string }).connectUrl;
  if (!connectUrl) throw new Error("No connectUrl from Browserbase session");

  const browser = await chromium.connectOverCDP(connectUrl);

  try {
    const page = browser.contexts()[0]?.pages()[0] || await browser.contexts()[0]?.newPage();
    if (!page) throw new Error("No page available");

    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });

    // Wait for optional selector
    if (opts?.waitFor) {
      await page.waitForSelector(opts.waitFor, { timeout: 10000 }).catch(() => {});
    }

    // Wait for network to settle
    await page.waitForLoadState("networkidle").catch(() => {});

    const title = await page.title();
    const currentUrl = page.url();

    // Extract main content — strip nav, footer, ads
    const content = await page.evaluate(() => {
      // Remove noise elements
      const remove = ["nav", "footer", "header", "aside", "[role=banner]", "[role=navigation]", ".cookie-banner", "#cookie-consent", ".ad", ".ads", "[class*=advertisement]"];
      remove.forEach(sel => document.querySelectorAll(sel).forEach(el => el.remove()));

      // Get main content or body
      const main = document.querySelector("main, article, [role=main], .content, #content");
      const target = main || document.body;

      // Extract structured text
      const text = (target as HTMLElement).innerText || target.textContent || "";
      return text.replace(/\n{3,}/g, "\n\n").trim();
    });

    // Optional screenshot
    let screenshot: string | undefined;
    if (opts?.screenshot) {
      const buf = await page.screenshot({ type: "png", fullPage: false });
      screenshot = `data:image/png;base64,${buf.toString("base64")}`;
    }

    return {
      sessionId: session.id,
      title,
      url: currentUrl,
      content: content.slice(0, 8000),
      screenshot,
      debugUrl: getSessionDebugUrl(session.id),
    };
  } finally {
    await browser.close().catch(() => {});
    await closeSession(session.id);
  }
}

/**
 * Execute a sequence of browser actions in a single session.
 * Returns step-by-step results for granular status reporting.
 */
export interface BrowserAction {
  action: "navigate" | "click" | "type" | "screenshot" | "extract" | "wait" | "scroll" | "select";
  url?: string;       // for navigate
  selector?: string;  // CSS selector or text content
  text?: string;      // for type action
  value?: string;     // for select action
  timeout?: number;   // ms
}

export interface ActionResult {
  action: string;
  success: boolean;
  detail: string;
  screenshot?: string;
  content?: string;
}

export async function executeBrowserActions(
  actions: BrowserAction[],
  opts?: { startUrl?: string; contextId?: string }
): Promise<{ sessionId: string; debugUrl: string; results: ActionResult[] }> {
  const { chromium } = await import(/* webpackIgnore: true */ "playwright-core");

  const session = await createSession("ultron-action", {
    contextId: opts?.contextId,
    timeout: 180, // 3min for multi-step flows
  });
  const connectUrl = (session as unknown as { connectUrl: string }).connectUrl;
  if (!connectUrl) throw new Error("No connectUrl from Browserbase session");

  const browser = await chromium.connectOverCDP(connectUrl);
  const results: ActionResult[] = [];

  try {
    const page = browser.contexts()[0]?.pages()[0] || await browser.contexts()[0]?.newPage();
    if (!page) throw new Error("No page available");

    if (opts?.startUrl) {
      await page.goto(opts.startUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    }

    for (const act of actions) {
      try {
        switch (act.action) {
          case "navigate": {
            if (!act.url) throw new Error("navigate requires url");
            await page.goto(act.url, { waitUntil: "domcontentloaded", timeout: act.timeout || 30000 });
            results.push({ action: "navigate", success: true, detail: `Navigated to ${page.url()}` });
            break;
          }
          case "click": {
            if (!act.selector) throw new Error("click requires selector");
            // Try CSS selector first, fall back to text content
            try {
              await page.click(act.selector, { timeout: act.timeout || 10000 });
            } catch {
              await page.getByText(act.selector, { exact: false }).first().click({ timeout: act.timeout || 10000 });
            }
            await page.waitForLoadState("domcontentloaded").catch(() => {});
            results.push({ action: "click", success: true, detail: `Clicked: ${act.selector}` });
            break;
          }
          case "type": {
            if (!act.selector || !act.text) throw new Error("type requires selector and text");
            try {
              await page.fill(act.selector, act.text, { timeout: act.timeout || 10000 });
            } catch {
              const el = page.getByPlaceholder(act.selector).or(page.getByLabel(act.selector)).first();
              await el.fill(act.text, { timeout: act.timeout || 10000 });
            }
            results.push({ action: "type", success: true, detail: `Typed "${act.text.slice(0, 30)}${act.text.length > 30 ? "..." : ""}" into ${act.selector}` });
            break;
          }
          case "select": {
            if (!act.selector || !act.value) throw new Error("select requires selector and value");
            await page.selectOption(act.selector, act.value, { timeout: act.timeout || 10000 });
            results.push({ action: "select", success: true, detail: `Selected "${act.value}" in ${act.selector}` });
            break;
          }
          case "screenshot": {
            const buf = await page.screenshot({ type: "png", fullPage: false });
            const b64 = `data:image/png;base64,${buf.toString("base64")}`;
            results.push({ action: "screenshot", success: true, detail: `Screenshot of ${page.url()}`, screenshot: b64 });
            break;
          }
          case "extract": {
            const selector = act.selector || "body";
            const text = await page.evaluate((sel: string) => {
              const el = document.querySelector(sel);
              return el ? (el as HTMLElement).innerText || el.textContent || "" : "";
            }, selector);
            results.push({
              action: "extract",
              success: true,
              detail: `Extracted ${text.length} chars from ${selector}`,
              content: text.slice(0, 6000),
            });
            break;
          }
          case "wait": {
            if (act.selector) {
              await page.waitForSelector(act.selector, { timeout: act.timeout || 15000 });
              results.push({ action: "wait", success: true, detail: `Element appeared: ${act.selector}` });
            } else {
              await page.waitForTimeout(act.timeout || 2000);
              results.push({ action: "wait", success: true, detail: `Waited ${act.timeout || 2000}ms` });
            }
            break;
          }
          case "scroll": {
            await page.evaluate(() => window.scrollBy(0, window.innerHeight));
            results.push({ action: "scroll", success: true, detail: "Scrolled down one viewport" });
            break;
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        results.push({ action: act.action, success: false, detail: `Failed: ${msg.slice(0, 200)}` });
      }
    }

    return {
      sessionId: session.id,
      debugUrl: getSessionDebugUrl(session.id),
      results,
    };
  } finally {
    await browser.close().catch(() => {});
    await closeSession(session.id);
  }
}
