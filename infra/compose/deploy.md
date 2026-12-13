# Deploy stack

`deploy.yml` runs the platform from the published images: Postgres, NATS, a one-shot `provision`, one `migrate-*` job per service, auth, notify, profile, groups, matcher, meet, scheduler, analytics, diary, assistant, realtime, coturn, web and Traefik. Mailpit runs only with `--profile dev-mail`.

## Start

The host needs the repo's `infra/` files next to the compose file: `compose/`, `nats/nats.conf`, `nats/provision.ts`, `nats/passwords.ts`, `postgres/init/` and `traefik/deploy.*.yml` are bind-mounted from there.

```
infra/compose/gen-env.sh
mkdir -p infra/.data/deploy/postgres infra/.data/deploy/nats infra/.data/deploy/mailpit
TAG=<image tag> docker compose -f infra/compose/deploy.yml up -d --wait
```

Images are `ghcr.io/taut0logy/serenite-<auth|notify|profile|groups|matcher|meet|scheduler|analytics|diary|assistant|realtime|web>:<TAG>` (`sha-<short>`, `latest`, `X.Y.Z`). Build them locally with `infra/docker/service.Dockerfile` (`--build-arg SERVICE=auth INTERNAL_PORT=4011`, notify 4021, profile 4031, groups 4041, matcher 4051, meet 4061, scheduler 4081, analytics 4091, realtime 4071) and `infra/docker/python.Dockerfile` for diary and assistant (`SERVICE=diary INTERNAL_PORT=4101`, `SERVICE=assistant INTERNAL_PORT=4111`), and `infra/docker/web.Dockerfile` (optional `--build-arg NEXT_PUBLIC_GRAFANA_URL=<url>` shows the Grafana link on the admin overview; it is inlined at build time, empty hides it), tagged with the same names. With Podman add `--format docker` so the image keeps its HEALTHCHECK.

Order: Postgres and NATS up, `provision` creates streams and consumers, each `migrate-*` runs `prisma migrate deploy` (the service image started with `MIGRATE_ONLY=1`), then services start, then Traefik. Services wait for `service_completed_successfully` of their jobs and report ready on `/readyz`.

## Env files

`gen-env.sh` copies each `.env.<name>.example` to `.env.<name>` and fills every secret with a fresh random value (it refuses to overwrite an existing file). By hand: the examples ship every secret empty or as a `<NAME>` token, and auth refuses to start with an empty, short (under 32 characters) or `change-me` signing or HMAC secret or a key that is not 32 bytes of base64.

