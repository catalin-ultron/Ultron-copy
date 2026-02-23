import Browserbase from "@browserbasehq/sdk";
import type { SessionCreateResponse } from "@browserbasehq/sdk/resources/sessions/sessions";

// ---------------------------------------------------------------------------
// Browserbase session management for paid-plan browser automation.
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
 *
 * Returns the full session response including `connectUrl` (CDP WebSocket)
 * so the caller can connect with Playwright/Puppeteer.
 */
export async function createSession(
  workspaceCode: string
): Promise<SessionCreateResponse> {
  const bb = getClient();

  const session = await bb.sessions.create({
    projectId: getProjectId(),
    timeout: 120,
    browserSettings: {
      blockAds: true,
      solveCaptchas: true,
    },
    userMetadata: {
      workspaceCode,
      source: "ultron-mc",
    },
  });

  console.log(
    `[browserbase] Created session ${session.id} for workspace ${workspaceCode}`
  );
  return session;
}

/**
 * Release a Browserbase session so it stops incurring charges.
 * Safe to call even if the session has already completed.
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
    // Session may have already completed or timed out — not fatal
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[browserbase] Release session ${sessionId} warning: ${msg}`);
  }
}
