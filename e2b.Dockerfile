FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git

# Install official Claude Code CLI (provides the `claude` binary)
RUN npm install -g @anthropic-ai/claude-code

# Clone nexitynetwork source (full decompiled source + additions like remote/, server/, etc.)
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code
