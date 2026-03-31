/**
 * /api/admin/build-sentinel
 *
 * One-time endpoint to build the E2B sandbox template with claude-code
 * pre-installed. Hit this once from your browser — E2B builds the image
 * on their servers and returns a template ID to add to your env vars.
 *
 * Protected by ADMIN_SECRET env var.
 * Usage: POST /api/admin/build-sentinel
 *        Authorization: Bearer <ADMIN_SECRET>
 */

export const runtime = 'nodejs'
export const maxDuration = 60

const E2B_API = 'https://api.e2b.app'

const DOCKERFILE = `FROM e2bdev/code-interpreter:latest

RUN apt-get update -qq && apt-get install -y -qq git

RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code

WORKDIR /opt/claude-code

RUN npm ci --silent
RUN npm run build
RUN npm link
`

export async function POST(req: Request) {
  // Auth check
  const auth = req.headers.get('authorization')?.replace('Bearer ', '')
  if (!auth || auth !== process.env.ADMIN_SECRET) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const apiKey = process.env.E2B_API_KEY
  if (!apiKey) {
    return Response.json({ error: 'E2B_API_KEY not set' }, { status: 500 })
  }

  try {
    // Step 1: Create template record + upload Dockerfile
    const createRes = await fetch(`${E2B_API}/templates`, {
      method: 'POST',
      headers: {
        'X-API-Key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        dockerfile: DOCKERFILE,
        alias: 'ultron-sentinel',
        startCmd: '/bin/bash',
        cpuCount: 2,
        memoryMB: 1024,
      }),
    })

    if (!createRes.ok) {
      const err = await createRes.text()
      return Response.json({ error: 'Failed to create template', detail: err }, { status: 500 })
    }

    const { templateID, buildID } = await createRes.json()

    // Step 2: Trigger the actual build
    const triggerRes = await fetch(`${E2B_API}/templates/${templateID}/builds/${buildID}`, {
      method: 'POST',
      headers: { 'X-API-Key': apiKey },
    })

    if (!triggerRes.ok) {
      const err = await triggerRes.text()
      return Response.json({ error: 'Failed to trigger build', detail: err }, { status: 500 })
    }

    // Build is now running async on E2B's servers.
    // Poll /api/admin/build-sentinel/status?templateID=...&buildID=... to check progress.
    return Response.json({
      message: 'Build started. Poll the status endpoint to check progress.',
      templateID,
      buildID,
      next: `GET /api/admin/build-sentinel/status?templateID=${templateID}&buildID=${buildID}`,
      action: `Once status is "ready", add E2B_TEMPLATE_ID=${templateID} to your Vercel env vars.`,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    return Response.json({ error: msg }, { status: 500 })
  }
}
