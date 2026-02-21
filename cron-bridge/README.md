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

## Run (dev / ad-hoc)

```bash
node server.js
```

## Production: systemd services

Both `openclaw-gateway` and the cron bridge should run as **system-level** systemd
services so they survive SSH disconnects, reboots, and crashes automatically.

### 1. Deploy the cron bridge files

```bash
sudo mkdir -p /opt/ultron-cron-bridge
sudo cp server.js package.json package-lock.json /opt/ultron-cron-bridge/
cd /opt/ultron-cron-bridge && sudo npm install --production

# Create the env file (only needs WEBHOOK_SECRET)
sudo tee /opt/ultron-cron-bridge/.env > /dev/null <<'EOF'
WEBHOOK_SECRET=your-shared-webhook-secret
EOF
sudo chmod 600 /opt/ultron-cron-bridge/.env
```

### 2. Install the systemd unit files

```bash
# Copy the service files into the system directory
sudo cp openclaw-gateway.service /etc/systemd/system/
sudo cp ultron-cron-bridge.service /etc/systemd/system/

# Reload systemd so it picks up the new files
sudo systemctl daemon-reload
```

### 3. Enable and start

```bash
# Enable = start on boot. Start = start right now.
sudo systemctl enable --now openclaw-gateway
sudo systemctl enable --now ultron-cron-bridge
```

### 4. Verify

```bash
# Check status
sudo systemctl status openclaw-gateway
sudo systemctl status ultron-cron-bridge

# Tail logs (Ctrl+C to stop)
journalctl -u openclaw-gateway -f
journalctl -u ultron-cron-bridge -f

# Health check
curl -s -H "x-webhook-secret: $WEBHOOK_SECRET" http://localhost:3033/health
```

### 5. Updating

After pulling new code:

```bash
sudo cp server.js /opt/ultron-cron-bridge/
sudo systemctl restart ultron-cron-bridge
```

### Service dependency chain

```
openclaw-gateway.service  (WebSocket runtime on :18789)
       ↑
ultron-cron-bridge.service  (HTTP wrapper on :3033, depends on gateway)
       ↑
cloudflared.service  (tunnel to Vercel)
```

The cron bridge has `Requires=openclaw-gateway.service` — if the gateway
stops, systemd automatically stops the bridge too and restarts both.

### Notes

- **Adjust `ExecStart` paths** in the `.service` files if `openclaw-gateway`
  or `node` are installed in a different location. Use `which openclaw-gateway`
  and `which node` to find the correct paths.
- **Adjust `ReadWritePaths`** in `openclaw-gateway.service` if your OpenClaw
  config lives somewhere other than `/root/.openclaw`.
- Logs go to the systemd journal. Use `journalctl -u <service> --since "1 hour ago"`
  to debug issues.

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
