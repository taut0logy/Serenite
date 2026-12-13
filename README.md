# Serenite

**Adaptive mental health profiling and peer-matched online support groups.**

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Serenite places people into small peer support groups using an adaptive assessment, then hosts the group's sessions on video infrastructure it runs itself. It was built for settings where clinicians are scarce and a per-minute video bill is the difference between a pilot and a line item.

Two design commitments shape most of the code. Severity language shown to a member comes only from published screening instruments with published cutoffs, never from the platform's own items. Private text is processed without being kept: diary entries, companion messages and typed answers are held in memory while a summary, a reply or a match is produced, written in readable form to no database or log, and encrypted in the member's browser before anything is saved. The operator cannot open what was saved under a member's own passphrase; in the simpler mode the server holds the key.

---

## Contents

- [Architecture](#architecture)
- [Features](#features)
- [Quick start](#quick-start)
- [Tests](#tests)
- [Deployment](#deployment)
- [Repository layout](#repository-layout)
- [License](#license)

---

## Architecture

TypeScript microservices and two Python services behind one edge, plus a Next.js web app. Services own their data, talk through CloudEvents on NATS JetStream (transactional outbox, inbox dedup, dead-letter queue) and expose public routes under `/v1` on one port and internal routes on a second port that the edge never routes.

| Service | Stack | Responsibility |
| --- | --- | --- |
| `auth` | Fastify, Better Auth, Prisma | Accounts, sessions, 2FA, roles, suspension, admin audit log |
| `profile` | Fastify, Prisma | Adaptive assessment, results, research consent |
| `groups` | Fastify, Prisma | Support groups, membership, schedules, support threads |
| `matcher` | Fastify, Prisma | Group recommendations from assessment profiles |
| `meet` | Fastify, mediasoup | Selective forwarding unit and signaling for group sessions |
| `scheduler` | Node | Session occurrences and reminders |
| `realtime` | Fastify, WebSocket | Live notifications to the browser |
| `notify` | Fastify, Prisma | Inbox, email, push, crisis numbers, announcements, staff alerts |
| `analytics` | Fastify, Prisma | Aggregate reporting, research export, failed-event viewer |
| `diary` | FastAPI, Python | Encrypted diary entries and mood labels |
| `assistant` | FastAPI, Python | Companion chat and voice, risk rules |
| `web` | Next.js, next-intl (en, bn) | The site, including the admin console |

Shared packages live in `src/packages/`: event and token contracts, a service kit, generated API clients, the adaptive testing engine, item banks, crisis resources, browser crypto and matching. Traefik is the single origin; Postgres, NATS and Mailpit run in containers.

---

## Features

- **Adaptive assessment.** Items are chosen by information at the running estimate under a graded response model. Anchor instruments (PHQ-9, GAD-7) are given in full, and every severity word shown traces to their published cutoffs. A safety item raises crisis resources at answer time.
- **Support group matching.** Groups are scored by distance from a member's profile. A risk-escalated result is routed to one-to-one support instead of peer placement.
- **Group sessions.** A self-hosted SFU with single-use join tokens, a waiting room and host controls.
- **Companion and diary.** Crisis checks run before any model is consulted, so an outage cannot suppress them. Text is processed in memory and not stored in readable form; entries, summaries and transcripts are encrypted in the browser before they are saved.
- **Roles.** Members, facilitators, responders and admins. Admins work in a console that needs 2FA, asks for a fresh sign-in on sensitive actions, records every action in an append-only audit log and covers people, groups, safety oversight, versioned crisis numbers, announcements, an overview and failed events.
- **Settings.** Profile, security (password, 2FA, sessions, encryption key, email change, data) and preferences (notifications, language, companion, research consent).

---

## Quick start

You need Node 22.15+ with pnpm 10 (via corepack), Python 3.13 with [uv](https://docs.astral.sh/uv/), and Docker or Podman.

```bash
pnpm install --frozen-lockfile
uv sync --frozen

cp infra/compose/.env.dev.example infra/compose/.env.dev   # and the other infra/compose/.env.*.example files
docker compose -f infra/compose/dev.yml up -d              # postgres, nats, mailpit, traefik
pnpm --filter @serenite/infra nats:provision

pnpm exec turbo run build --concurrency=1
pnpm --filter @serenite/<service> migrate                  # for each service
```

Each service reads its own `.env` (see `src/services/<name>/.env.example`). Start TypeScript services with `pnpm --filter @serenite/<service> start` (after the build), Python services with `uv run --package <service> python -m <service>.main` from their folder, and the web app with `pnpm --filter @serenite/web dev`. The edge serves everything at `http://127.0.0.1:8081`.

---

## Tests

```bash
pnpm typecheck && pnpm lint && pnpm test   # unit tests, no infrastructure needed
pnpm test:int                              # integration tests against real Postgres and NATS
uv run pytest src/packages/pykit src/services/diary src/services/assistant
pnpm --filter @serenite/web e2e            # Playwright, against the running stack
```

CI (`.github/workflows/platform.yml`) builds and tests everything, checks that generated files are up to date, builds the images in parallel and runs the deploy stack with the end-to-end suite in four parallel parts.

---

## Deployment

`infra/compose/deploy.yml` runs the platform from the published images. The runbook is `infra/compose/deploy.md`.

---

## Repository layout

```
src/services/    one folder per service (domain, application, infrastructure, http)
src/packages/    contracts, service kit, API clients, engines and shared code
src/apps/web/    Next.js site with Playwright end-to-end tests
infra/           compose files, Dockerfiles, NATS, Traefik, Postgres init, alert tests
```

The earlier monolith (`client/`, `agents/`, `meet/`) was retired when the platform was rebuilt as services. It remains in the git history before commit `1d717af`.

---

## License

Apache License 2.0. See [LICENSE](LICENSE).
