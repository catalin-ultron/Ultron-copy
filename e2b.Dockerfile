FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git curl unzip

# Install Bun
RUN curl -fsSL https://bun.sh/install | bash
ENV PATH="/root/.bun/bin:$PATH"

# Install official Claude Code via npm — gives us working node_modules with all deps
RUN npm install -g @anthropic-ai/claude-code

# Clone nexitynetwork/claude-code source (the juice)
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code

# Symlink node_modules from official install into nexitynetwork source
# so bun can resolve all imports (anthropic, etc.)
RUN ln -sf "$(npm root -g)/@anthropic-ai/claude-code/node_modules" /opt/claude-code/node_modules

# Build nexitynetwork source at Docker build time — resolves bun:bundle macros
RUN /root/.bun/bin/bun build /opt/claude-code/entrypoints/cli.tsx \
    --target bun \
    --outfile /usr/local/bin/claude \
    2>&1 && echo "nexitynetwork build OK" || echo "nexitynetwork build FAILED"

# Make it executable
RUN chmod +x /usr/local/bin/claude

# Symlink bun into global PATH for runtime use
RUN ln -sf /root/.bun/bin/bun /usr/local/bin/bun