| Variable                                                                               | File                                                             | Value                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`, `PG_<SERVICE>_PASSWORD`                                           | `.env.postgres`                                                  | `openssl rand -hex 24`; the service password must match the password in that service's `DATABASE_URL`                                                                                                                                       |
| `NATS_ADMIN_PASSWORD`, `NATS_<SERVICE>_PASSWORD`                                       | `.env.nats`                                                      | `openssl rand -hex 24`; must match `NATS_PASSWORD` in that service's env file                                                                                                                                                               |
| `BETTER_AUTH_SECRET`                                                                   | `.env.auth`                                                      | `openssl rand -base64 32` or longer                                                                                                                                                                                                         |
| `ALTCHA_HMAC_KEY`                                                                      | `.env.auth`                                                      | `openssl rand -base64 32` or longer                                                                                                                                                                                                         |
| `KEY_ENCRYPTION_KEY`                                                                   | `.env.auth`                                                      | `openssl rand -base64 32` (exactly 32 bytes); wraps managed vault keys, losing it makes every managed vault unreadable                                                                                                                      |
| `KEY_ENCRYPTION_KEY_ID`                                                                | `.env.auth`                                                      | label for that key; do not change until a keyring exists, a new id makes existing managed vaults unreadable                                                                                                                                 |
| `WEB_ORIGIN`                                                                           | `.env.auth`                                                      | public origin users reach through Traefik; base of emailed links and checked origin                                                                                                                                                         |
| `SMTP_URL`, `MAIL_FROM`                                                                | `.env.notify`                                                    | the real relay in production, `smtp://mailpit:1025` with `--profile dev-mail`                                                                                                                                                               |
| `DEV_ORIGIN`                                                                           | `.env.notify`                                                    | lets notify email links over plain http for exactly this origin; set it only for local and CI stacks, leave it unset in production where `WEB_ORIGIN` is https                                                                              |
| `PUBLIC_ORIGIN`                                                                        | `.env.notify`                                                    | origin of the links in notifications (the public https origin in production)                                                                                                                                                                |
| `NOTIFY_VAPID_PRIVATE_KEY`, `NOTIFY_VAPID_SUBJECT`                                     | `.env.notify`                                                    | base64 of a P-256 PEM key (`openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 \| base64 -w0`, made by `gen-env.sh`) and a `mailto:`or`https:` contact; production refuses an empty key                                         |
| `NOTIFY_PUSH_HOSTS`                                                                    | `.env.notify`                                                    | push provider host allow list; the only egress control for web push                                                                                                                                                                         |
| `SCHEDULER_DAILY_AT`                                                                   | `.env.scheduler`                                                 | `HH:MM` in UTC when the daily ticks fire (default `03:00`)                                                                                                                                                                                  |
| `ANALYTICS_PSEUDONYM_KEY`                                                              | `.env.analytics`                                                 | `openssl rand -base64 32` (made by `gen-env.sh`); keys the pseudonyms. Never rotate it except after a compromise: rotation gives every person a second pseudonym and splits their history                                                   |
| `PG_ANALYTICS_READER_PASSWORD`                                                         | `.env.postgres`, `.env.grafana`                                  | `openssl rand -hex 24`; password of the read-only `analytics_reader` role Grafana uses                                                                                                                                                      |
| `GF_SECURITY_ADMIN_PASSWORD`                                                           | `.env.grafana`                                                   | `openssl rand -hex 24`; Grafana admin password, first start only                                                                                                                                                                            |
| `ALERT_EMAIL_TO`, `ALERT_EMAIL_FROM`, `ALERT_SMTP_SMARTHOST`, `ALERT_SMTP_REQUIRE_TLS` | `.env.alerts`                                                    | alert mail: recipient (set your own; `ops@example.org` is a placeholder), sender, relay host:port (same relay as `SMTP_URL` in `.env.notify`; `mailpit:1025` with `--profile dev-mail`) and whether the relay needs TLS                                   |
| `AUTH_JWKS_URL`                                                                        | `.env.profile`, `.env.notify`, `.env.realtime`, `.env.analytics` | auth's JWKS (`http://auth:4010/v1/auth/jwks`); profile verifies access tokens against it                                                                                                                                                    |
| `GROUPS_JWKS_URL`                                                                      | `.env.profile`                                                   | groups' public keys (`http://groups:4041/.well-known/jwks.json`); profile verifies groups' service tokens with it                                                                                                                           |
| `PROFILE_JWKS_URL`                                                                     | `.env.groups`                                                    | profile's public keys (`http://profile:4031/.well-known/jwks.json`); groups verifies profile's service tokens with it for the facilitator check                                                                                             |
| `GROUPS_SIGNING_KEY`                                                                   | `.env.groups`                                                    | `openssl genpkey -algorithm ed25519 -outform DER \| base64 -w0`; signs join tokens and service tokens. Production refuses an empty key                                                                                                      |
| `GROUPS_INTERNAL_URL`                                                                  | `.env.profile`                                                   | groups' internal port (`http://groups:4041`); profile asks it whether a facilitator leads a member's group                                                                                                                                  |
| `PROFILE_SIGNING_KEY`                                                                  | `.env.profile`                                                   | same format as `GROUPS_SIGNING_KEY`; signs profile's service tokens, public key served on 4031. Production refuses the development key                                                                                                      |
| `PROFILE_INTERNAL_URL`                                                                 | `.env.groups`                                                    | profile's internal port (`http://profile:4031`), used for the eligibility snapshot                                                                                                                                                          |
| `REMATCH_*`, `GROUP_VIABILITY_FLOOR`, `FACILITATOR_GRACE_DAYS`, `RISK_HOLD_DAYS`       | `.env.matcher`                                                   | rematch tuning, shipped with the spec defaults                                                                                                                                                                                              |
| `CLASSIFIER_BASE_URL`, `_API_KEY`, `_MODEL`                                            | `.env.profile`                                                   | OpenAI-compatible free-text classifier; all empty disables it (free text is always "unclear"), https required except loopback, `gen-env.sh` never fills them                                                                                |
| `AUTH_URL`                                                                             | `.env.web`                                                       | internal URL of the auth public port, used for the server-side session check                                                                                                                                                                |
| OAuth ids and secrets                                                                  | `.env.auth`                                                      | optional                                                                                                                                                                                                                                    |
| `SOCIAL_PROVIDERS`                                                                     | `.env.web`                                                       | `google,github` subset to show as sign-in buttons, read at runtime; set it only for providers whose ids and secrets are in `.env.auth`. Linking to an existing account is off: a matching email gets a "sign in with your password" message |

