# Deploy stack

`deploy.yml` runs the platform from the published images: Postgres, NATS, a one-shot `provision`, one `migrate-*` job per service, auth, notify, profile, web and Traefik. Mailpit runs only with `--profile dev-mail`.

## Start

The host needs the repo's `infra/` files next to the compose file: `compose/`, `nats/nats.conf`, `nats/provision.ts`, `nats/passwords.ts`, `postgres/init/` and `traefik/deploy.*.yml` are bind-mounted from there.

```
infra/compose/gen-env.sh
mkdir -p infra/.data/deploy/postgres infra/.data/deploy/nats infra/.data/deploy/mailpit
TAG=<image tag> docker compose -f infra/compose/deploy.yml up -d --wait
```

Images are `ghcr.io/taut0logy/serenite-<auth|notify|profile|web>:<TAG>` (`sha-<short>`, `latest`, `X.Y.Z`). Build them locally with `infra/docker/service.Dockerfile` (`--build-arg SERVICE=auth INTERNAL_PORT=4011`, notify 4021, profile 4031) and `infra/docker/web.Dockerfile`, tagged with the same names. With Podman add `--format docker` so the image keeps its HEALTHCHECK.

Order: Postgres and NATS up, `provision` creates streams and consumers, each `migrate-*` runs `prisma migrate deploy` (the service image started with `MIGRATE_ONLY=1`), then services start, then Traefik. Services wait for `service_completed_successfully` of their jobs and report ready on `/readyz`.

## Env files

`gen-env.sh` copies each `.env.<name>.example` to `.env.<name>` and fills every secret with a fresh random value (it refuses to overwrite an existing file). By hand: the examples ship every secret empty or as a `<NAME>` token, and auth refuses to start with an empty, short (under 32 characters) or `change-me` signing or HMAC secret or a key that is not 32 bytes of base64.

| Variable                                         | File            | Value                                                                                                                                                          |
| ------------------------------------------------ | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`, `PG_<SERVICE>_PASSWORD`     | `.env.postgres` | `openssl rand -hex 24`; the service password must match the password in that service's `DATABASE_URL`                                                          |
| `NATS_ADMIN_PASSWORD`, `NATS_<SERVICE>_PASSWORD` | `.env.nats`     | `openssl rand -hex 24`; must match `NATS_PASSWORD` in that service's env file                                                                                  |
| `BETTER_AUTH_SECRET`                             | `.env.auth`     | `openssl rand -base64 32` or longer                                                                                                                            |
| `ALTCHA_HMAC_KEY`                                | `.env.auth`     | `openssl rand -base64 32` or longer                                                                                                                            |
| `KEY_ENCRYPTION_KEY`                             | `.env.auth`     | `openssl rand -base64 32` (exactly 32 bytes); wraps managed vault keys, losing it makes every managed vault unreadable                                         |
| `KEY_ENCRYPTION_KEY_ID`                          | `.env.auth`     | label for that key; do not change until a keyring exists, a new id makes existing managed vaults unreadable                                                    |
| `WEB_ORIGIN`                                     | `.env.auth`     | public origin users reach through Traefik; base of emailed links and checked origin                                                                            |
| `SMTP_URL`, `MAIL_FROM`                          | `.env.notify`   | the real relay in production, `smtp://mailpit:1025` with `--profile dev-mail`                                                                                  |
| `DEV_ORIGIN`                                     | `.env.notify`   | lets notify email links over plain http for exactly this origin; set it only for local and CI stacks, leave it unset in production where `WEB_ORIGIN` is https |
| `AUTH_JWKS_URL`                                  | `.env.profile`  | auth's JWKS (`http://auth:4010/v1/auth/jwks`); profile verifies access tokens against it                                                                       |
| `GROUPS_JWKS_URL`                                | `.env.profile`  | leave empty until groups publishes keys (M3); every internal profile call is 401 meanwhile                                                                     |
| `CLASSIFIER_BASE_URL`, `_API_KEY`, `_MODEL`      | `.env.profile`  | OpenAI-compatible free-text classifier; all empty disables it (free text is always "unclear"), https required except loopback, `gen-env.sh` never fills them   |
| `AUTH_URL`                                       | `.env.web`      | internal URL of the auth public port, used for the server-side session check                                                                                   |
| OAuth ids and secrets                            | `.env.auth`     | optional                                                                                                                                                       |
| `SOCIAL_PROVIDERS`                               | `.env.web`      | `google,github` subset to show as sign-in buttons, read at runtime; set it only for providers whose ids and secrets are in `.env.auth`. Linking to an existing account is off: a matching email gets a "sign in with your password" message |

