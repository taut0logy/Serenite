#!/bin/sh
# CI smoke for the obs profile: every alert metric has a series and a dead letter reaches Alertmanager.
set -eu
[ "${CI:-}" = true ] || { echo "CI only: this publishes a schema-invalid event as the NATS admin" >&2; exit 2; }
: "${COMPOSE:?}"
rules=$(dirname "$0")/../observability/prometheus/rules/serenite.yml
# counters that only exist after a failure, and TLS metrics Traefik has no certificate for
exempt="serenite_scheduler_fire_failures_total serenite_notify_escalation_unreached_total serenite_meet_rooms_lost_total serenite_notify_deliveries_total serenite_analytics_rollup_age_seconds traefik_tls_certs_not_after"

prom() { $COMPOSE exec -T prometheus wget -qO- --post-data "query=$1" http://127.0.0.1:9090/api/v1/query; }
within() { t=$1; shift; i=0; until "$@" >/dev/null 2>&1; do i=$((i + 5)); [ $i -le "$t" ] || return 1; sleep 5; done; }
has_series() { prom "count({__name__=~\"$1\"})" | grep -q '"value"'; }

curl -sf --retry 30 --retry-delay 2 --retry-connrefused http://127.0.0.1:3000/api/health -o /dev/null

within 240 has_series 'httpcheck_status(_ratio)?' || { echo 'no httpcheck series' >&2; exit 1; }
for n in $(grep -oE '(serenite|jetstream|traefik)_[a-z0-9_]+' "$rules" | sort -u); do
  case " $exempt " in *" $n "*) continue ;; esac
  within 180 has_series "$n" || { echo "no series for $n" >&2; exit 1; }
done

$COMPOSE run --rm -T --no-deps provision node --input-type=module -e "
import { connect } from '@nats-io/transport-node';
import { jetstream } from '@nats-io/jetstream';
const nc = await connect({ servers: process.env.NATS_URL, user: 'admin', pass: process.env.NATS_ADMIN_PASSWORD });
await jetstream(nc).publish('profile.researchConsent.changed.v1', 'not json', { msgID: 'obs-smoke-' + Date.now() });
await nc.close();
"
firing() { prom 'ALERTS{alertname="DeadLetter",alertstate="firing"}' | grep -q '"alertname":"DeadLetter"'; }
held() { $COMPOSE exec -T alertmanager wget -qO- http://127.0.0.1:9093/api/v2/alerts | grep -q DeadLetter; }
within 240 firing || { echo 'DeadLetter never fired' >&2; exit 1; }
within 120 held || { echo 'Alertmanager does not hold DeadLetter' >&2; exit 1; }
