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
 *   const mcpTools = await getMcpTools();
 *   const tools = [...toAnthropicTools(), ...mcpTools];
 *   // In tool execution:
 *   isMcpTool(name) ? await executeMcpTool(name, args) : await executeTool(...)
 */

// ─── Types ───────────────────────────────────────────────────────────────────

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
 */
function getServerRegistry(): McpServerConfig[] {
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

  // ── WhatsApp MCP — personal WhatsApp messaging ──
  if (process.env.WHATSAPP_MCP_URL) {
    servers.push({
      name: "whatsapp",
      url: process.env.WHATSAPP_MCP_URL,
      enabled: true,
      description: "WhatsApp messaging — search, read, send messages",
      toolPrefix: "whatsapp_",
      timeout: 30000,
    });
  }

  // ── Slack MCP — workspace messaging, channels, search ──
  if (process.env.SLACK_MCP_URL) {
    servers.push({
      name: "slack",
      url: process.env.SLACK_MCP_URL,
      auth: { type: "bearer", envVar: "SLACK_BOT_TOKEN" },
      enabled: true,
      description: "Slack — send messages, search channels, manage workspace",
      toolPrefix: "slack_",
      timeout: 30000,
    });
  }

  // ── ClickUp MCP — project management ──
  if (process.env.CLICKUP_MCP_URL) {
    servers.push({
      name: "clickup",
      url: process.env.CLICKUP_MCP_URL,
      auth: { type: "bearer", envVar: "CLICKUP_API_TOKEN" },
      enabled: true,
      description: "ClickUp — tasks, lists, spaces, project management",
      toolPrefix: "clickup_",
      timeout: 30000,
    });
  }

  // ── Airtable MCP — database/spreadsheet ──
  if (process.env.AIRTABLE_MCP_URL) {
    servers.push({
      name: "airtable",
      url: process.env.AIRTABLE_MCP_URL,
      auth: { type: "bearer", envVar: "AIRTABLE_API_TOKEN" },
      enabled: true,
      description: "Airtable — bases, tables, records, views",
      toolPrefix: "airtable_",
      timeout: 30000,
    });
  }

  // ── Notion MCP — notes, databases, pages ──
  if (process.env.NOTION_MCP_URL) {
    servers.push({
      name: "notion",
      url: process.env.NOTION_MCP_URL,
      auth: { type: "bearer", envVar: "NOTION_API_TOKEN" },
      enabled: true,
      description: "Notion — pages, databases, blocks, search",
      toolPrefix: "notion_",
      timeout: 30000,
    });
  }

  // ── Stripe MCP — payments, subscriptions, customers ──
  if (process.env.STRIPE_MCP_URL) {
    servers.push({
      name: "stripe",
      url: process.env.STRIPE_MCP_URL,
      auth: { type: "bearer", envVar: "STRIPE_SECRET_KEY" },
      enabled: true,
      description: "Stripe — customers, payments, subscriptions, invoices",
      toolPrefix: "stripe_",
      timeout: 30000,
    });
  }

  // ── HubSpot MCP — CRM, contacts, deals ──
  if (process.env.HUBSPOT_MCP_URL) {
    servers.push({
      name: "hubspot",
      url: process.env.HUBSPOT_MCP_URL,
      auth: { type: "bearer", envVar: "HUBSPOT_ACCESS_TOKEN" },
      enabled: true,
      description: "HubSpot — contacts, deals, companies, CRM",
      toolPrefix: "hubspot_",
      timeout: 30000,
    });
  }

  // ── Twitter/X MCP — social media ──
  if (process.env.TWITTER_MCP_URL) {
    servers.push({
      name: "twitter",
      url: process.env.TWITTER_MCP_URL,
      auth: { type: "bearer", envVar: "TWITTER_BEARER_TOKEN" },
      enabled: true,
      description: "Twitter/X — tweets, search, user profiles",
      toolPrefix: "twitter_",
      timeout: 30000,
    });
  }

  // ── Customer.io MCP — email marketing automation ──
  if (process.env.CUSTOMERIO_MCP_URL) {
    servers.push({
      name: "customerio",
      url: process.env.CUSTOMERIO_MCP_URL,
      auth: { type: "bearer", envVar: "CUSTOMERIO_API_KEY" },
      enabled: true,
      description: "Customer.io — campaigns, segments, customers, messaging",
      toolPrefix: "customerio_",
      timeout: 30000,
    });
  }

  // ── Salesforce MCP — enterprise CRM ──
  if (process.env.SALESFORCE_MCP_URL) {
    servers.push({
      name: "salesforce",
      url: process.env.SALESFORCE_MCP_URL,
      auth: { type: "bearer", envVar: "SALESFORCE_ACCESS_TOKEN" },
      enabled: true,
      description: "Salesforce — leads, opportunities, accounts, CRM",
      toolPrefix: "salesforce_",
      timeout: 45000,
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

async function initializeServer(config: McpServerConfig): Promise<CachedServer | null> {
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
    console.log(`[mcp-client] ${config.name}: discovered ${tools.length} tools`);

    const cached: CachedServer = {
      config,
      tools,
      sessionId,
      discoveredAt: Date.now(),
    };

    // Register tools in lookup map
    for (const tool of tools) {
      const prefixedName = config.toolPrefix
        ? `${config.toolPrefix}${tool.name}`
        : tool.name;
      toolToServer.set(prefixedName, config.name);
    }

    serverCache.set(config.name, cached);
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
 */
export async function getMcpTools(): Promise<AnthropicTool[]> {
  const registry = getServerRegistry();
  if (registry.length === 0) return [];

  const tools: AnthropicTool[] = [];

  for (const config of registry) {
    if (!config.enabled) continue;

    // Check auth — skip if auth required but env var not set
    if (config.auth && !process.env[config.auth.envVar]) {
      continue;
    }

    // Check cache
    let cached = serverCache.get(config.name);
    if (!cached || Date.now() - cached.discoveredAt > CACHE_TTL_MS) {
      cached = await initializeServer(config) || undefined;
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
 */
export async function executeMcpTool(
  toolName: string,
  args: Record<string, unknown>
): Promise<string> {
  const serverName = toolToServer.get(toolName);
  if (!serverName) {
    return `Unknown MCP tool: ${toolName}`;
  }

  const cached = serverCache.get(serverName);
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
export function getMcpToolStatusLabel(toolName: string, args: Record<string, unknown>): string {
  const serverName = toolToServer.get(toolName);
  if (!serverName) return toolName;

  // Strip prefix for cleaner display
  const cached = serverCache.get(serverName);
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
export function listMcpServers(): Array<{
  name: string;
  url: string;
  connected: boolean;
  toolCount: number;
  description?: string;
}> {
  const registry = getServerRegistry();
  return registry.map((config) => {
    const cached = serverCache.get(config.name);
    return {
      name: config.name,
      url: config.url,
      connected: !!cached,
      toolCount: cached?.tools.length || 0,
      description: config.description,
    };
  });
}
