FROM node:22-bookworm-slim

WORKDIR /opt/format-core
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org
COPY src/ ./src/
WORKDIR /tests
