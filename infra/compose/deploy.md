# Deploy stack

`deploy.yml` runs the platform from the published images: Postgres, NATS, a one-shot `provision`, one `migrate-*` job per service, auth, notify, profile, groups, matcher, meet, scheduler, realtime, coturn, web and Traefik. Mailpit runs only with `--profile dev-mail`.

## Start

The host needs the repo's `infra/` files next to the compose file: `compose/`, `nats/nats.conf`, `nats/provision.ts`, `nats/passwords.ts`, `postgres/init/` and `traefik/deploy.*.yml` are bind-mounted from there.

```
infra/compose/gen-env.sh
mkdir -p infra/.data/deploy/postgres infra/.data/deploy/nats infra/.data/deploy/mailpit
TAG=<image tag> docker compose -f infra/compose/deploy.yml up -d --wait
```

Images are `ghcr.io/taut0logy/serenite-<auth|notify|profile|groups|matcher|meet|scheduler|realtime|web>:<TAG>` (`sha-<short>`, `latest`, `X.Y.Z`). Build them locally with `infra/docker/service.Dockerfile` (`--build-arg SERVICE=auth INTERNAL_PORT=4011`, notify 4021, profile 4031, groups 4041, matcher 4051, meet 4061, scheduler 4081, realtime 4071) and `infra/docker/web.Dockerfile`, tagged with the same names. With Podman add `--format docker` so the image keeps its HEALTHCHECK.

Order: Postgres and NATS up, `provision` creates streams and consumers, each `migrate-*` runs `prisma migrate deploy` (the service image started with `MIGRATE_ONLY=1`), then services start, then Traefik. Services wait for `service_completed_successfully` of their jobs and report ready on `/readyz`.

## Env files

`gen-env.sh` copies each `.env.<name>.example` to `.env.<name>` and fills every secret with a fresh random value (it refuses to overwrite an existing file). By hand: the examples ship every secret empty or as a `<NAME>` token, and auth refuses to start with an empty, short (under 32 characters) or `change-me` signing or HMAC secret or a key that is not 32 bytes of base64.

| Variable                                                                         | File                                           | Value                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`, `PG_<SERVICE>_PASSWORD`                                     | `.env.postgres`                                | `openssl rand -hex 24`; the service password must match the password in that service's `DATABASE_URL`                                                                                                                                       |
| `NATS_ADMIN_PASSWORD`, `NATS_<SERVICE>_PASSWORD`                                 | `.env.nats`                                    | `openssl rand -hex 24`; must match `NATS_PASSWORD` in that service's env file                                                                                                                                                               |
| `BETTER_AUTH_SECRET`                                                             | `.env.auth`                                    | `openssl rand -base64 32` or longer                                                                                                                                                                                                         |
| `ALTCHA_HMAC_KEY`                                                                | `.env.auth`                                    | `openssl rand -base64 32` or longer                                                                                                                                                                                                         |
| `KEY_ENCRYPTION_KEY`                                                             | `.env.auth`                                    | `openssl rand -base64 32` (exactly 32 bytes); wraps managed vault keys, losing it makes every managed vault unreadable                                                                                                                      |
| `KEY_ENCRYPTION_KEY_ID`                                                          | `.env.auth`                                    | label for that key; do not change until a keyring exists, a new id makes existing managed vaults unreadable                                                                                                                                 |
| `WEB_ORIGIN`                                                                     | `.env.auth`                                    | public origin users reach through Traefik; base of emailed links and checked origin                                                                                                                                                         |
| `SMTP_URL`, `MAIL_FROM`                                                          | `.env.notify`                                  | the real relay in production, `smtp://mailpit:1025` with `--profile dev-mail`                                                                                                                                                               |
| `DEV_ORIGIN`                                                                     | `.env.notify`                                  | lets notify email links over plain http for exactly this origin; set it only for local and CI stacks, leave it unset in production where `WEB_ORIGIN` is https                                                                              |
| `PUBLIC_ORIGIN`                                                                  | `.env.notify`                                  | origin of the links in notifications (the public https origin in production)                                                                                                                                                                |
| `NOTIFY_VAPID_PRIVATE_KEY`, `NOTIFY_VAPID_SUBJECT`                               | `.env.notify`                                  | base64 of a P-256 PEM key (`openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 \| base64 -w0`, made by `gen-env.sh`) and a `mailto:`or`https:` contact; production refuses an empty key                                         |
| `NOTIFY_PUSH_HOSTS`                                                              | `.env.notify`                                  | push provider host allow list; the only egress control for web push                                                                                                                                                                         |
| `SCHEDULER_DAILY_AT`                                                             | `.env.scheduler`                               | `HH:MM` in UTC when the daily ticks fire (default `03:00`)                                                                                                                                                                                  |
| `AUTH_JWKS_URL`                                                                  | `.env.profile`, `.env.notify`, `.env.realtime` | auth's JWKS (`http://auth:4010/v1/auth/jwks`); profile verifies access tokens against it                                                                                                                                                    |
| `GROUPS_JWKS_URL`                                                                | `.env.profile`                                 | groups' public keys (`http://groups:4041/.well-known/jwks.json`); profile verifies groups' service tokens with it                                                                                                                           |
| `GROUPS_SIGNING_KEY`                                                             | `.env.groups`                                  | `openssl genpkey -algorithm ed25519 -outform DER \| base64 -w0`; signs join tokens and service tokens. Production refuses an empty key                                                                                                      |
| `PROFILE_INTERNAL_URL`                                                           | `.env.groups`                                  | profile's internal port (`http://profile:4031`), used for the eligibility snapshot                                                                                                                                                          |
| `REMATCH_*`, `GROUP_VIABILITY_FLOOR`, `FACILITATOR_GRACE_DAYS`, `RISK_HOLD_DAYS` | `.env.matcher`                                 | rematch tuning, shipped with the spec defaults                                                                                                                                                                                              |
| `CLASSIFIER_BASE_URL`, `_API_KEY`, `_MODEL`                                      | `.env.profile`                                 | OpenAI-compatible free-text classifier; all empty disables it (free text is always "unclear"), https required except loopback, `gen-env.sh` never fills them                                                                                |
| `AUTH_URL`                                                                       | `.env.web`                                     | internal URL of the auth public port, used for the server-side session check                                                                                                                                                                |
| OAuth ids and secrets                                                            | `.env.auth`                                    | optional                                                                                                                                                                                                                                    |
| `SOCIAL_PROVIDERS`                                                               | `.env.web`                                     | `google,github` subset to show as sign-in buttons, read at runtime; set it only for providers whose ids and secrets are in `.env.auth`. Linking to an existing account is off: a matching email gets a "sign in with your password" message |

