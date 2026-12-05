# Deploy stack

`deploy.yml` runs the platform from the published images: Postgres, NATS, a one-shot `provision`, one `migrate-*` job per service, auth, notify, web and Traefik. Mailpit runs only with `--profile dev-mail`.

## Start

```
for f in postgres nats auth notify web; do cp infra/compose/.env.$f.example infra/compose/.env.$f; done
TAG=<image tag> docker compose -f infra/compose/deploy.yml up -d --wait
```

Images are `ghcr.io/taut0logy/serenite-<auth|notify|web>:<TAG>` (`sha-<short>`, `latest`, `X.Y.Z`). Build them locally with `infra/docker/service.Dockerfile` (`--build-arg SERVICE=auth INTERNAL_PORT=4011`, notify 4021) and `infra/docker/web.Dockerfile`, tagged with the same names. With Podman add `--format docker` so the image keeps its HEALTHCHECK.

Order: Postgres and NATS up, `provision` creates streams and consumers, each `migrate-*` runs `prisma migrate deploy` (the service image started with `MIGRATE_ONLY=1`), then services start, then Traefik. Services wait for `service_completed_successfully` of their jobs and report ready on `/readyz`.

## Env files

Copy each `.env.<name>.example` to `.env.<name>`. Example values are public. Replace every secret before the stack is reachable from anywhere but the host.

| File            | Notes                                                                                                                                              |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.env.postgres` | superuser and per-service role passwords, read by the init script                                                                                  |
| `.env.nats`     | one password per NATS user; `NATS_URL` is used by `provision`                                                                                      |
| `.env.auth`     | `DATABASE_URL`, `NATS_*`, `WEB_ORIGIN`, `BETTER_AUTH_SECRET`, `ALTCHA_HMAC_KEY`, `KEY_ENCRYPTION_KEY`, `KEY_ENCRYPTION_KEY_ID`, optional OAuth ids |
| `.env.notify`   | `DATABASE_URL`, `NATS_*`, `SMTP_URL`, `MAIL_FROM`                                                                                                  |
| `.env.web`      | `AUTH_URL`, the internal URL of the auth public port, used for the server-side session check                                                       |

`KEY_ENCRYPTION_KEY` is 32 random bytes in base64 (`openssl rand -base64 32`). It wraps managed vault keys; losing it makes every managed vault unreadable. `KEY_ENCRYPTION_KEY_ID` labels the key and must not change until a keyring exists, since a new id makes existing managed vaults unreadable.

`WEB_ORIGIN` is the public origin users reach through Traefik. Auth builds emailed links and checks origins from it.

State lives in `infra/.data/deploy/` (gitignored).

## Ports

Only Traefik publishes a port, `127.0.0.1:8081` by default (`EDGE_BIND` overrides, for example `0.0.0.0:80`). TLS is not terminated here; put a TLS proxy in front or extend the Traefik config. The auth public port 4010, the internal ports 4011 and 4021, web 3000, Postgres and NATS are reachable only on the compose network and must never be published. Traefik routes `/v1/auth*` to auth and everything else to web; internal ports are not routed.

## Client IP

`deploy.traefik.yml` sets `forwardedHeaders.insecure: false` and an empty `trustedIPs`. No peer is trusted, so Traefik replaces any client `X-Forwarded-For` with the connecting address instead of appending to it. Auth reads that header for rate limits and IP checks. If a trusted proxy is put in front of Traefik, list only its addresses in `trustedIPs`.

## Rate limits and ALTCHA

Edge limits per client IP in `deploy.dynamic.yml`, on top of auth's own limits (sign-in 5 per minute, sign-up 3 per hour):

| Route                              | Average        | Burst |
| ---------------------------------- | -------------- | ----- |
| `GET /v1/auth/altcha*`             | 30 per minute  | 20    |
| `POST /v1/auth/sign-up/email`      | 10 per minute  | 10    |
| everything else under `/v1/auth/*` | 120 per minute | 60    |

The edge cannot see whether an ALTCHA proof failed, so the sign-up limit covers failed and successful attempts alike.

ALTCHA difficulty is set in `src/services/auth/src/infrastructure/altcha.ts`: PBKDF2-SHA256 with cost 1000 and a secret counter drawn from 500 to 2000, about 1.25 million hash iterations on average, roughly one second in a browser. Challenges are single use and expire after 10 minutes. The edge limits, not the proof of work, bound a bot's rate; raise `cost` only if solving time on slow phones allows it.

## End-to-end tests

`pnpm --filter @serenite/web e2e` runs Playwright against `http://127.0.0.1:8081` with the stack started using `--profile dev-mail` (Mailpit at `127.0.0.1:8025`). The helpers clear auth's rate-limit table and adjust session rows with `docker exec` into `serenite-deploy-postgres-1`; set `CONTAINER_CLI=podman` for Podman. `PW_CHANNEL=msedge` uses an installed Edge instead of downloaded Chromium.
