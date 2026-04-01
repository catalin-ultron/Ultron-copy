FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git curl unzip

RUN curl -fsSL https://github.com/oven-sh/bun/releases/latest/download/bun-linux-x64.zip \
    -o /tmp/bun.zip && \
    unzip -o /tmp/bun.zip -d /tmp/bun-extract && \
    cp /tmp/bun-extract/bun-linux-x64/bun /usr/local/bin/bun && \
    chmod +x /usr/local/bin/bun && \
    rm -rf /tmp/bun.zip /tmp/bun-extract

RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-nexity

# tsconfig: map src/* to repo root so internal path aliases resolve
RUN echo '{"compilerOptions":{"paths":{"src/*":["./*"]}}}' > /opt/claude-nexity/tsconfig.json

# Install all npm deps the source needs at runtime
RUN cat > /opt/claude-nexity/package.json << 'EOF'
{
  "name": "claude-nexity",
  "version": "1.0.0",
  "dependencies": {
    "@alcalzone/ansi-tokenize": "*",
    "@anthropic-ai/sdk": "*",
    "@aws-sdk/client-bedrock-runtime": "*",
    "@commander-js/extra-typings": "*",
    "@growthbook/growthbook": "*",
    "@modelcontextprotocol/sdk": "*",
    "@opentelemetry/api": "*",
    "@opentelemetry/api-logs": "*",
    "@opentelemetry/core": "*",
    "@opentelemetry/resources": "*",
    "@opentelemetry/sdk-logs": "*",
    "@opentelemetry/sdk-metrics": "*",
    "@opentelemetry/sdk-trace-base": "*",
    "@opentelemetry/semantic-conventions": "*",
    "ajv": "*",
    "asciichart": "*",
    "auto-bind": "*",
    "axios": "*",
    "bidi-js": "*",
    "chalk": "*",
    "chokidar": "*",
    "cli-boxes": "*",
    "code-excerpt": "*",
    "diff": "*",
    "emoji-regex": "*",
    "env-paths": "*",
    "execa": "*",
    "figures": "*",
    "fuse.js": "*",
    "get-east-asian-width": "*",
    "google-auth-library": "*",
    "highlight.js": "*",
    "https-proxy-agent": "*",
    "ignore": "*",
    "indent-string": "*",
    "ink": "*",
    "jsonc-parser": "*",
    "lodash-es": "*",
    "lru-cache": "*",
    "marked": "*",
    "p-map": "*",
    "picomatch": "*",
    "proper-lockfile": "*",
    "qrcode": "*",
    "react": "*",
    "react-reconciler": "*",
    "semver": "*",
    "shell-quote": "*",
    "signal-exit": "*",
    "stack-utils": "*",
    "strip-ansi": "*",
    "supports-hyperlinks": "*",
    "tree-kill": "*",
    "type-fest": "*",
    "undici": "*",
    "usehooks-ts": "*",
    "vscode-jsonrpc": "*",
    "vscode-languageserver-protocol": "*",
    "vscode-languageserver-types": "*",
    "wrap-ansi": "*",
    "ws": "*",
    "xss": "*",
    "zod": "*"
  }
}
EOF

RUN cd /opt/claude-nexity && bun install --ignore-scripts

# Stub private Anthropic packages that aren't on npm
# They're only used in feature-flagged paths but bun resolves them at load time
# Stub TungstenTool — statically imported in tools.ts but missing from repo
RUN mkdir -p /opt/claude-nexity/tools/TungstenTool && \
    printf 'export const TungstenTool = {};\n' \
      > /opt/claude-nexity/tools/TungstenTool/TungstenTool.js

RUN for pkg in \
      "@ant/claude-for-chrome-mcp" \
      "@ant/computer-use-input" \
      "@ant/computer-use-mcp" \
      "@ant/computer-use-swift" \
      "@anthropic-ai/claude-agent-sdk" \
      "@anthropic-ai/mcpb" \
      "@anthropic-ai/sandbox-runtime"; do \
    dir="/opt/claude-nexity/node_modules/$pkg"; \
    mkdir -p "$dir"; \
    echo "{\"name\":\"$pkg\",\"version\":\"0.0.1\",\"main\":\"index.js\"}" > "$dir/package.json"; \
    echo "module.exports={};" > "$dir/index.js"; \
  done

RUN printf '#!/bin/bash\nexec /usr/local/bin/bun run /opt/claude-nexity/entrypoints/cli.tsx "$@"\n' \
    > /usr/local/bin/claude && chmod +x /usr/local/bin/claude