State lives in `infra/.data/deploy/` (gitignored).

## Ports

Only Traefik publishes a port, `127.0.0.1:8081` by default (`EDGE_BIND` overrides, for example `0.0.0.0:80`). TLS is not terminated here; put a TLS proxy in front or extend the Traefik config. The auth public port 4010, the internal ports 4011, 4021, 4031, 4041, 4051, 4061, 4071 and 4081, meet's public port 4060, notify's public port 4020, realtime's public port 4070, web 3000, Postgres and NATS are reachable only on the compose network and must never be published. Traefik routes `/v1/auth*` to auth, `/v1/profile*` to profile, `/v1/groups*` to groups, `/v1/recommendations*` to matcher, `/v1/meet*` to meet, `/v1/notifications*` to notify, `GET /v1/rt` to realtime and everything else to web; scheduler has no router; internal ports are not routed.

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
| `/v1/groups/support*` (crisis support)       | none at edge   |       |
| everything else under `/v1/groups/*`         | 120 per minute | 60    |
| `/v1/recommendations*`                       | 60 per minute  | 30    |
| `GET /v1/meet/ws`                            | 60 per minute  | 30    |
| everything else under `/v1/meet/*`           | 60 per minute  | 30    |
| `/v1/notifications*`                         | 120 per minute | 60    |
| `GET /v1/rt`                                 | 30 per minute  | 20    |

Edge buckets are per connecting address. Behind a shared TLS proxy every user shares one bucket unless the proxy is listed in `trustedIPs` (with `ipStrategy.depth` on the limiters); size the limits for that or set both. Crisis support is deliberately not limited at the edge: groups limits messages per sender and thread (20 per minute) in the database, so other users cannot throttle a person in crisis.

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

## Upgrading to groups and matcher

Run these in order after merging the groups and matcher change.

1. `pnpm --filter @serenite/infra gen:nats` and commit `infra/nats/nats.conf` if it changed.
2. Stop and start NATS (`stop`, then `up`; never `restart`).
3. `pnpm --filter @serenite/infra nats:provision`, then remove the idle durable profile no longer feeds to groups: `nats consumer rm PROFILE groups-assessments` (groups never reads assessment scores).
4. Run `gen-env.sh` only on a new host; on an existing one copy `.env.groups.example` and `.env.matcher.example`, fill the `<NAME>` tokens from `.env.postgres` and `.env.nats`, and set `GROUPS_SIGNING_KEY`. Set `GROUPS_JWKS_URL` in `.env.profile`.
5. Start `migrate-groups` and `migrate-matcher`, then `groups`, `matcher`, and restart `profile` so it loads the new variable.
6. Once, for demo data: `pnpm --filter @serenite/groups seed` with groups' `DATABASE_URL` (it does nothing when groups exist).

## Scheduler ticks

The scheduler fires the occurrence and rematch ticks daily at `SCHEDULER_DAILY_AT`; no host cron is needed. Check `GET http://scheduler:4081/internal/jobs` on the compose network (for example `docker compose exec scheduler node -e "fetch('http://127.0.0.1:4081/internal/jobs').then(r=>r.text()).then(console.log)"`) and expect both ticks listed; an overdue tick means the scheduler is down or cannot publish.

## Upgrading to scheduler, realtime and notify inbox

