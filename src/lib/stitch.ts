/**
 * Google Stitch MCP client — calls the Stitch API via its MCP HTTP transport.
 *
 * Stitch generates high-fidelity UI screens from text prompts. We repurpose
 * this to create presentation slides, carousels, and visual decks by prompting
 * each "screen" as a slide with specific content.
 *
 * MCP HTTP transport = JSON-RPC 2.0 over HTTPS POST.
 */

const STITCH_MCP_URL = "https://stitch.googleapis.com/mcp";

interface StitchConfig {
  apiKey: string;
  projectId?: string;
}

interface McpRequest {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params: Record<string, unknown>;
}

interface McpResponse {
  jsonrpc: "2.0";
  id: number;
  result?: {
    content?: Array<{ type: string; text?: string; data?: string; mimeType?: string }>;
    [key: string]: unknown;
  };
  error?: { code: number; message: string };
}

let requestId = 0;

async function callStitchMcp(
  config: StitchConfig,
  method: string,
  params: Record<string, unknown>
): Promise<McpResponse> {
  const id = ++requestId;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
  };

  // Support both API key and Bearer token auth
  if (config.apiKey.startsWith("ya29.") || config.apiKey.length > 100) {
    // Looks like an OAuth token
    headers["Authorization"] = `Bearer ${config.apiKey}`;
    if (config.projectId) {
      headers["X-Goog-User-Project"] = config.projectId;
    }
  } else {
    // API key
    headers["X-Goog-Api-Key"] = config.apiKey;
  }

  const body: McpRequest = {
    jsonrpc: "2.0",
    id,
    method,
    params,
  };

  const res = await fetch(STITCH_MCP_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    throw new Error(`Stitch MCP error ${res.status}: ${errorText.slice(0, 200)}`);
  }

  // Handle SSE responses (Stitch may stream via text/event-stream)
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream")) {
    const text = await res.text();
    // Parse last JSON-RPC result from SSE stream
    const lines = text.split("\n");
    let lastData = "";
    for (const line of lines) {
      if (line.startsWith("data: ")) {
        lastData = line.slice(6);
      }
    }
    if (lastData) {
      return JSON.parse(lastData);
    }
    throw new Error("Empty SSE response from Stitch");
  }

  return res.json();
}

// ── Tool wrappers ──────────────────────────────────────────────────────────

/**
 * Create a project to group slides together
 */
export async function createProject(
  config: StitchConfig,
  name: string
): Promise<string> {
  const res = await callStitchMcp(config, "tools/call", {
    name: "create_project",
    arguments: { name },
  });

  if (res.error) throw new Error(res.error.message);

  // Extract project ID from response
  const textContent = res.result?.content?.find(c => c.type === "text");
  if (textContent?.text) {
    const match = textContent.text.match(/project[_\s]?id["\s:]*["']?([a-zA-Z0-9_-]+)/i);
    if (match) return match[1];
    // Try to parse as JSON
    try {
      const parsed = JSON.parse(textContent.text);
      return parsed.projectId || parsed.project_id || parsed.id || textContent.text;
    } catch {
      return textContent.text;
    }
  }
  throw new Error("Could not extract project ID from Stitch response");
}

/**
 * Generate a single screen/slide from a text prompt
 */
export async function generateScreen(
  config: StitchConfig,
  prompt: string,
  projectId?: string
): Promise<{ screenId: string; rawResponse: string }> {
  const args: Record<string, unknown> = { prompt };
  if (projectId) args.project_id = projectId;

  const res = await callStitchMcp(config, "tools/call", {
    name: "generate_screen",
    arguments: args,
  });

  if (res.error) throw new Error(res.error.message);

  const textContent = res.result?.content?.find(c => c.type === "text");
  const raw = textContent?.text || JSON.stringify(res.result);

  // Extract screen ID
  let screenId = "";
  if (textContent?.text) {
    const match = textContent.text.match(/screen[_\s]?id["\s:]*["']?([a-zA-Z0-9_-]+)/i);
    if (match) screenId = match[1];
    else {
      try {
        const parsed = JSON.parse(textContent.text);
        screenId = parsed.screenId || parsed.screen_id || parsed.id || "";
      } catch { /* use raw */ }
    }
  }

  return { screenId, rawResponse: raw };
}

/**
 * Get a screen's screenshot as base64 PNG
 */
export async function getScreenImage(
  config: StitchConfig,
  screenId: string
): Promise<string> {
  const res = await callStitchMcp(config, "tools/call", {
    name: "get_screen_image",
    arguments: { screen_id: screenId },
  });

  if (res.error) throw new Error(res.error.message);

  // Look for base64 image in response
  const imageContent = res.result?.content?.find(c => c.type === "image");
  if (imageContent?.data) return imageContent.data;

  // Some responses may have base64 in text
  const textContent = res.result?.content?.find(c => c.type === "text");
  if (textContent?.text) {
    // Check if it's a base64 string
    if (textContent.text.match(/^[A-Za-z0-9+/=]{100,}$/)) {
      return textContent.text;
    }
    try {
      const parsed = JSON.parse(textContent.text);
      return parsed.image || parsed.data || parsed.screenshot || "";
    } catch { /* not JSON */ }
  }

  throw new Error("Could not extract image from Stitch response");
}

/**
 * Get a screen's HTML code
 */
export async function getScreenCode(
  config: StitchConfig,
  screenId: string
): Promise<string> {
  const res = await callStitchMcp(config, "tools/call", {
    name: "get_screen_code",
    arguments: { screen_id: screenId },
  });

  if (res.error) throw new Error(res.error.message);

  const textContent = res.result?.content?.find(c => c.type === "text");
  if (textContent?.text) {
    try {
      const parsed = JSON.parse(textContent.text);
      return parsed.html || parsed.code || textContent.text;
    } catch {
      return textContent.text;
    }
  }

  throw new Error("Could not extract code from Stitch response");
}

/**
 * Generate a full deck: multiple slides, each as a Stitch screen.
 * Returns base64 images for each slide.
 */
export async function generateDeck(
  config: StitchConfig,
  title: string,
  slides: Array<{ slidePrompt: string }>
): Promise<Array<{ index: number; image: string; screenId: string }>> {
  // Create a project for this deck
  let projectId: string | undefined;
  try {
    projectId = await createProject(config, title);
  } catch {
    // Continue without project — slides won't be grouped
  }

  const results: Array<{ index: number; image: string; screenId: string }> = [];

  // Generate slides sequentially (respecting rate limits)
  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    try {
      const { screenId } = await generateScreen(config, slide.slidePrompt, projectId);

      if (screenId) {
        const image = await getScreenImage(config, screenId);
        results.push({ index: i, image, screenId });
      }
    } catch (err) {
      console.error(`[Stitch] Failed to generate slide ${i + 1}:`, err);
      // Continue with remaining slides
    }
  }

  return results;
}
