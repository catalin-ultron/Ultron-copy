FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git curl unzip

RUN curl -fsSL https://github.com/oven-sh/bun/releases/latest/download/bun-linux-x64.zip \
    -o /tmp/bun.zip && \
    unzip -o /tmp/bun.zip -d /tmp/bun-extract && \
    cp /tmp/bun-extract/bun-linux-x64/bun /usr/local/bin/bun && \
    chmod +x /usr/local/bin/bun && \
    rm -rf /tmp/bun.zip /tmp/bun-extract

RUN bun --version

RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-nexity

# src/* path alias: nexitynetwork imports use "src/x" to mean the repo root
RUN echo '{"compilerOptions":{"paths":{"src/*":["./*"]}}}' > /opt/claude-nexity/tsconfig.json

RUN printf '#!/bin/bash\nexec /usr/local/bin/bun run /opt/claude-nexity/entrypoints/cli.tsx "$@"\n' \
    > /usr/local/bin/claude && chmod +x /usr/local/bin/claude

RUN ls -lh /usr/local/bin/bun && cat /usr/local/bin/claude
