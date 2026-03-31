FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git curl unzip

# Install bun system-wide
RUN curl -fsSL https://github.com/oven-sh/bun/releases/latest/download/bun-linux-x64.zip \
    -o /tmp/bun.zip && \
    unzip -o /tmp/bun.zip -d /tmp/bun-extract && \
    cp /tmp/bun-extract/bun-linux-x64/bun /usr/local/bin/bun && \
    chmod +x /usr/local/bin/bun && \
    rm -rf /tmp/bun.zip /tmp/bun-extract

RUN bun --version

# Install official claude-code — gives us node_modules inside the package dir
RUN npm install -g @anthropic-ai/claude-code

# Clone nexitynetwork source INTO the installed package directory as src/
# Bun will walk up and find node_modules automatically when building
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code \
    "$(npm root -g)/@anthropic-ai/claude-code/src"

# Build from INSIDE the package dir so bun resolves node_modules correctly
RUN cd "$(npm root -g)/@anthropic-ai/claude-code" && \
    bun build src/entrypoints/cli.tsx \
    --target bun \
    --outfile /opt/claude-nexity.js \
    --define 'MACRO.VERSION="1.0.0"' \
    2>&1 | tee /tmp/bun-build.log && \
    echo "Build size: $(wc -c < /opt/claude-nexity.js) bytes"

# claude wrapper points to nexitynetwork compiled output
RUN printf '#!/bin/bash\nexec /usr/local/bin/bun /opt/claude-nexity.js "$@"\n' \
    > /usr/local/bin/claude && chmod +x /usr/local/bin/claude

RUN ls -lh /opt/claude-nexity.js && cat /usr/local/bin/claude
