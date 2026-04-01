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
    "fflate": "*",
    "sharp": "*",
    "yaml": "*",
    "xss": "*",
    "zod": "*"
  }
}
EOF

RUN cd /opt/claude-nexity && bun install --ignore-scripts

# Stub missing files that exist locally but aren't committed to the repo
RUN cd /opt/claude-nexity && for f in \
      types/connectorText.ts \
      types/fileSuggestion.ts \
      types/message.ts \
      types/messageQueueTypes.ts \
      types/notebook.ts \
      types/statusLine.ts \
      types/tools.ts \
      types/utils.ts \
      assistant/sessionDiscovery.ts \
      cli/transports/Transport.ts \
      commands/ant-trace/index.ts \
      commands/autofix-pr/index.ts \
      commands/backfill-sessions/index.ts \
      commands/break-cache/index.ts \
      commands/bughunter/index.ts \
      commands/clear/clear/caches.ts \
      commands/clear/clear/conversation.ts \
      commands/ctx_viz/index.ts \
      commands/debug-tool-call/index.ts \
      commands/env/index.ts \
      commands/good-claude/index.ts \
      commands/install-github-app/types.ts \
      commands/issue/index.ts \
      commands/mock-limits/index.ts \
      commands/oauth-refresh/index.ts \
      commands/onboarding/index.ts \
      commands/perf-issue/index.ts \
      commands/plugin/types.ts \
      commands/plugin/unifiedTypes.ts \
      commands/reset-limits/index.ts \
      commands/share/index.ts \
      commands/summary/index.ts \
      commands/teleport/index.ts \
      components/FeedbackSurvey/utils.ts \
      components/Spinner/types.ts \
      components/agents/new-agent-creation/types.ts \
      components/mcp/types.ts \
      components/ui/option.ts \
      components/wizard/types.ts \
      constants/querySource.ts \
      entrypoints/sdk/controlTypes.ts \
      entrypoints/sdk/coreTypes.generated.ts \
      entrypoints/sdk/runtimeTypes.ts \
      entrypoints/sdk/sdkUtilityTypes.ts \
      entrypoints/sdk/settingsTypes.generated.ts \
      entrypoints/sdk/toolTypes.ts \
      ink/cursor.ts \
      ink/events/paste-event.ts \
      ink/events/resize-event.ts \
      keybindings/types.ts \
      oauth/types.ts \
      query/transitions.ts \
      services/lsp/types.ts \
      services/oauth/types.ts \
      services/skillSearch/signals.ts \
      services/tips/types.ts \
      ssh/SSHSessionManager.ts \
      ssh/createSSHSession.ts \
      tasks/LocalWorkflowTask/LocalWorkflowTask.ts \
      tasks/MonitorMcpTask/MonitorMcpTask.ts \
      tools/TungstenTool/TungstenTool.ts \
      tools/TungstenTool/TungstenLiveMonitor.ts \
      tools/WorkflowTool/constants.ts \
      ui/option.ts \
      utils/filePersistence/types.ts \
      utils/secureStorage/types.ts \
      wizard/types.ts \
      ink/global.d.ts \
      ink/devtools.ts \
      services/contextCollapse/index.ts \
      services/compact/snipCompact.ts \
      services/compact/cachedMicrocompact.ts; \
    do \
      mkdir -p "$(dirname "$f")"; \
      [ -f "$f" ] || printf 'export {};\n' > "$f"; \
    done

# Stub missing text/asset files
RUN mkdir -p /opt/claude-nexity/utils/ultraplan && \
    touch /opt/claude-nexity/utils/ultraplan/prompt.txt

# Stub native addons that can't be installed on Linux
RUN for pkg in modifiers-napi color-diff-napi; do \
      dir="/opt/claude-nexity/node_modules/$pkg"; \
      mkdir -p "$dir"; \
      echo "{\"name\":\"$pkg\",\"version\":\"0.0.1\",\"main\":\"index.js\"}" > "$dir/package.json"; \
      echo "module.exports={};" > "$dir/index.js"; \
    done

# Stub jsx and generated files with different extensions
RUN cd /opt/claude-nexity && \
    mkdir -p services/remoteManagedSettings && \
    printf 'export {};\n' > services/remoteManagedSettings/securityCheck.jsx && \
    mkdir -p skills/bundled/claude-api/csharp skills/bundled/claude-api/curl \
      skills/bundled/claude-api/go skills/bundled/claude-api/java \
      skills/bundled/claude-api/php skills/bundled/claude-api/ruby \
      skills/bundled/claude-api/shared \
      skills/bundled/claude-api/python/agent-sdk \
      skills/bundled/claude-api/python/claude-api \
      skills/bundled/claude-api/typescript/agent-sdk \
      skills/bundled/claude-api/typescript/claude-api \
      skills/bundled/verify/examples && \
    for f in \
      skills/bundled/claude-api/SKILL.md \
      skills/bundled/claude-api/csharp/claude-api.md \
      skills/bundled/claude-api/curl/examples.md \
      skills/bundled/claude-api/go/claude-api.md \
      skills/bundled/claude-api/java/claude-api.md \
      skills/bundled/claude-api/php/claude-api.md \
      skills/bundled/claude-api/ruby/claude-api.md \
      skills/bundled/claude-api/shared/error-codes.md \
      skills/bundled/claude-api/shared/live-sources.md \
      skills/bundled/claude-api/shared/models.md \
      skills/bundled/claude-api/shared/prompt-caching.md \
      skills/bundled/claude-api/shared/tool-use-concepts.md \
      skills/bundled/claude-api/python/agent-sdk/README.md \
      skills/bundled/claude-api/python/agent-sdk/patterns.md \
      skills/bundled/claude-api/python/claude-api/README.md \
      skills/bundled/claude-api/python/claude-api/batches.md \
      skills/bundled/claude-api/python/claude-api/files-api.md \
      skills/bundled/claude-api/python/claude-api/streaming.md \
      skills/bundled/claude-api/python/claude-api/tool-use.md \
      skills/bundled/claude-api/typescript/agent-sdk/README.md \
      skills/bundled/claude-api/typescript/agent-sdk/patterns.md \
      skills/bundled/claude-api/typescript/claude-api/README.md \
      skills/bundled/claude-api/typescript/claude-api/batches.md \
      skills/bundled/claude-api/typescript/claude-api/files-api.md \
      skills/bundled/claude-api/typescript/claude-api/streaming.md \
      skills/bundled/claude-api/typescript/claude-api/tool-use.md \
      skills/bundled/verify/SKILL.md \
      skills/bundled/verify/examples/cli.md \
      skills/bundled/verify/examples/server.md; \
    do \
      [ -f "$f" ] || touch "$f"; \
    done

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

# Build a self-contained bundle (same as shou@dev's cli.js)
RUN cd /opt/claude-nexity && \
    bun build entrypoints/cli.tsx \
      --outfile cli.js \
      --target node \
      --external modifiers-napi \
      --external color-diff-napi \
      --external "@opentelemetry/exporter-logs-otlp-proto" \
      --external "@opentelemetry/exporter-trace-otlp-grpc" \
      --external "@opentelemetry/exporter-trace-otlp-http" \
      --external "@opentelemetry/exporter-trace-otlp-proto" \
      --external "@opentelemetry/exporter-logs-otlp-http" \
    2>&1 | tail -20

RUN printf '#!/bin/bash\nexec /usr/local/bin/bun /opt/claude-nexity/cli.js "$@"\n' \
    > /usr/local/bin/claude && chmod +x /usr/local/bin/claude
