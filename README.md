# Serenite

**An open research platform for adaptive screening and peer support group placement.**

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE.txt)

Serenite places people into small peer support groups using an adaptive assessment, then hosts the group's sessions on video infrastructure it runs itself. It was built for settings where clinicians are scarce and a per-minute video bill is the difference between a pilot and a line item.

Two design commitments shape most of the code. Severity language shown to a member comes only from published screening instruments with published cutoffs, never from the platform's own items. Private text is processed without being kept: diary entries, companion messages and typed answers are held in memory while a summary, a reply or a match is produced, written in readable form to no database or log, and encrypted in the member's browser before anything is saved. The operator cannot open what was saved under a member's own passphrase; in the simpler mode the server holds the key.

> **Research software.** The project's own question bank has not been calibrated or validated, the platform has not been deployed and it is not a medical device. It is not an emergency service. Verify the crisis numbers in `src/packages/crisis` and obtain ethical approval before involving real people.

---

## Contents

- [Architecture](#architecture)
- [Features](#features)
- [Run it in one command](#run-it-in-one-command)
- [Reproduce the simulations](#reproduce-the-simulations)
- [Development setup](#development-setup)
- [Tests](#tests)
- [Deployment](#deployment)
- [Repository layout](#repository-layout)
- [Citation and support](#citation-and-support)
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

## Run it in one command

You need [Docker Desktop](https://docs.docker.com/get-started/get-docker/), or Docker Engine with Compose on Linux, and 10 GB of free disk (30 GB if the images must be built, see below). The running system uses about 1.5 GB of memory; building needs more, so give Docker 8 GB if you can. Nothing else: no accounts, no API keys, no settings to edit.

1. Download [version 2.0.0 as a ZIP file](https://github.com/taut0logy/Serenite/archive/refs/tags/v2.0.0.zip) and unpack it, or run `git clone --branch v2.0.0 --depth 1 https://github.com/taut0logy/Serenite.git`. Open a terminal in the new folder.
2. Start Docker, then run:

   | System | Command |
   | --- | --- |
   | Linux, macOS | `sh demo.sh` |
   | Windows (PowerShell) | `powershell -ExecutionPolicy Bypass -File demo.ps1` |

3. Wait for `Serenite is running`. It prints four accounts, their password and the address of a group with an open video session. Open <http://127.0.0.1:8081>.

The command creates its own secrets, downloads the ready-made images and starts everything. If the images cannot be downloaded for your computer, it builds them from the source, which took 10 minutes on GitHub's four-core machine and can take longer on a laptop. Later starts take less than a minute there. After a build, `docker builder prune` frees most of the space; it clears the build cache of your other projects too.

| To | Linux, macOS | Windows |
| --- | --- | --- |
| Stop | `sh demo.sh stop` | `powershell -ExecutionPolicy Bypass -File demo.ps1 stop` |
| Delete all demo data | `sh demo.sh reset` | `powershell -ExecutionPolicy Bypass -File demo.ps1 reset` |

### Try it

1. **Check-in.** Sign in as `member@demo.test` and start the check-in. When asked how to protect private entries, "Keep it simple" is the quickest. The result page shows the severity words and the suggested groups with their reasons.
2. **Join a group.** Open the group address that the command printed, **Open demo circle**, and join it. Answers that point to risk show the crisis panel and pause group joining, which is intended.
3. **Meet by video.** Use Chrome, which we tested. In another browser or a private window, sign in as `facilitator@demo.test`. Open the same group from both and join its session; it opens when the demo starts and lasts three hours. The facilitator lets the member in from the waiting room. After that, run the start command again for a new one.
4. **Diary and companion.** Both work as the member. They answer with fixed stand-in text until a language model is configured ([how](infra/compose/deploy.md)).
5. **Admin console.** Sign in as `admin@demo.test`, turn on two-factor authentication under security settings with any authenticator app, sign in again and open <http://127.0.0.1:8081/admin>.

You can also create your own account. Its confirmation email arrives in the local test inbox at <http://127.0.0.1:8025>; no mail leaves your computer.

### If something goes wrong

| Message or symptom | What to do |
| --- | --- |
| `Docker is not running` | Start Docker Desktop and wait until it says it is running |
| `port is already allocated` or `ports are not available` | Close the program that uses port 8081, 8025 or 40000 to 40003, then run the command again |
| A service is `unhealthy`, or the build is `killed` | Give Docker at least 8 GB of memory (Settings, Resources), then run the command again |
| `no space left on device` | Free some disk space, or raise the disk limit in Docker Desktop (Settings, Resources), then run the command again |
| Password not accepted | Every start sets a new one. Use the password printed last |
| Signing in fails right after several tries | Wait a minute; sign-in is limited to five tries a minute |
| Start again from nothing | Run the reset command, then the start command |

The same command runs in the [demo check](https://github.com/taut0logy/Serenite/actions/workflows/demo.yml) on GitHub. It is meant for one computer only; for a server see [Deployment](#deployment).

---

## Reproduce the simulations

After `pnpm install --frozen-lockfile`. Seeds are fixed, so the output is the same every time. The last line draws the error figure and also needs [uv](https://docs.astral.sh/uv/).

```bash
pnpm exec turbo run build --filter=@serenite/assessment-banks...
pnpm --filter @serenite/assessment-banks test:paper         # reruns 10,000 respondents, compares with the stored results
pnpm --filter @serenite/assessment-banks sim                # prints the report
pnpm --filter @serenite/assessment-banks sim:sweep          # error per domain over 20 seeds, as CSV
uv run --no-project --with matplotlib==3.10.3 python src/packages/assessment-banks/figures/trait_error.py trait-error.pdf
```

The stored results are in `src/packages/assessment-banks/tests/sim/`.

---

## Development setup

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

`infra/compose/deploy.yml` runs the platform from the published images. The runbook, [infra/compose/deploy.md](infra/compose/deploy.md), covers secrets, mail, language model providers and monitoring. TLS is not included: put a proxy with a certificate in front.

---

## Repository layout

```
src/services/    one folder per service (domain, application, infrastructure, http)
src/packages/    contracts, service kit, API clients, engines and shared code
src/apps/web/    Next.js site with Playwright end-to-end tests
infra/           compose files, Dockerfiles, NATS, Traefik, Postgres init, alert tests
```

The earlier monolith (`client/`, `agents/`, `meet/`) was retired when the platform was rebuilt as services. It remains in the git history before commit `dd159d0`.

---

## Citation and support

If you use Serenite in your work, please cite it with the metadata in [CITATION.cff](CITATION.cff). For questions, write to imran@cse.kuet.ac.bd or open an issue.

---

## License

Apache License 2.0. See [LICENSE.txt](LICENSE.txt).
