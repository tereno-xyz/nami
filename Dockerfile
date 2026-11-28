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

RUN pnpm run build

FROM node:22-slim AS runner
WORKDIR /app

RUN groupadd -r nami && useradd -r -g nami -m nami \
  && mkdir -p /data/.nami && chown -R nami:nami /data

ENV NODE_ENV=production
ENV NAMI_HOME=/data/.nami

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/assets ./assets

USER nami
EXPOSE 4242

ENTRYPOINT ["node", "/app/packages/cli/dist/bin.js"]
CMD ["watch", "--interval", "60", "--port", "4242"]