State lives in `infra/.data/deploy/` (gitignored).

## Ports

Only Traefik publishes a port, `127.0.0.1:8081` by default (`EDGE_BIND` overrides, for example `0.0.0.0:80`). TLS is not terminated here; put a TLS proxy in front or extend the Traefik config. The auth public port 4010, the internal ports 4011, 4021, 4031, 4041, 4051, 4061, 4071, 4081 and 4091, meet's public port 4060, notify's public port 4020, realtime's public port 4070, web 3000, Postgres and NATS are reachable only on the compose network and must never be published. Traefik routes `/v1/auth*` to auth, `/v1/profile*` to profile, `/v1/groups*` to groups, `/v1/recommendations*` to matcher, `/v1/meet*` to meet, `/v1/notifications*` to notify, `GET /v1/rt` to realtime and everything else to web; scheduler has no router; internal ports are not routed.

## Client IP

`deploy.traefik.yml` sets `forwardedHeaders.insecure: false` and an empty `trustedIPs`. No peer is trusted, so Traefik replaces any client `X-Forwarded-For` with the connecting address instead of appending to it. Auth reads that header for rate limits and IP checks. If a trusted proxy is put in front of Traefik, list only its addresses in `trustedIPs`.

## Rate limits and ALTCHA

Edge limits per client IP in `deploy.dynamic.yml`, on top of auth's own limits (sign-in 5 per minute, sign-up 3 per hour):

| Route                                            | Average         | Burst |
| ------------------------------------------------ | --------------- | ----- |
| `GET /v1/auth/altcha*`                           | 30 per minute   | 20    |
| `POST /v1/auth/sign-up/email`                    | 10 per minute   | 10    |
| `GET /v1/auth/token`, `GET /v1/auth/get-session` | 1200 per minute | 400   |
| everything else under `/v1/auth/*`               | 120 per minute  | 60    |
| `POST /v1/profile/classify`                      | 10 per minute   | 10    |
| `POST /v1/profile/calibration/contributions`     | 5 per minute    | 5     |
| everything else under `/v1/profile/*`            | 120 per minute  | 60    |
| `/v1/groups/support*` (crisis support)           | none at edge    |       |
| everything else under `/v1/groups/*`             | 120 per minute  | 60    |
| `/v1/recommendations*`                           | 60 per minute   | 30    |
| `GET /v1/meet/ws`                                | 60 per minute   | 30    |
| everything else under `/v1/meet/*`               | 60 per minute   | 30    |
| `/v1/notifications*`                             | 120 per minute  | 60    |
| `GET /v1/rt`                                     | 30 per minute   | 20    |

The altcha and sign-up averages come from `EDGE_ALTCHA_PER_MIN` and `EDGE_SIGN_UP_PER_MIN` (defaults 30 and 10); only CI raises them, as its tests sign up many users from one address.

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

