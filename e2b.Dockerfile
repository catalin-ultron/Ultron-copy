FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git curl unzip

# Install Bun
RUN curl -fsSL https://bun.sh/install | bash
ENV PATH="/root/.bun/bin:$PATH"

# Clone nexitynetwork/claude-code (full source with remote/, server/, bridge/ additions)
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code

# Install dependencies for nexitynetwork source using Bun
RUN cd /opt/claude-code && bun install 2>/dev/null || true

# Symlink bun to /usr/local/bin so it's in PATH for all users/shells at runtime
RUN ln -sf /root/.bun/bin/bun /usr/local/bin/bun

# Create claude wrapper using absolute path to bun
RUN printf '#!/bin/bash\nexec /root/.bun/bin/bun run /opt/claude-code/entrypoints/cli.tsx "$@"\n' > /usr/local/bin/claude && chmod +x /usr/local/bin/claude
