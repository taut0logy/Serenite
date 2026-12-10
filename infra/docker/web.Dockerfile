# syntax=docker/dockerfile:1
# docker build -f infra/docker/web.Dockerfile .
# Build arg NEXT_PUBLIC_GRAFANA_URL is inlined at build time (empty hides the admin Grafana link).
# Runtime env: AUTH_URL is the internal base URL of the auth service for the server-side session check.
FROM node:22-trixie-slim AS base
ENV PNPM_HOME=/pnpm
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,target=/pnpm/store pnpm fetch
COPY . .
RUN --mount=type=cache,target=/pnpm/store pnpm install --offline --frozen-lockfile --filter "@serenite/web..."
ARG NEXT_PUBLIC_GRAFANA_URL=
ENV NEXT_PUBLIC_GRAFANA_URL=$NEXT_PUBLIC_GRAFANA_URL
RUN pnpm --filter "@serenite/web..." build

FROM node:22-trixie-slim
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build /repo/src/apps/web/.next/standalone ./
COPY --from=build /repo/src/apps/web/.next/static ./src/apps/web/.next/static
COPY --from=build /repo/src/apps/web/public ./src/apps/web/public
RUN mkdir -p src/apps/web/.next/cache && chown node:node src/apps/web/.next/cache
USER node
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "src/apps/web/server.js"]
