# syntax=docker/dockerfile:1.7
# Multi-stage Dockerfile for Cloud Run.
# - deps:  install npm dependencies (separate layer → cached unless package*.json changes)
# - build: compile Next.js with output:"standalone"
# - run:   minimal runtime image with only the standalone server + static assets
#
# Playwright system libs are installed in deps/run stages because
# src/lib/reddit.ts dynamic-imports playwright-core for the Browserbase
# residential-proxy fallback. Without these libs the import will succeed
# but chromium will fail to launch inside Cloud Run's sandbox.

# ─── deps ──────────────────────────────────────────────────────────────────
FROM node:20-slim AS deps
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    fonts-liberation \
    libnss3 \
    libatk-bridge2.0-0 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    libpango-1.0-0 \
    libcairo2 \
    libcups2 \
    libxshmfence1 \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund

# ─── build ─────────────────────────────────────────────────────────────────
FROM node:20-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN npm run build

# ─── run ───────────────────────────────────────────────────────────────────
FROM node:20-slim AS run
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Cloud Run injects $PORT=8080 but we also set a sensible default for local runs
ENV PORT=8080
ENV HOSTNAME=0.0.0.0

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    fonts-liberation \
    libnss3 \
    libatk-bridge2.0-0 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    libpango-1.0-0 \
    libcairo2 \
    libcups2 \
    libxshmfence1 \
    && rm -rf /var/lib/apt/lists/*

# Next.js standalone output bundles a minimal node_modules next to server.js
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

EXPOSE 8080
CMD ["node", "server.js"]
