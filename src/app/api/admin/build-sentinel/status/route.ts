/**
 * /api/admin/build-sentinel/status
 * Poll this after triggering a build to check when it's ready.
 *
 * Usage: GET /api/admin/build-sentinel/status?templateID=xxx&buildID=yyy
 *        Authorization: Bearer <ADMIN_SECRET>
 *
 * When status is "ready", add E2B_TEMPLATE_ID=<templateID> to Vercel env vars.
 */

export const runtime = 'nodejs'

const E2B_API = 'https://api.e2b.app'

export async function GET(req: Request) {
  const auth = req.headers.get('authorization')?.replace('Bearer ', '')
  if (!auth || auth !== process.env.ADMIN_SECRET) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const templateID = searchParams.get('templateID')
  const buildID = searchParams.get('buildID')

  if (!templateID || !buildID) {
    return Response.json({ error: 'templateID and buildID required' }, { status: 400 })
  }

  const apiKey = process.env.E2B_API_KEY!

  const res = await fetch(
    `${E2B_API}/templates/${templateID}/builds/${buildID}/status?logsOffset=0`,
    { headers: { 'X-API-Key': apiKey } }
  )

  const data = await res.json()

  return Response.json({
    status: data.status,
    templateID,
    buildID,
    logs: data.logs ?? [],
    ...(data.status === 'ready' && {
      action: `Template is ready. Add this to Vercel env vars: E2B_TEMPLATE_ID=${templateID}`,
    }),
    ...(data.status === 'error' && {
      reason: data.reason,
    }),
  })
}
