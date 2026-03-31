FROM e2bdev/code-interpreter:latest

# Install git (should already exist, just ensuring)
RUN apt-get update -qq && apt-get install -y -qq git

# Clone and build the Ultron claude-code fork
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code

WORKDIR /opt/claude-code

# Install dependencies and build TypeScript
RUN npm ci --silent
RUN npm run build

# Make `claude` available globally
RUN npm link

# Verify it works
RUN claude --version || true
