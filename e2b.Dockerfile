FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git curl unzip

# Install Bun
RUN curl -fsSL https://bun.sh/install | bash

# Install official Claude Code — pulls in all dependencies to global node_modules
RUN npm install -g @anthropic-ai/claude-code

# Clone nexitynetwork/claude-code (the source)
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code

# Symlink the ENTIRE global node_modules into the source directory
# so bun can resolve every import when building
RUN ln -sf $(npm root -g) /opt/claude-code/node_modules

# Build the source — bun:bundle macros resolve at build time
RUN /root/.bun/bin/bun build /opt/claude-code/entrypoints/cli.tsx \
    --target bun \
    --outfile /opt/claude-nexity.js \
    2>&1 | tee /tmp/bun-build.log && \
    echo "Build size: $(wc -c < /opt/claude-nexity.js) bytes"

# claude = nexitynetwork compiled binary, run via bun
RUN printf '#!/bin/bash\nexec /root/.bun/bin/bun /opt/claude-nexity.js "$@"\n' \
    > /usr/local/bin/claude && chmod +x /usr/local/bin/claude

RUN ln -sf /root/.bun/bin/bun /usr/local/bin/bun
