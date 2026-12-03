FROM node:22-bookworm-slim

WORKDIR /opt/pi-syntax
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org
COPY run.mjs ./
COPY prompts/ ./prompts/
WORKDIR /app
RUN mkdir -p /app/output
