FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git curl unzip

# Install Bun
RUN curl -fsSL https://bun.sh/install | bash

# Install official Claude Code — gets us working node_modules for dep resolution
RUN npm install -g @anthropic-ai/claude-code

# Clone nexitynetwork/claude-code
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code

# Build nexitynetwork source with bun.
# NODE_PATH makes global npm node_modules visible so imports resolve.
# Output goes to a separate file — never touches the official claude binary.
RUN NODE_PATH=/usr/local/lib/node_modules \
    /root/.bun/bin/bun build /opt/claude-code/entrypoints/cli.tsx \
    --target bun \
    --outfile /opt/claude-nexity.js \
    2>&1 | tee /tmp/bun-build.log; \
    echo "Build size: $(wc -c < /opt/claude-nexity.js 2>/dev/null || echo 0) bytes"

# Create the claude wrapper pointing to nexitynetwork build.
# If build produced nothing, fall back to bun run on the source directly.
RUN if [ -s /opt/claude-nexity.js ]; then \
      echo "Using compiled nexitynetwork binary"; \
      printf '#!/bin/bash\nexport NODE_PATH=/usr/local/lib/node_modules\nexec /root/.bun/bin/bun /opt/claude-nexity.js "$@"\n' > /usr/local/bin/claude; \
    else \
      echo "bun build produced no output — using bun run on source"; \
      cat /tmp/bun-build.log; \
      printf '#!/bin/bash\nexport NODE_PATH=/usr/local/lib/node_modules\nexec /root/.bun/bin/bun run /opt/claude-code/entrypoints/cli.tsx "$@"\n' > /usr/local/bin/claude; \
    fi && chmod +x /usr/local/bin/claude

# Symlink bun into PATH for runtime
RUN ln -sf /root/.bun/bin/bun /usr/local/bin/bun