State lives in `infra/.data/deploy/` (gitignored).

## Ports

Only Traefik publishes a port, `127.0.0.1:8081` by default (`EDGE_BIND` overrides, for example `0.0.0.0:80`). TLS is not terminated here; put a TLS proxy in front or extend the Traefik config. The auth public port 4010, the internal ports 4011 and 4021, web 3000, Postgres and NATS are reachable only on the compose network and must never be published. Traefik routes `/v1/auth*` to auth, `/v1/profile*` to profile and everything else to web; internal ports are not routed.

## Client IP

`deploy.traefik.yml` sets `forwardedHeaders.insecure: false` and an empty `trustedIPs`. No peer is trusted, so Traefik replaces any client `X-Forwarded-For` with the connecting address instead of appending to it. Auth reads that header for rate limits and IP checks. If a trusted proxy is put in front of Traefik, list only its addresses in `trustedIPs`.

## Rate limits and ALTCHA

Edge limits per client IP in `deploy.dynamic.yml`, on top of auth's own limits (sign-in 5 per minute, sign-up 3 per hour):

| Route                                        | Average        | Burst |
| -------------------------------------------- | -------------- | ----- |
| `GET /v1/auth/altcha*`                       | 30 per minute  | 20    |
| `POST /v1/auth/sign-up/email`                | 10 per minute  | 10    |
| everything else under `/v1/auth/*`           | 120 per minute | 60    |
| `POST /v1/profile/classify`                  | 10 per minute  | 10    |
| `POST /v1/profile/calibration/contributions` | 5 per minute   | 5     |
| everything else under `/v1/profile/*`        | 120 per minute | 60    |

The edge cannot see whether an ALTCHA proof failed, so the sign-up limit covers failed and successful attempts alike.

ALTCHA difficulty is set in `src/services/auth/src/infrastructure/altcha.ts`: PBKDF2-SHA256 with cost 1000 and a secret counter drawn from 500 to 2000, about 1.25 million hash iterations on average, roughly one second in a browser. Challenges are single use and expire after 10 minutes. The edge limits, not the proof of work, bound a bot's rate; raise `cost` only if solving time on slow phones allows it.

## End-to-end tests

`pnpm --filter @serenite/web e2e` runs Playwright against `http://127.0.0.1:8081` with the stack started using `--profile dev-mail` (Mailpit at `127.0.0.1:8025`). The helpers clear auth's rate-limit table and adjust session rows with `docker exec` into `serenite-deploy-postgres-1`; set `CONTAINER_CLI=podman` for Podman. `PW_CHANNEL=msedge` uses an installed Edge instead of downloaded Chromium.

## Upgrading to profile

Run these in order after merging the profile change; the NATS config and the consumers it needs must exist before profile starts.

1. `pnpm --filter @serenite/infra gen:nats` and commit `infra/nats/nats.conf` if it changed.
2. Stop and start NATS (`stop`, then `up`; never `restart`) so it loads the new config.
3. `pnpm --filter @serenite/infra nats:provision` (the `provision` job does this on `up`). Provision before profile restarts: profile fails to start when its `profile-user-deleted` durable is missing.
4. Start `migrate-profile`, then `profile`.

The `band_enum` migration (`20261205030000`) converts `assessment.overall_severity` to an enum and has no down path. Restore from backup to go back; do not edit it after it has run.

## Dead-lettered user deletion

A message in `dlq.profile-user-deleted` means profile could not purge a deleted account after its retries, so that user's assessments, draft and consent remain. Inspect it with the NATS admin credentials (`nats stream view DLQ`); the `Serenite-Dlq-Reason` and `Serenite-Dlq-Detail` headers say why, and the body is the original `auth.user.deleted.v1` envelope. Fix the cause (usually profile's database or a migration), then republish the body unchanged to `auth.user.deleted.v1` with a fresh `Nats-Msg-Id`. Other consumers skip it (they dedupe on the envelope id); profile's failed attempt rolled back, so it purges now. Check `profile.user.purged.v1` was emitted for that user id and that `assessment` has no rows for it, then purge the dead letter from `DLQ`.
