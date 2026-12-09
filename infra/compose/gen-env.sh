#!/bin/sh
# Creates .env.<name> from each .env.<name>.example with fresh random secrets.
set -eu
cd "$(dirname "$0")"
for f in .env.*.example; do
  [ "$f" = .env.dev.example ] && continue
  [ -e "${f%.example}" ] && { echo "${f%.example} exists" >&2; exit 1; }
  cp "$f" "${f%.example}"
done
files=".env.postgres .env.nats .env.auth .env.notify .env.profile .env.groups .env.matcher .env.meet .env.scheduler .env.analytics .env.diary .env.assistant .env.alerts .env.grafana .env.realtime .env.coturn .env.web"
for name in $(grep -h -E '^[A-Z_]+(PASSWORD|SECRET|KEY|HMAC_KEY)=$' $files | grep -v -e CLIENT -e CLASSIFIER -e DIARY_LLM -e ASSISTANT_LLM -e SONIOX | cut -d= -f1 | sort -u); do
  case $name in
    KEY_ENCRYPTION_KEY | ANALYTICS_PSEUDONYM_KEY | MEET_SESSION_SECRET | MEET_TURN_SECRET) value=$(openssl rand -base64 32) ;;
    ASSISTANT_KEY_ENCRYPTION_KEY | ASSISTANT_INDEX_KEY) value=$(openssl rand -base64 32) ;;
    GROUPS_SIGNING_KEY | PROFILE_SIGNING_KEY | ASSISTANT_SIGNING_KEY) value=$(openssl genpkey -algorithm ed25519 -outform DER | base64 -w0) ;;
    NOTIFY_VAPID_PRIVATE_KEY) value=$(openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 | base64 -w0) ;;
    *) value=p$(openssl rand -hex 24) ;;
  esac
  sed -i "s|^$name=\$|$name=$value|; s|<$name>|$value|g" $files
done
