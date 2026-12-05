# Multi-stage Dockerfile for NAMI (Node 22 + pnpm)
FROM node:22-slim AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/economics/package.json packages/economics/
COPY packages/tereno-bridge/package.json packages/tereno-bridge/
COPY packages/core/package.json packages/core/
COPY packages/markets/package.json packages/markets/
COPY packages/social/package.json packages/social/
COPY packages/dashboard/package.json packages/dashboard/
COPY packages/cli/package.json packages/cli/

RUN pnpm install --frozen-lockfile

COPY packages ./packages
COPY assets ./assets

RUN pnpm run build && pnpm prune --prod

FROM node:22-slim AS runner
WORKDIR /app

RUN groupadd -r nami && useradd -r -g nami -m nami \
  && mkdir -p /data/.nami && chown -R nami:nami /data

ENV NODE_ENV=production
ENV NAMI_HOME=/data/.nami

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/economics/package.json ./packages/economics/
COPY --from=builder /app/packages/economics/dist ./packages/economics/dist
COPY --from=builder /app/packages/tereno-bridge/package.json ./packages/tereno-bridge/
COPY --from=builder /app/packages/tereno-bridge/dist ./packages/tereno-bridge/dist
COPY --from=builder /app/packages/core/package.json ./packages/core/
COPY --from=builder /app/packages/core/dist ./packages/core/dist
COPY --from=builder /app/packages/markets/package.json ./packages/markets/
COPY --from=builder /app/packages/markets/dist ./packages/markets/dist
COPY --from=builder /app/packages/social/package.json ./packages/social/
COPY --from=builder /app/packages/social/dist ./packages/social/dist
COPY --from=builder /app/packages/dashboard/package.json ./packages/dashboard/
COPY --from=builder /app/packages/dashboard/dist ./packages/dashboard/dist
COPY --from=builder /app/packages/cli/package.json ./packages/cli/
COPY --from=builder /app/packages/cli/dist ./packages/cli/dist
COPY --from=builder /app/assets ./assets

USER nami
EXPOSE 4242

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e 'fetch("http://127.0.0.1:4242/").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'

ENTRYPOINT ["node", "/app/packages/cli/dist/bin.js"]
CMD ["watch", "--interval", "60", "--port", "4242"]