Events on auth, risk, support and reminder subjects cannot be retried from the failed-event viewer (analytics has no publish grant for them). Replay one by hand with the NATS admin credentials: `nats stream get DLQ <seq>`, publish the body unchanged to its original subject with the same `Nats-Msg-Id` (the event id), then discard it in the viewer. Dead letters of `auth.email.*` events keep the envelope ids but an empty body (the body holds recovery links), so they cannot be replayed from the DLQ: discard them, the person asks for a new email.

A message in `dlq.profile-user-deleted` means profile could not purge a deleted account after its retries, so that user's assessments, draft and consent remain. Inspect it with the NATS admin credentials (`nats stream view DLQ`); the `Serenite-Dlq-Reason` and `Serenite-Dlq-Detail` headers say why, and the body is the original `auth.user.deleted.v1` envelope. Fix the cause (usually profile's database or a migration), then republish the body unchanged to `auth.user.deleted.v1` with a fresh `Nats-Msg-Id`. Other consumers skip it (they dedupe on the envelope id); profile's failed attempt rolled back, so it purges now. Check `profile.user.purged.v1` was emitted for that user id and that `assessment` has no rows for it, then purge the dead letter from `DLQ`.

## Upgrading to groups and matcher

Run these in order after merging the groups and matcher change.

1. `pnpm --filter @serenite/infra gen:nats` and commit `infra/nats/nats.conf` if it changed.
2. Stop and start NATS (`stop`, then `up`; never `restart`).
3. `pnpm --filter @serenite/infra nats:provision`, then remove the idle durable profile no longer feeds to groups: `nats consumer rm PROFILE groups-assessments` (groups never reads assessment scores).
4. Run `gen-env.sh` only on a new host; on an existing one copy `.env.groups.example` and `.env.matcher.example`, fill the `<NAME>` tokens from `.env.postgres` and `.env.nats`, and set `GROUPS_SIGNING_KEY`. Set `GROUPS_JWKS_URL`, `GROUPS_INTERNAL_URL` and `PROFILE_SIGNING_KEY` in `.env.profile`, and `PROFILE_JWKS_URL` in `.env.groups`.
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

Facilitators and responders are roles in auth. The only way to create the first admin is the auth CLI: `docker compose -f infra/compose/deploy.yml exec -T auth node dist/admin-grant.js --email <email> --role admin --reason "first admin"` (from a checkout: `pnpm --filter @serenite/auth admin:grant -- --email <email> --role admin --reason <text>` after a build, with `DATABASE_URL` set). It adds the role, writes one audit row for actor `system` and publishes `roles.changed` through the outbox, so notify and groups learn it; the person signs in again (their sessions end), enrols two-step sign-in and signs in with a code, because the admin console needs a 2FA session. After that an admin grants roles in the console, or through `PUT /v1/auth/admin/users/<id>/roles` with `{ "roles": ["user", "facilitator"], "reason": "..." }`, an `Idempotency-Key` header and a session that signed in within 10 minutes. The same CLI grants `facilitator` or `responder`. Notify learns responders and admins only from these events: without them a support request alerts nobody, and notify logs `support opened with no staff` at error level.

After upgrading a host, grant again every existing responder and admin (CLI or console), because roles older than the AUTH stream's 720 hour window were never seen by notify.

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

## Diary

The Python diary service stores only ciphertext. Its health is `GET http://diary:4101/readyz`; `migrate-diary` runs `python -m diary.migrate` first. `.env.diary` has `DIARY_ANALYZER=fake` by default; to use a model set `DIARY_ANALYZER=openai`, `DIARY_LLM_BASE_URL`, `DIARY_LLM_MODEL` and, by hand (gen-env.sh leaves it empty), `DIARY_LLM_API_KEY`.
With `openai` the service refuses to start if any of the three is empty. Entry text is sent to that provider once
per summary: use a paid provider with zero data retention (or self-host); free OpenRouter models may log prompts.
Request bodies are capped at 256 KB (Traefik `diary-body` and the service itself). Revoked sessions are held in
memory, so after a diary restart a revoked token can work until it expires (about 10 minutes), as in the other
services. The analyse budget is 30 calls an hour per person in fixed UTC hours, with no global cap on concurrent
provider calls; add one before switching to a paid provider at scale.

