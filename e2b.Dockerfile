FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git curl unzip

# Install bun directly to /usr/local/bin — no HOME dependency, works for any user
RUN curl -fsSL https://github.com/oven-sh/bun/releases/latest/download/bun-linux-x64.zip \
    -o /tmp/bun.zip && \
    unzip -o /tmp/bun.zip -d /tmp/bun-extract && \
    cp /tmp/bun-extract/bun-linux-x64/bun /usr/local/bin/bun && \
    chmod +x /usr/local/bin/bun && \
    rm -rf /tmp/bun.zip /tmp/bun-extract

# Verify bun works
RUN bun --version

# Install official Claude Code — pulls all deps into global node_modules
RUN npm install -g @anthropic-ai/claude-code

# Clone nexitynetwork/claude-code (the source)
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code

# Symlink global node_modules into source so bun can resolve all imports
RUN ln -sf $(npm root -g) /opt/claude-code/node_modules

# Build nexitynetwork source — bun:bundle macros resolve at build time
RUN bun build /opt/claude-code/entrypoints/cli.tsx \
    --target bun \
    --outfile /opt/claude-nexity.js \
    2>&1 | tee /tmp/bun-build.log; \
    echo "Build exit: ${PIPESTATUS[0]}, size: $(wc -c < /opt/claude-nexity.js 2>/dev/null || echo 0) bytes"

# claude = nexitynetwork. If build failed, fall back to bun run on source.
RUN if [ -s /opt/claude-nexity.js ]; then \
      printf '#!/bin/bash\nexec /usr/local/bin/bun /opt/claude-nexity.js "$@"\n' > /usr/local/bin/claude; \
    else \
      echo "Build failed:" && cat /tmp/bun-build.log; \
      printf '#!/bin/bash\nexec /usr/local/bin/bun run /opt/claude-code/entrypoints/cli.tsx "$@"\n' > /usr/local/bin/claude; \
    fi && chmod +x /usr/local/bin/claude

# Verify claude wrapper exists
RUN cat /usr/local/bin/claude
