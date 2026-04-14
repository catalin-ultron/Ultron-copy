/**
 * MCP Client Layer — Plug-and-play external MCP server integration.
 *
 * This module allows Ultron to dynamically discover and call tools from
 * any MCP-compatible server. Instead of hardcoding each external tool,
 * servers are registered via config and their tools are auto-discovered.
 *
 * Protocol: JSON-RPC 2.0 over HTTP (Streamable HTTP transport)
 * Spec: https://modelcontextprotocol.io
 *
 * Integration points (3 lines in chat v2 route):
 *   const mcpTools = await getMcpTools(ctx);
 *   const tools = [...toAnthropicTools(), ...mcpTools];
 *   // In tool execution:
 *   isMcpTool(name) ? await executeMcpTool(name, args, ctx) : await executeTool(...)
 *
 * Per-user scoping: pass an McpContext with { workspaceCode } so servers
 * like Composio that embed user identity in their URL (and expose different
 * tool sets per user based on which apps the user has connected) work
 * correctly in a multi-tenant deployment. Each (server, workspaceCode)
 * pair gets its own cache entry / MCP session.
 */

// ─── Types ───────────────────────────────────────────────────────────────────

export interface McpContext {
  /**
   * Workspace code for per-user MCP server scoping. Used by servers like
   * Composio where the URL embeds a user_id and the exposed tool set depends
   * on which apps the user has connected. Optional — servers that don't
   * care about per-user scoping (e.g. Puppeteer) simply ignore it.
   */
  workspaceCode?: string;
}

export interface McpServerConfig {
  /** Unique name for this server (e.g. "puppeteer", "whatsapp") */
  name: string;
  /** MCP server URL (HTTP endpoint) */
  url: string;
  /** Authentication config */
  auth?: {
    type: "bearer" | "header";
    /** Env var name containing the token/key */
    envVar: string;
    /** Custom header name (for type "header", default "Authorization") */
    headerName?: string;
  };
  /** Whether this server is enabled */
  enabled: boolean;
  /** Optional description shown in logs */
  description?: string;
  /** Tool name prefix to avoid collisions (e.g. "puppeteer_") */
  toolPrefix?: string;
  /** Timeout for tool calls in ms (default 30000) */
  timeout?: number;
}

interface McpToolSchema {
  name: string;
  description?: string;
  inputSchema?: {
    type: string;
    properties?: Record<string, unknown>;
    required?: string[];
    [key: string]: unknown;
  };
}