Upgrading to diary: `gen:nats` is unchanged, copy `.env.diary.example` to `.env.diary`, add `PG_DIARY_PASSWORD` to `.env.postgres` and `.env.diary`. On an existing Postgres volume the init script does not run again, so as the superuser:

```sql
create role diary login password '<PG_DIARY_PASSWORD>';
create database diary owner diary;
revoke all on database diary from public;
```

## Assistant

The companion service keeps notebook, transcripts and contacts as ciphertext only. Its health is `GET http://assistant:4111/readyz`; `migrate-assistant` runs `python -m assistant.migrate` first. Traefik sends `/v1/assistant` and `/v1/assistant/*` to port 4110 with a rate limit and a 256 KB body cap; the WebSocket `/v1/assistant/live` has its own router without the body buffer. The internal port (health, JWKS that notify verifies) is never routed or published.

`.env.assistant` has `ASSISTANT_PROVIDERS=fake` by default. For live providers set `ASSISTANT_PROVIDERS=live`, `ASSISTANT_LLM_BASE_URL`, `ASSISTANT_LLM_MODEL`, `ASSISTANT_CLASSIFIER_MODEL` and, by hand (gen-env.sh leaves them empty), `ASSISTANT_LLM_API_KEY` and `SONIOX_API_KEY`. Speech defaults are Soniox `stt-rt-v6` and `tts-rt-v2` with voices `Faisal` (male) and `Layla` (female); override them with `ASSISTANT_STT_MODEL`, `ASSISTANT_TTS_MODEL`, `ASSISTANT_TTS_VOICE_MALE` and `ASSISTANT_TTS_VOICE_FEMALE`. Set `ASSISTANT_PUBLIC_ORIGIN` to the site origin (contact invite links). `.env.notify` needs `ASSISTANT_INTERNAL_URL=http://assistant:4111`.

Upgrading to assistant: copy `.env.assistant.example` to `.env.assistant`, fill the generated values (`ASSISTANT_SIGNING_KEY` is an Ed25519 DER in base64, the other two keys are `openssl rand -base64 32`), add `PG_ASSISTANT_PASSWORD` to `.env.postgres` and `.env.assistant`, `NATS_ASSISTANT_PASSWORD` to `.env.nats`, then `ASSISTANT_INTERNAL_URL` to `.env.notify`. On an existing Postgres volume as the superuser:

```sql
create role assistant login password '<PG_ASSISTANT_PASSWORD>';
create database assistant owner assistant;
revoke all on database assistant from public;
```

## Analytics

The analytics service builds pseudonymous research facts and daily aggregates from events. Its only public routes are the admin overview, `GET /v1/analytics/admin/overview` (Traefik sends `/v1/analytics*` to port 4090; 401 without an admin token, 403 without a 2FA session); `GET http://analytics:4091/readyz` on the compose network is its health.

Notify serves the public crisis numbers at `GET /v1/crisis-resources` (Traefik routes it to port 4020). The CI smoke checks that it returns entries and that the raw Better Auth `/v1/auth/admin/*` plugin paths answer 404 from the edge.

On a new host Postgres creates the `analytics_reader` role from `PG_ANALYTICS_READER_PASSWORD` (`postgres/init/02-readers.sh`). On an existing volume the init scripts do not run again, so as the Postgres superuser:

```
create role analytics_reader login password '<PG_ANALYTICS_READER_PASSWORD>';
grant connect on database analytics to analytics_reader;
revoke temp on database analytics from analytics_reader;
alter role analytics_reader set default_transaction_read_only = on;
alter role analytics_reader set statement_timeout = '30s';
```

