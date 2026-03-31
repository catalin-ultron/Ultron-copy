/**
 * e2b-sandbox.ts
 * Sentinel execution engine — runs Claude Code CLI inside an E2B cloud sandbox.
 * Streams structured events back to Ultron's SSE layer for L-tree rendering.
 *
 * Requires E2B_TEMPLATE_ID env var (set after running /api/admin/build-sentinel).
 * Falls back to base sandbox if template not yet built.
 */

import { Sandbox } from 'e2b'

// ─── MCP Registry ────────────────────────────────────────────────────────────
// Hosted MCP servers. One line to add a new service.

export const MCP_REGISTRY: Record<string, string> = {
  notion:   'https://mcp.notion.com/mcp',
  stripe:   'https://mcp.stripe.com',
  supabase: 'https://mcp.supabase.com/mcp',
  vercel:   'https://mcp.vercel.com',
  figma:    'https://mcp.figma.com',
  monday:   'https://mcp.monday.com/mcp',
  jotform:  'https://mcp.jotform.com/mcp-app',
  paypal:   'https://mcp.paypal.com/mcp',
  github:   'https://api.githubcopilot.com/mcp/',
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface SentinelEvent {
  type: 'text' | 'tool_start' | 'tool_end' | 'error' | 'done'
  text?: string
  tool?: string
  tool_id?: string
  input?: string
  result?: string
  error?: string
}

export interface Integration {
  service: string
  access_token: string
}

// ─── Stream Parser ───────────────────────────────────────────────────────────
// Converts Claude Code stream-json lines to Ultron SSE events

export function parseClaudeCodeLine(line: string): SentinelEvent | null {
  const trimmed = line.trim()
  if (!trimmed) return null

  let event: Record<string, unknown>
  try {
    event = JSON.parse(trimmed)
  } catch {
    return null
  }

  // Text + tool_use from assistant turns
  if (event.type === 'assistant' && event.message && typeof event.message === 'object') {
    const msg = event.message as {
      content?: Array<{
        type: string
        text?: string
        name?: string
        id?: string
        input?: unknown
      }>
    }
    if (Array.isArray(msg.content)) {
      for (const block of msg.content) {
        if (block.type === 'text' && block.text) {
          return { type: 'text', text: block.text }
        }
        if (block.type === 'tool_use') {
          return {
            type: 'tool_start',
            tool: block.name,
            tool_id: block.id,
            input: JSON.stringify(block.input || {}).slice(0, 120),
          }
        }
      }
    }
  }

  // Tool results arrive as user turn with tool_result blocks
  if (event.type === 'user' && event.message && typeof event.message === 'object') {
    const msg = event.message as {
      content?: Array<{
        type: string
        tool_use_id?: string
        content?: unknown
        is_error?: boolean
      }>
    }
    if (Array.isArray(msg.content)) {
      for (const block of msg.content) {
        if (block.type === 'tool_result') {
          const resultText = Array.isArray(block.content)
            ? (block.content as Array<{ text?: string }>).map(c => c.text || '').join('')
            : String(block.content || '')
          return {
            type: 'tool_end',
            tool_id: block.tool_use_id,
            result: resultText.slice(0, 150),
          }
        }
      }
    }
  }

  // Final result event
  if (event.type === 'result') {
    return {
      type: 'done',
      text: String(event.result || 'Task completed.'),
      error: event.is_error ? String(event.result) : undefined,
    }
  }

  return null
}

// ─── MCP Bootstrap ───────────────────────────────────────────────────────────

async function bootstrapMCP(sandbox: Sandbox, integrations: Integration[]) {
  for (const integration of integrations) {
    const mcpUrl = MCP_REGISTRY[integration.service.toLowerCase()]
    if (!mcpUrl || !integration.access_token) continue
    try {
      await sandbox.commands.run(
        `claude mcp add --transport http ${integration.service} ${mcpUrl} --header "Authorization: Bearer ${integration.access_token}"`,
        { timeoutMs: 10_000 }
      )
    } catch {
      // Non-fatal
    }
  }
}

// ─── Main Runner ─────────────────────────────────────────────────────────────

export async function runSentinel({
  task,
  repoUrl,
  integrations = [],
  onEvent,
}: {
  task: string
  repoUrl?: string
  integrations?: Integration[]
  onEvent: (event: SentinelEvent) => void
}): Promise<string> {
  const e2bKey = process.env.E2B_API_KEY
  const anthropicKey = process.env.ANTHROPIC_API_KEY
  const templateId = process.env.E2B_TEMPLATE_ID

  if (!e2bKey) throw new Error('E2B_API_KEY not configured')
  if (!anthropicKey) throw new Error('ANTHROPIC_API_KEY not configured')

  // Use pre-built template (claude-code pre-installed).
  // If template not built yet, falls back to base — will be slow first run.
  const sandbox = await Sandbox.create({
    ...(templateId ? { template: templateId } : {}),
    apiKey: e2bKey,
    envVars: { ANTHROPIC_API_KEY: anthropicKey, NO_COLOR: '1', TERM: 'dumb' },
    timeoutMs: 300_000,
  })

  let finalResult = 'Task completed.'

  try {
    // If no template, install claude-code now (slow, one-time fallback)
    if (!templateId) {
      onEvent({ type: 'tool_start', tool: 'setup', tool_id: 'setup_1', input: 'Installing Claude Code (first run only)' })
      await sandbox.commands.run(
        'npm install -g @anthropic-ai/claude-code --silent 2>&1 | tail -1',
        { timeoutMs: 120_000 }
      )
      onEvent({ type: 'tool_end', tool_id: 'setup_1', tool: 'setup', result: 'Claude Code ready' })
    }

    // Clone repo if provided
    if (repoUrl) {
      onEvent({ type: 'tool_start', tool: 'git_clone', tool_id: 'clone_1', input: repoUrl })
      await sandbox.commands.run(
        `git clone --depth 1 ${repoUrl} /workspace 2>&1 | tail -3`,
        { timeoutMs: 60_000 }
      )
      onEvent({ type: 'tool_end', tool_id: 'clone_1', tool: 'git_clone', result: 'Repository ready' })
    }

    // Register MCP servers from user integrations
    if (integrations.length > 0) {
      onEvent({ type: 'tool_start', tool: 'mcp_setup', tool_id: 'mcp_1', input: `Connecting ${integrations.length} integration(s)` })
      await bootstrapMCP(sandbox, integrations)
      onEvent({ type: 'tool_end', tool_id: 'mcp_1', tool: 'mcp_setup', result: 'Integrations connected' })
    }

    // Run task with Claude Code in stream-json mode
    const cwd = repoUrl ? '/workspace' : '/home/user'
    const escapedTask = task.replace(/'/g, "'\\''")
    const pendingTools = new Map<string, string>()
    let stdoutBuffer = ''

    await sandbox.commands.run(
      `claude --dangerously-skip-permissions --output-format stream-json --print '${escapedTask}'`,
      {
        cwd,
        timeoutMs: 270_000,
        onStdout: (data: string) => {
          stdoutBuffer += data
          const lines = stdoutBuffer.split('\n')
          stdoutBuffer = lines.pop() || ''
          for (const line of lines) {
            const ev = parseClaudeCodeLine(line)
            if (!ev) continue
            if (ev.type === 'tool_start' && ev.tool_id) pendingTools.set(ev.tool_id, ev.tool || 'tool')
            if (ev.type === 'tool_end' && ev.tool_id) {
              const name = pendingTools.get(ev.tool_id)
              if (name) { ev.tool = name; pendingTools.delete(ev.tool_id) }
            }
            if (ev.type === 'done' && ev.text) finalResult = ev.text
            onEvent(ev)
          }
        },
      }
    )

    if (stdoutBuffer.trim()) {
      const ev = parseClaudeCodeLine(stdoutBuffer)
      if (ev) onEvent(ev)
    }
  } finally {
    await sandbox.kill().catch(() => {})
  }

  return finalResult
}
