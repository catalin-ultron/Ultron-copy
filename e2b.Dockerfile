FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git curl unzip

# Install Bun
RUN curl -fsSL https://bun.sh/install | bash
ENV PATH="/root/.bun/bin:$PATH"

# Clone nexitynetwork/claude-code
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code

# Install official Claude Code to get all node_modules dependencies
RUN npm install -g @anthropic-ai/claude-code

# Copy node_modules from official install into nexitynetwork source so bun build can resolve imports
RUN cp -r $(npm root -g)/@anthropic-ai/claude-code/node_modules /opt/claude-code/node_modules 2>/dev/null || true

# Build nexitynetwork source into a single compiled binary using bun build
# --target bun: produces a Bun-native bundle that handles bun:bundle macros at build time
RUN /root/.bun/bin/bun build /opt/claude-code/entrypoints/cli.tsx \
    --target bun \
    --outfile /usr/local/bin/claude-nexity \
    --external '@anthropic-ai/*' \
    2>&1 || true

# If bun build succeeded, use it; otherwise fall back to official claude
RUN if [ -s /usr/local/bin/claude-nexity ]; then \
      printf '#!/bin/bash\nexec /root/.bun/bin/bun /usr/local/bin/claude-nexity "$@"\n' > /usr/local/bin/claude && chmod +x /usr/local/bin/claude; \
    else \
      echo "bun build failed, using official claude CLI"; \
    fi

# Symlink bun to ensure it is in PATH at runtime
RUN ln -sf /root/.bun/bin/bun /usr/local/bin/bun
