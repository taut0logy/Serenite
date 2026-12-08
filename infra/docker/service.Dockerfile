# syntax=docker/dockerfile:1
# docker build -f infra/docker/service.Dockerfile --build-arg SERVICE=auth --build-arg INTERNAL_PORT=4011 .
FROM node:22-trixie-slim AS base
ENV PNPM_HOME=/pnpm
RUN corepack enable
WORKDIR /repo

FROM base AS build
ARG SERVICE
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,target=/pnpm/store pnpm fetch
COPY . .
RUN --mount=type=cache,target=/pnpm/store pnpm install --offline --frozen-lockfile --filter "@serenite/${SERVICE}..."
RUN pnpm --filter "@serenite/${SERVICE}..." build
RUN npm_config_inject_workspace_packages=true pnpm --filter "@serenite/${SERVICE}" deploy --prod /out
# Optional peers of better-auth and prisma resolve to the web app's packages; no service loads them.
RUN rm -rf /out/src /out/tests /out/tsconfig*.json \
 && cd /out/node_modules/.pnpm \
 && rm -rf next@* @next+* @img+* @rolldown+* @playwright+* playwright* lightningcss* typescript@*

FROM node:22-trixie-slim
# the Prisma schema engine behind MIGRATE_ONLY needs libssl
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
ARG INTERNAL_PORT
ENV NODE_ENV=production INTERNAL_PORT=${INTERNAL_PORT}
WORKDIR /app
COPY --from=build /out ./
# the Prisma schema engine is written into its own package directory on first use
RUN find /app/node_modules/.pnpm -path '*/@prisma/engines' -prune -exec chown -R node:node {} +
COPY --chmod=755 infra/docker/entrypoint.sh /entrypoint.sh
USER node
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.INTERNAL_PORT}/healthz`).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
ENTRYPOINT ["/entrypoint.sh"]
CMD ["node", "--import", "@serenite/service-kit/telemetry", "dist/main.js"]
