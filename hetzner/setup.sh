#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# Ultron MCP Servers — Hetzner Setup Script
#
# Run this on your Hetzner CPX32 to install Docker and start MCP servers.
#
# Usage:
#   chmod +x setup.sh
#   ./setup.sh
# ─────────────────────────────────────────────────────────────────────────────

set -e

echo "═══════════════════════════════════════════════════════"
echo "  Ultron MCP Servers — Hetzner Setup"
echo "═══════════════════════════════════════════════════════"

# ── 1. Install Docker if not present ─────────────────────────────────────────
if ! command -v docker &> /dev/null; then
    echo ""
    echo "▸ Installing Docker..."
    curl -fsSL https://get.docker.com | sh
    systemctl enable docker
    systemctl start docker
    echo "  ✓ Docker installed"
else
    echo "▸ Docker already installed"
fi

# ── 2. Install Docker Compose plugin if not present ──────────────────────────
if ! docker compose version &> /dev/null; then
    echo ""
    echo "▸ Installing Docker Compose plugin..."
    apt-get update && apt-get install -y docker-compose-plugin
    echo "  ✓ Docker Compose installed"
else
    echo "▸ Docker Compose already installed"
fi

# ── 3. Create working directory ──────────────────────────────────────────────
WORKDIR="/opt/ultron-mcp"
mkdir -p "$WORKDIR"

echo ""
echo "▸ Working directory: $WORKDIR"

# ── 4. Copy files ────────────────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cp "$SCRIPT_DIR/docker-compose.yml" "$WORKDIR/"

if [ ! -f "$WORKDIR/.env.mcp" ]; then
    cp "$SCRIPT_DIR/.env.mcp.example" "$WORKDIR/.env.mcp"
    echo ""
    echo "  ⚠  Created $WORKDIR/.env.mcp from template."
    echo "     Edit it now to add your API tokens:"
    echo ""
    echo "     nano $WORKDIR/.env.mcp"
    echo ""
    echo "  Then re-run this script or run:"
    echo "     cd $WORKDIR && docker compose up -d"
    echo ""
    exit 0
else
    echo "▸ .env.mcp already exists, keeping your tokens"
fi

# ── 5. Configure firewall (allow MCP ports from Vercel only) ─────────────────
echo ""
echo "▸ Configuring UFW firewall..."
apt-get install -y ufw > /dev/null 2>&1 || true

# Allow SSH
ufw allow 22/tcp > /dev/null 2>&1

# Allow MCP ports (3001-3011) — restrict to Vercel IPs in production
# For now, allow from anywhere (you should restrict this later)
for port in $(seq 3001 3011); do
    ufw allow "$port/tcp" > /dev/null 2>&1
done

# Also allow cron bridge port if used
ufw allow 3100/tcp > /dev/null 2>&1

ufw --force enable > /dev/null 2>&1
echo "  ✓ Firewall configured (ports 3001-3011, 3100 open)"

# ── 6. Start containers ─────────────────────────────────────────────────────
echo ""
echo "▸ Starting MCP servers..."
cd "$WORKDIR"
docker compose pull 2>/dev/null || true
docker compose up -d

echo ""
echo "═══════════════════════════════════════════════════════"
echo "  ✓ MCP servers starting!"
echo ""
echo "  Check status:   cd $WORKDIR && docker compose ps"
echo "  View logs:      docker compose logs -f"
echo "  Stop all:       docker compose down"
echo "  Restart one:    docker compose restart slack"
echo ""
echo "  Now set these env vars on Vercel:"
echo ""

HETZNER_IP=$(curl -s ifconfig.me 2>/dev/null || echo "YOUR_HETZNER_IP")
echo "  PUPPETEER_MCP_URL=http://$HETZNER_IP:3001"
echo "  SLACK_MCP_URL=http://$HETZNER_IP:3003"
echo "  CLICKUP_MCP_URL=http://$HETZNER_IP:3004"
echo "  AIRTABLE_MCP_URL=http://$HETZNER_IP:3005"
echo "  NOTION_MCP_URL=http://$HETZNER_IP:3006"
echo "  STRIPE_MCP_URL=http://$HETZNER_IP:3007"
echo "  HUBSPOT_MCP_URL=http://$HETZNER_IP:3008"
echo "  CUSTOMERIO_MCP_URL=http://$HETZNER_IP:3010"
echo ""
echo "═══════════════════════════════════════════════════════"
