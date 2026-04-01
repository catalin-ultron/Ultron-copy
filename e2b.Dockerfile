FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git curl unzip chromium --no-install-recommends

# Install bun
RUN curl -fsSL https://github.com/oven-sh/bun/releases/latest/download/bun-linux-x64.zip \
    -o /tmp/bun.zip && \
    unzip -o /tmp/bun.zip -d /tmp/bun-extract && \
    cp /tmp/bun-extract/bun-linux-x64/bun /usr/local/bin/bun && \
    chmod +x /usr/local/bin/bun && \
    rm -rf /tmp/bun.zip /tmp/bun-extract

# Clone the working reverse-engineered CLI (proper monorepo with build infrastructure)
# Key fix: cli.tsx defines `const feature = (_name) => false` at the top, which
# polyfills the bun:bundle feature() macro so all 31 feature flags are permanently
# disabled at runtime — preventing hangs from DAEMON/BG_SESSIONS/BRIDGE_MODE paths.
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code-working /opt/claude-nexity

# Install all dependencies via the repo's own package.json + workspace packages.
# --ignore-scripts: skips sharp native binary download (macOS-only usage) and
# the git hooks prepare script — neither is needed in a Docker build.
RUN cd /opt/claude-nexity && bun install --ignore-scripts

# Build to dist/ using the repo's build script.
# build.ts calls Bun.build() with splitting: true, target: "bun".
# Output: dist/cli.js + ~450 chunk files.
RUN cd /opt/claude-nexity && bun run build.ts

# Install claude shim pointing to the built entry point
RUN printf '#!/bin/bash\nexec /usr/local/bin/bun /opt/claude-nexity/dist/cli.js "$@"\n' \
    > /usr/local/bin/claude && chmod +x /usr/local/bin/claude

# ─── Install MCP Servers (stdio) ────────────────────────────────────────────
# These are pre-installed so the sandbox can use them immediately without
# npm install at runtime. They're configured in ~/.claude.json at boot.

# Core utility MCPs
RUN npm install -g \
    @anthropic-ai/supergateway \
    @modelcontextprotocol/server-fetch \
    @modelcontextprotocol/server-filesystem \
    @modelcontextprotocol/server-memory \
    @modelcontextprotocol/server-puppeteer \
    @modelcontextprotocol/server-github \
    @modelcontextprotocol/server-brave-search \
    @modelcontextprotocol/server-slack

# Composio — 250+ integrations (Airtable, Notion, HubSpot, Jira, Miro, Canva, etc.)
# This is the single most important MCP: gives sandbox access to hundreds of SaaS tools
RUN npm install -g composio-core

# Additional useful MCPs
RUN npm install -g \
    @notionhq/notion-mcp-server \
    @stripe/mcp \
    @anthropic-ai/mcp-apify

# Set puppeteer to use system chromium
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# Create default .claude directory
RUN mkdir -p /home/user/.claude
