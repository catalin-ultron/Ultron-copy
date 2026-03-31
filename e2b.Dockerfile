FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git

RUN npm install -g @anthropic-ai/claude-code