The analytics service cannot set role options; it logs a warning on every boot until the two `alter role` lines have been run. It grants the role the `report` views itself.

Upgrading to analytics, as for scheduler: `gen:nats`, stop and start NATS, `nats:provision`, copy `.env.analytics.example` to `.env.analytics` and fill the tokens and `ANALYTICS_PSEUDONYM_KEY` (`openssl rand -base64 32`), start `migrate-analytics` then `analytics`. Remove the durable left from before the consent split with the admin credentials: `nats consumer rm PROFILE analytics-consent`.

### Research export

Run it only after the owner's ethics or legal check is confirmed. It prints JSON Lines to stdout for consenting members only, with pseudonyms that are random per export and cannot be joined to the analytics database or to another export:

```
docker compose -f infra/compose/deploy.yml exec -T analytics node dist/export-cli.js --from 2026-01-01 --to 2026-06-30 > export.jsonl
```

Keep the file off the server and off shared drives, in the encrypted store the ethics approval names; delete working copies when the analysis ends. Each run adds a row to `export_log` (time, range, member count) and logs one line without ids.

Never rotate `ANALYTICS_PSEUDONYM_KEY` except after a compromise. Rotation gives every person a second pseudonym, so cohorts and retention split in two. After a compromise rotate it, accept the split, and note the date in the study log.

## Observability (`obs` profile)

Off by default: a plain `up` starts no observability container and no service loads the telemetry SDK. To turn both on:

```
mkdir -p infra/.data/deploy/obs
COMPOSE_PROFILES=obs OTEL_ENDPOINT=http://otel-collector:4318 TAG=<tag> docker compose -f infra/compose/deploy.yml up -d --wait
```

This adds the Collector, Prometheus (15 days, 2 GB), Alertmanager, Loki (14 days), Tempo (72 hours), the NATS exporter and Grafana, about 1.9 GB of memory limits in total; on a 4 GB host start only infra and a few services with it. Leave `OTEL_ENDPOINT` unset (or drop the profile and recreate the services) to turn it off.

Nothing but Grafana publishes a port. Grafana binds `127.0.0.1:3000`, has anonymous access and sign-up off and the admin password from `GF_SECURITY_ADMIN_PASSWORD` in `.env.grafana` (applied on first start only; later change it with `grafana cli admin reset-admin-password`). Reach it over an SSH tunnel only, `ssh -L 3000:127.0.0.1:3000 <host>`, then open `http://127.0.0.1:3000`; never route it through Traefik. Dev's `next dev` also uses port 3000, which does not clash because `obs` is a deploy-only profile there.

Alerts are emailed to `ALERT_EMAIL_TO` through `ALERT_SMTP_SMARTHOST`. Alertmanager has no SMTP login yet, so production needs a relay that accepts the compose network without credentials, or an M8 change. Critical alerts repeat hourly, warnings every 6 hours. Test the mail path with `--profile dev-mail` (Mailpit).

The Alertmanager config is rendered at start from `observability/alertmanager/alertmanager.tmpl.yml` with `sed`, so values must not contain `|` or `&`.

## Alert runbook

Each alert's `runbook` annotation points at its heading below. The commands run on the host with `docker compose -f infra/compose/deploy.yml` as `dc`, and the NATS ones with the admin credentials from `.env.nats`.

### alert-servicenotready

A service's `/readyz` has not answered 2xx for 2 minutes (its process may be up with a dead database or NATS link). Run `dc ps`, `dc logs --tail 100 <service>`, and `dc exec <service> node -e "fetch('http://127.0.0.1:<port>/readyz').then(r=>r.text()).then(console.log)"` for the failing check.

### alert-higherrorrate

More than 5% of a service's requests answer 5xx. Run `dc logs --tail 200 <service>`, look at the Platform dashboard's error panel by route, and check `dc ps` for restarts.

### alert-slowroute

A route's p95 is above 1 second. Open a slow trace for the route in Grafana (Explore, Tempo), run `dc logs --tail 100 <service>`, and check Postgres load with `dc exec postgres psql -U postgres -c "select state, count(*) from pg_stat_activity group by 1"`.

