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
# npm ci is strict: exits non-zero on peer dep conflicts or any lockfile
# mismatch. Our tree (React 18 + Radix + Tiptap 3 + many others) frequently
# trips peer-dep validation under npm 10. --legacy-peer-deps matches how
# older npm handled peers (skip strict verification). If ci still fails
# (e.g. lockfile drift), fall back to npm install so the build proceeds.
RUN npm ci --legacy-peer-deps --no-audit --no-fund \
    || npm install --legacy-peer-deps --no-audit --no-fund

# ─── build ─────────────────────────────────────────────────────────────────
FROM node:20-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# NEXT_PUBLIC_* values are inlined into the client JS bundle by webpack
# during `next build`. If they're absent at build time, `process.env.*` in
# browser code becomes undefined forever — no runtime fix possible. So we
# accept them as build args and expose them as env vars for the build step.
# Values come from Cloud Build substitutions (see cloudbuild.yaml).
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_APP_NAME
ARG NEXT_PUBLIC_POSTHOG_KEY
ARG NEXT_PUBLIC_POSTHOG_HOST
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_APP_NAME=$NEXT_PUBLIC_APP_NAME
ENV NEXT_PUBLIC_POSTHOG_KEY=$NEXT_PUBLIC_POSTHOG_KEY
ENV NEXT_PUBLIC_POSTHOG_HOST=$NEXT_PUBLIC_POSTHOG_HOST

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
