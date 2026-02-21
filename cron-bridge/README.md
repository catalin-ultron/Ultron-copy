# Ultron Cron Bridge

Lightweight HTTP server that wraps the `openclaw cron` CLI. Runs on Hetzner alongside OpenClaw. Vercel calls it via the Cloudflare tunnel to create/delete cron jobs.

## Setup on Hetzner

```bash
cd /path/to/ultron/cron-bridge
npm install
```

## Environment Variables

```bash
export WEBHOOK_SECRET="your-shared-webhook-secret"  # same as Ultron's WEBHOOK_SECRET
export PORT=3033                                     # default
export OPENCLAW_BIN="openclaw"                       # default, or full path
```

## Run

```bash
node server.js
# or with pm2:
pm2 start server.js --name ultron-cron-bridge
```

## Vercel Config

Add to Vercel env vars:
```
CRON_BRIDGE_URL=https://your-tunnel.trycloudflare.com:3033
```
Or if using a named tunnel:
```
CRON_BRIDGE_URL=https://cron.yourdomain.com
```

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/cron/create` | Create a cron job |
| DELETE | `/cron/remove` | Delete a cron job |
| GET | `/cron/list` | List all cron jobs |
| GET | `/health` | Health check |

All endpoints require `x-webhook-secret` header.
