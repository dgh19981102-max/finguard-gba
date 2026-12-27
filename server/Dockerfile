# Multi-stage zero-egress FinGuard GBA Sidecar (REST Release Gate + MCP JSON-RPC 2.0)
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY src ./src
COPY server ./server
COPY tsconfig.json ./
RUN npm run build:sidecar

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8787
COPY --from=builder /app/server/dist/sidecar.mjs ./sidecar.mjs
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8787/health || exit 1
CMD ["node", "sidecar.mjs"]