1. `pnpm --filter @serenite/infra gen:nats` and commit `infra/nats/nats.conf` if it changed.
2. Stop and start NATS (`stop`, then `up`; never `restart`).
3. `pnpm --filter @serenite/infra nats:provision`, then remove the durable notify no longer uses: `nats consumer rm PROFILE notify-risk` as admin.
4. On an existing host copy `.env.scheduler.example` and `.env.realtime.example`, fill the `<NAME>` tokens from `.env.postgres` and `.env.nats`, and add `PUBLIC_ORIGIN` and the VAPID variables from `.env.notify.example` to `.env.notify` (generate the key with the command in the table above).
5. Start `migrate-scheduler` and `migrate-notify`, then `scheduler`, `realtime`, `notify`, and restart Traefik.

Rotating `NOTIFY_VAPID_PRIVATE_KEY` invalidates every push subscription: people must re-enable push in their settings. An allowed push host could still be DNS-rebound to an internal address, so the egress host allow list is the control: keep `NOTIFY_PUSH_HOSTS` to the provider hosts and block private ranges at the network edge.

## Granting roles

Facilitators and responders are roles in auth. An admin grants one through `POST /v1/auth/admin/set-role` with `{ "userId": "<id>", "role": "facilitator" }` (or `responder`), using the admin's session; auth publishes `roles.changed` and groups picks it up. The first admin is set in auth's database (`update "user" set role = 'admin' where email = ...`); that path publishes nothing, so the admin then signs in and grants `admin` to themselves through `set-role`, and signs in again (auth ends the sessions of the user whose role changed). Notify learns responders and admins only from these events: without them a support request alerts nobody, and notify logs `support opened with no staff` at error level.

After upgrading a host, grant again every existing responder and admin through `set-role`, because roles older than the AUTH stream's 720 hour window were never seen by notify.

## Dead-lettered groups and matcher messages

A message in `dlq.groups-*` or `dlq.matcher-*` means that service gave up on an event after its retries. Inspect it as above (`Serenite-Dlq-Reason` and `Serenite-Dlq-Detail`). Fix the cause (usually the service's database or a migration), then republish the body unchanged to its original subject with a fresh `Nats-Msg-Id` and purge the dead letter. A dead `dlq.groups-user-deleted` or `dlq.matcher-user-deleted` leaves that user's memberships, threads or projections in place until replayed, so replay those first.

## Meet and TURN

Meet carries video through mediasoup. Media does not go through Traefik: the host publishes UDP and TCP 40000-40003 (meet's RTC ports) and coturn publishes 3478 (UDP and TCP) and UDP 49160-49200. Open exactly those in the firewall, and set `MEET_ANNOUNCED_ADDRESS` in `.env.meet` and the host in `MEET_TURN_URLS` to the public IP. `gen-env.sh` writes the same `MEET_TURN_SECRET` into `.env.meet` and `.env.coturn`; meet mints short-lived TURN credentials from it. Meet refuses to start in production without `MEET_SESSION_SECRET`, `MEET_TURN_SECRET` and an announced address. If 40000-40003 are taken on the host, export `MEET_RTC_PORTS` (for example `40100-40103`) before `compose up` and set `MEET_RTC_PORT_BASE` in `.env.meet` to its first port; both must match.

The socket `GET /v1/meet/ws` is limited per connecting address by `rl-meet-ws` and at most 10 sockets at once by `meet-ws-inflight`; meet has no trusted client IP of its own, so keep `trustedIPs` correct (see Client IP).

For local TURN in dev: copy `.env.coturn.example` to `.env.coturn`, set one secret in it and in meet's `.env`, then `podman compose -f infra/compose/dev.yml --profile turn up -d coturn`.

## Upgrading to meet

1. `pnpm --filter @serenite/infra gen:nats` and commit `infra/nats/nats.conf` if it changed.
2. Stop and start NATS (`stop`, then `up`; never `restart`).
3. `pnpm --filter @serenite/infra nats:provision`.
4. On an existing host copy `.env.meet.example` and `.env.coturn.example`, fill the `<NAME>` tokens from `.env.postgres` and `.env.nats`, generate both secrets with `openssl rand -base64 32` (the TURN secret identical in both files), set the public IP.
5. Start `migrate-meet`, then `meet` and `coturn`, and restart Traefik.

## Dead-lettered meet messages

A message in `dlq.meet-*` (member-left, support-opened, user-deleted) or `dlq.groups-meeting-*` (meeting-started, meeting-ended, attendance) means that consumer gave up after its retries. Inspect and replay as for groups and matcher. A dead `dlq.meet-user-deleted` leaves that user's attendance rows until replayed; a dead `dlq.groups-meeting-ended` leaves the occurrence shown as live.

## Dead-lettered scheduler and notify messages

A message in `dlq.scheduler-*` or `dlq.notify-*` means that consumer gave up after its retries. Inspect and replay as for groups and matcher. A dead `dlq.groups-occurrence-tick` or `dlq.matcher-rematch-tick` leaves that tick undone until replayed.

## Meet stats

`GET http://meet:4061/internal/stats` on the compose network (for example `docker compose exec meet node -e "fetch('http://127.0.0.1:4061/internal/stats').then(r=>r.text()).then(console.log)"`) returns `workers` (alive mediasoup workers; fewer than `MEET_WORKERS` means one died), `rooms`, `egressBytes` and `cpuMicros` (cumulative). It is never routed by Traefik.
