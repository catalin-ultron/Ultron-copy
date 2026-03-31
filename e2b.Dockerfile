FROM e2bdev/code-interpreter:latest

USER root

RUN apt-get update -qq && apt-get install -y -qq git

RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code
WORKDIR /opt/claude-code
RUN npm install --silent
RUN npm run build
RUN npm link