interface AnthropicTool {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

interface McpJsonRpcResponse {
  jsonrpc: "2.0";
  id: number;
  result?: {
    tools?: McpToolSchema[];
    content?: Array<{ type: string; text?: string }>;
    [key: string]: unknown;
  };
  error?: { code: number; message: string };
}

// ─── Server Registry ─────────────────────────────────────────────────────────

/**
 * MCP server configurations.
 *
 * To add a new MCP server, add an entry here. That's it.
 * The layer auto-discovers tools, converts schemas, and routes calls.
 *
 * Servers are only activated if their env var is set (when auth is required)
 * or if they have no auth requirement.
 *
 * The `ctx` argument lets a server inject per-user data (e.g. workspaceCode)
 * into its URL. Servers that don't care about ctx just ignore it and share
 * a single cache entry across all callers.
 */
function getServerRegistry(ctx?: McpContext): McpServerConfig[] {
  const servers: McpServerConfig[] = [];

  // ── Puppeteer MCP — free local browser automation ──
  if (process.env.PUPPETEER_MCP_URL) {
    servers.push({
      name: "puppeteer",
      url: process.env.PUPPETEER_MCP_URL,
      enabled: true,
      description: "Browser automation — navigate, screenshot, scrape JS-heavy pages",
      toolPrefix: "puppeteer_",
      timeout: 60000,
    });
  }

  // ── Composio MCP — 250+ SaaS integrations (Gmail, Slack, HubSpot, Notion, etc.) ──
  // Per-user: URL embeds user_id so each workspace sees only the apps that user
  // has connected in Composio. Auth is x-api-key header (not Bearer).
  if (process.env.COMPOSIO_API_KEY && process.env.COMPOSIO_MCP_SERVER_ID) {
    const composioUserId = ctx?.workspaceCode || process.env.COMPOSIO_USER_ID || "default";
    servers.push({
      name: "composio",
      url: `https://backend.composio.dev/v3/mcp/${process.env.COMPOSIO_MCP_SERVER_ID}?user_id=${encodeURIComponent(composioUserId)}`,
      auth: { type: "header", envVar: "COMPOSIO_API_KEY", headerName: "x-api-key" },
      enabled: true,
      description: "250+ SaaS integrations (Gmail, Slack, HubSpot, Notion, Airtable, Linear, etc.)",
      toolPrefix: "composio_",
      timeout: 60000,
    });
  }

  // ── Generic: any MCP server via MCP_SERVERS env var ──
  // Format: name|url|envVar,name2|url2|envVar2
  const genericServers = process.env.MCP_SERVERS;
  if (genericServers) {
    for (const entry of genericServers.split(",")) {
      const [name, url, envVar] = entry.trim().split("|");
      if (name && url) {
        servers.push({
          name,
          url,
          auth: envVar ? { type: "bearer", envVar } : undefined,
          enabled: true,
          toolPrefix: `${name}_`,
        });
      }
    }
  }

  return servers;
}

/** Build the cache key for a (server, context) pair. */
function cacheKey(serverName: string, ctx?: McpContext): string {
  return `${serverName}:${ctx?.workspaceCode || "_default"}`;
}

// ─── Tool Cache ──────────────────────────────────────────────────────────────

interface CachedServer {
  config: McpServerConfig;
  tools: McpToolSchema[];
  sessionId?: string;
  discoveredAt: number;
}

/** Cache TTL — re-discover tools every 10 minutes */
const CACHE_TTL_MS = 10 * 60 * 1000;

const serverCache = new Map<string, CachedServer>();

/** Track which tool names belong to which MCP server */
const toolToServer = new Map<string, string>();

// ─── JSON-RPC Helpers ────────────────────────────────────────────────────────

let rpcId = 1;

function buildHeaders(config: McpServerConfig, sessionId?: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  if (config.auth) {
    const token = process.env[config.auth.envVar];
    if (token) {
      if (config.auth.type === "bearer") {
        headers["Authorization"] = `Bearer ${token}`;
      } else if (config.auth.type === "header") {
        headers[config.auth.headerName || "Authorization"] = token;
      }
    }
  }

  if (sessionId) {
    headers["Mcp-Session-Id"] = sessionId;
  }

  return headers;
}

async function rpcCall(
  url: string,
  method: string,
  params: Record<string, unknown> | undefined,
  headers: Record<string, string>,
  timeout = 30000
): Promise<McpJsonRpcResponse> {
  const id = rpcId++;
  const body = {
    jsonrpc: "2.0" as const,
    id,
    method,
    ...(params ? { params } : {}),
  };

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });

  if (!res.ok) {
    throw new Error(`MCP server returned HTTP ${res.status}: ${await res.text().catch(() => "")}`);
  }

  // Capture session ID from response headers
  const sessionId = res.headers.get("Mcp-Session-Id");

  const data = await res.json() as McpJsonRpcResponse;

  // Attach session ID to response for caller to extract
  if (sessionId && data.result) {
    (data.result as Record<string, unknown>).__sessionId = sessionId;
  }

  if (data.error) {
    throw new Error(`MCP error [${data.error.code}]: ${data.error.message}`);
  }

  return data;
}

// ─── Server Initialization ──────────────────────────────────────────────────