### alert-deadletter

An event was dead-lettered. Run `nats stream subjects DLQ`, then `nats stream view DLQ` for the `Serenite-Dlq-Reason` and `Serenite-Dlq-Detail` headers, and `dc logs --tail 200 <service>` for the consumer named in the subject (`dlq.<service>-<consumer>`). Fix the cause, then replay: publish the body unchanged to its original subject with a fresh `Nats-Msg-Id`, and purge the dead letter with `nats stream rmm DLQ <seq>`. A schema dead letter never succeeds on replay; fix the publisher and discard it.

### alert-consumerlag

A durable has more than 100 pending messages for 15 minutes. Run `nats consumer report <STREAM>`, `dc logs --tail 100 <service>`, and check whether the service is up with `dc ps`.

### alert-outboxbacklog

A service's oldest unpublished outbox row is older than a minute. A poison row stalls the relay. Run `dc logs --tail 100 <service>`, then `dc exec postgres psql -U postgres -d <service> -c "select id, type from kit.outbox_event where published_at is null order by id limit 5"`, and check NATS with `dc ps nats`.

### alert-schedulerjobsoverdue

A scheduler job is overdue for 10 minutes: the scheduler is down, cannot publish, or its clock is wrong. Run `dc exec scheduler node -e "fetch('http://127.0.0.1:4081/internal/jobs').then(r=>r.text()).then(console.log)"`, `dc logs --tail 100 scheduler`, and `nats stream info SCHEDULER`.

### alert-schedulerfirefailures

A scheduler tick failed to fire. Run `dc logs --tail 100 scheduler`, the same `/internal/jobs` call as above, and `nats stream view DLQ` for a `dlq.scheduler-*` message. Ticks are idempotent, so restarting with `dc up -d scheduler` is safe once the cause is fixed.

### alert-escalationreachednobody

A support request found nobody to alert. Notify learns responders only from events. Run `dc logs --tail 200 notify | grep "support opened with no staff"`, grant roles again through the admin console or the `admin:grant` CLI (see Granting roles), and ask the facilitator or responder on duty to check the support queue now.

### alert-notifydeliveryfailing

More than 20% of notifications fail for 30 minutes. Run `dc logs --tail 200 notify`, check the SMTP relay (`SMTP_URL`), and for push check that the host is in `NOTIFY_PUSH_HOSTS`. Gone subscriptions are normal and do not count as a relay fault.

### alert-meetworkerlost

A meet worker died and its rooms were lost. Run `dc exec meet node -e "fetch('http://127.0.0.1:4061/internal/stats').then(r=>r.text()).then(console.log)"` (fewer `workers` than `MEET_WORKERS` confirms it), `dc logs --tail 200 meet`, and `dc restart meet` if workers do not come back. People rejoin from the meeting page.

### alert-meetworkerbusy

Meet workers use more than 85% of a core for 10 minutes. Run the stats call above for `rooms` and `cpuMicros`, `dc stats --no-stream meet`, and raise `MEET_WORKERS` if the host has cores to spare.

### alert-analyticsrollupstale

The daily rollup has not succeeded for an hour (age counts from process start until the first success). Run `dc logs --tail 100 analytics`, `dc exec analytics node -e "fetch('http://127.0.0.1:4091/readyz').then(r=>r.text()).then(console.log)"`, and `nats consumer report PROFILE` for lag on the analytics durables.

### alert-monitoringdown

Prometheus cannot scrape the OpenTelemetry collector or the NATS exporter, so service readiness, dead-letter and lag alerts are blind. Run `dc ps otel-collector nats-exporter`, `dc logs --tail 100 otel-collector nats-exporter`, and `dc up -d otel-collector nats-exporter` with the same profile flags.

### alert-certificateexpiry

A TLS certificate expires within 14 days. Inert until certificates are issued (M8). Run `dc logs --tail 100 traefik` and renew the certificate or fix the ACME resolver.
