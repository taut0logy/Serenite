#!/bin/sh
# Starts the whole platform on this computer. Needs only Docker. Usage: sh demo.sh [start|stop|reset]
set -eu
cd "$(dirname "$0")"
export TAG="${TAG:-2.0.0}"
compose() { docker compose -f infra/compose/deploy.yml -f infra/compose/demo.yml --profile dev-mail "$@"; }

docker compose version >/dev/null 2>&1 || { echo 'Docker with Compose was not found. Install Docker Desktop or Docker Engine.' >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo 'Docker is not running, or this user may not use it. Start Docker and try again.' >&2; exit 1; }

case "${1:-start}" in
  start) ;;
  stop) compose stop; exit ;;
  reset) compose down -v; exit ;;
  *) echo 'usage: sh demo.sh [start|stop|reset]' >&2; exit 2 ;;
esac

if [ ! -e infra/compose/.env.auth ]; then
  echo 'Creating random secrets'
  docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/infra/compose:/w" postgres:17 sh /w/gen-env.sh
fi
image="ghcr.io/taut0logy/serenite-web:$TAG"
if ! docker image inspect "$image" >/dev/null 2>&1 && ! docker pull "$image"; then
  echo 'No ready-made images for this version or computer. Building them from source, this takes a while.'
  for s in auth notify profile groups matcher meet realtime scheduler analytics diary assistant web; do compose build "$s"; done
fi
echo 'Starting'
compose up -d --wait
compose exec -T groups node dist/seed.js
accounts=$(compose exec -T auth node dist/demo-accounts.js)
group=$(compose exec -T groups node dist/demo-session.js)

cat <<EOF

Serenite is running: http://127.0.0.1:8081
Test inbox for its emails: http://127.0.0.1:8025

Accounts and their password (new at every start):
$accounts

Group with an open video session: http://127.0.0.1:8081/groups/$group

Next: "Try it" in README.md. Stop with: sh demo.sh stop. Delete everything with: sh demo.sh reset
EOF