async function initializeServer(config: McpServerConfig, ctx?: McpContext): Promise<CachedServer | null> {
  try {
    const headers = buildHeaders(config);

    // Step 1: Initialize handshake
    const initResponse = await rpcCall(
      config.url,
      "initialize",
      {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "ultron", version: "1.0.0" },
      },
      headers,
      config.timeout || 30000
    );

    const sessionId = (initResponse.result as Record<string, unknown>)?.__sessionId as string | undefined;
    const headersWithSession = buildHeaders(config, sessionId);

    // Step 2: Send initialized notification
    await fetch(config.url, {
      method: "POST",
      headers: headersWithSession,
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "notifications/initialized",
      }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => {}); // Notification — no response expected

    // Step 3: Discover tools
    const toolsResponse = await rpcCall(
      config.url,
      "tools/list",
      undefined,
      headersWithSession,
      config.timeout || 30000
    );

    const tools = toolsResponse.result?.tools || [];
    console.log(`[mcp-client] ${config.name} (${ctx?.workspaceCode || "_default"}): discovered ${tools.length} tools`);

    const cached: CachedServer = {
      config,
      tools,
      sessionId,
      discoveredAt: Date.now(),
    };

    // Register tools in lookup map. The map is global (tool name → server
    // name) because prefixed tool names don't collide across users; each
    // caller only sees the tools their own getMcpTools() pass returned.
    for (const tool of tools) {
      const prefixedName = config.toolPrefix
        ? `${config.toolPrefix}${tool.name}`
        : tool.name;
      toolToServer.set(prefixedName, config.name);
    }

    serverCache.set(cacheKey(config.name, ctx), cached);
    return cached;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[mcp-client] ${config.name}: initialization failed — ${msg}`);
    return null;
  }
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Get all MCP tools in Anthropic API format.
 * Auto-discovers tools from registered servers on first call / cache expiry.
 *
 * Pass `ctx.workspaceCode` to scope per-user servers (e.g. Composio). Each
 * (server, workspaceCode) pair keeps its own cached tool list + session.
 */
export async function getMcpTools(ctx?: McpContext): Promise<AnthropicTool[]> {
  const registry = getServerRegistry(ctx);
  if (registry.length === 0) return [];

  const tools: AnthropicTool[] = [];

  for (const config of registry) {
    if (!config.enabled) continue;

    // Check auth — skip if auth required but env var not set
    if (config.auth && !process.env[config.auth.envVar]) {
      continue;
    }

    // Check cache (keyed per-user so Composio etc. stay scoped)
    const key = cacheKey(config.name, ctx);
    let cached = serverCache.get(key);
    if (!cached || Date.now() - cached.discoveredAt > CACHE_TTL_MS) {
      cached = await initializeServer(config, ctx) || undefined;
    }

    if (!cached) continue;

    // Convert MCP tools to Anthropic format
    for (const mcpTool of cached.tools) {
      const prefixedName = config.toolPrefix
        ? `${config.toolPrefix}${mcpTool.name}`
        : mcpTool.name;

      tools.push({
        name: prefixedName,
        description: mcpTool.description || `${config.name} tool: ${mcpTool.name}`,
        input_schema: mcpTool.inputSchema || { type: "object", properties: {}, required: [] },
      });
    }
  }

  return tools;
}

/**
 * Check if a tool name belongs to an MCP server.
 */
export function isMcpTool(toolName: string): boolean {
  return toolToServer.has(toolName);
}

/**
 * Execute an MCP tool call.
 * Routes the call to the correct server and returns the result string.
 *
 * Pass the same `ctx` used for getMcpTools so per-user servers resolve to
 * the caller's cached session (e.g. hit the right Composio user_id).
 */
export async function executeMcpTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx?: McpContext
): Promise<string> {
  const serverName = toolToServer.get(toolName);
  if (!serverName) {
    return `Unknown MCP tool: ${toolName}`;
  }

  const cached = serverCache.get(cacheKey(serverName, ctx));
  if (!cached) {
    return `MCP server "${serverName}" is not connected.`;
  }

  // Strip prefix to get original tool name
  const originalName = cached.config.toolPrefix
    ? toolName.replace(cached.config.toolPrefix, "")
    : toolName;

  try {
    const headers = buildHeaders(cached.config, cached.sessionId);

    const response = await rpcCall(
      cached.config.url,
      "tools/call",
      { name: originalName, arguments: args },
      headers,
      cached.config.timeout || 30000
    );

    // Extract text content from MCP response
    const content = response.result?.content || [];
    const textParts = content
      .filter((c) => c.type === "text" && c.text)
      .map((c) => c.text!);

    if (textParts.length === 0) {
      return JSON.stringify(response.result || {});
    }

    return textParts.join("\n");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[mcp-client] ${serverName}/${originalName} failed:`, msg);
    return `MCP tool "${toolName}" failed: ${msg}`;
  }
}

/**
 * Get a status label for an MCP tool call (for SSE progress events).
 */
export function getMcpToolStatusLabel(toolName: string, args: Record<string, unknown>, ctx?: McpContext): string {
  const serverName = toolToServer.get(toolName);
  if (!serverName) return toolName;

  // Strip prefix for cleaner display. Prefix is config-level (same across
  // all cached (server, workspaceCode) pairs), so we try the ctx-scoped
  // entry first and fall back to any entry for this server.
  let cached = serverCache.get(cacheKey(serverName, ctx));
  if (!cached) {
    serverCache.forEach((entry, key) => {
      if (!cached && key.startsWith(`${serverName}:`)) cached = entry;
    });
  }
  const displayName = cached?.config.toolPrefix
    ? toolName.replace(cached.config.toolPrefix, "")
    : toolName;

  // Try to build a useful label from common arg patterns
  const url = args.url as string;
  const query = args.query as string;

  if (url) return `${serverName}: ${displayName} — ${url.slice(0, 50)}`;
  if (query) return `${serverName}: ${displayName} — "${query.slice(0, 40)}"`;

  return `${serverName}: ${displayName}`;
}

/**
 * List all currently registered and connected MCP servers.
 * Useful for debugging and admin endpoints.
 */
export function listMcpServers(ctx?: McpContext): Array<{
  name: string;
  url: string;
  connected: boolean;
  toolCount: number;
  description?: string;
}> {
  const registry = getServerRegistry(ctx);
  return registry.map((config) => {
    const cached = serverCache.get(cacheKey(config.name, ctx));
    return {
      name: config.name,
      url: config.url,
      connected: !!cached,
      toolCount: cached?.tools.length || 0,
      description: config.description,
    };
  });
}
