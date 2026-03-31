FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git curl unzip

# Install bun directly to /usr/local/bin — system-wide, no HOME dependency
RUN curl -fsSL https://github.com/oven-sh/bun/releases/latest/download/bun-linux-x64.zip \
    -o /tmp/bun.zip && \
    unzip -o /tmp/bun.zip -d /tmp/bun-extract && \
    cp /tmp/bun-extract/bun-linux-x64/bun /usr/local/bin/bun && \
    chmod +x /usr/local/bin/bun && \
    rm -rf /tmp/bun.zip /tmp/bun-extract

RUN bun --version

# Clone nexitynetwork/claude-code — no npm needed, all imports are local files
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code

# Build with MACRO.VERSION defined — this was the missing piece causing bun build to fail
RUN bun build /opt/claude-code/entrypoints/cli.tsx \
    --target bun \
    --outfile /opt/claude-nexity.js \
    --define 'MACRO.VERSION="1.0.0"' \
    2>&1 | tee /tmp/bun-build.log && \
    echo "Build size: $(wc -c < /opt/claude-nexity.js) bytes"

# Wrapper that calls the compiled nexitynetwork binary via bun
RUN printf '#!/bin/bash\nexec /usr/local/bin/bun /opt/claude-nexity.js "$@"\n' \
    > /usr/local/bin/claude && chmod +x /usr/local/bin/claude

RUN cat /usr/local/bin/claude && ls -la /opt/claude-nexity.js
