/**
 * /api/sentinel
 * Dedicated SSE endpoint for Sentinel — streams Claude Code execution
 * events from an E2B sandbox back to Ultron's chat interface.
 *
 * SSE event format matches the existing chat route so the frontend
 * L-tree and activity rendering work without changes.
 */

export const runtime = 'nodejs'
export const maxDuration = 300

import { createClient } from '@supabase/supabase-js'
import { runSentinel, type SentinelEvent } from '@/lib/e2b-sandbox'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const { task, repoUrl } = body as { task?: string; repoUrl?: string }

  if (!task) {
    return Response.json({ error: 'task is required' }, { status: 400 })
  }

  // Auth
  const authHeader = req.headers.get('authorization')
  const accessToken = authHeader?.replace('Bearer ', '')
  if (!accessToken) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const supabase = createClient(supabaseUrl, supabaseServiceKey)
  const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken)
  if (authError || !user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  // Load user's connected integrations
  const { data: integrations } = await supabase
    .from('user_integrations')
    .select('service, access_token')
    .eq('user_id', user.id)

  // SSE stream
  const encoder = new TextEncoder()
  const sse = (data: Record<string, unknown>) =>
    encoder.encode(`data: ${JSON.stringify(data)}\n\n`)

  const stream = new ReadableStream({
    async start(controller) {
      const heartbeat = setInterval(() => {
        try { controller.enqueue(encoder.encode(': heartbeat\n\n')) }
        catch { /* closed */ }
      }, 15_000)

      try {
        await runSentinel({
          task,
          repoUrl,
          integrations: integrations || [],
          onEvent: (event: SentinelEvent) => {
            try {
              switch (event.type) {
                case 'text':
                  controller.enqueue(sse({ text: event.text }))
                  break
                case 'tool_start':
                  // Matches { tool, id, phase, input } format the L-tree expects
                  controller.enqueue(sse({ tool: event.tool, id: event.tool_id, phase: 'start', input: event.input }))
                  break
                case 'tool_end':
                  controller.enqueue(sse({ tool: event.tool, id: event.tool_id, phase: 'end', result: event.result }))
                  break
                case 'error':
                  controller.enqueue(sse({ status: `Sentinel: ${event.error}` }))
                  break
                case 'done':
                  if (event.text) controller.enqueue(sse({ text: `\n\n${event.text}` }))
                  controller.enqueue(encoder.encode('data: [DONE]\n\n'))
                  break
              }
            } catch { /* client disconnected */ }
          },
        })
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sentinel failed'
        try {
          controller.enqueue(sse({ status: `Sentinel error: ${msg}` }))
          controller.enqueue(encoder.encode('data: [DONE]\n\n'))
        } catch { /* closed */ }
      } finally {
        clearInterval(heartbeat)
        try { controller.close() } catch { /* already closed */ }
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
}
