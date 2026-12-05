#!/bin/sh
# Creates .env.<name> from each .env.<name>.example with fresh random secrets.
set -eu
cd "$(dirname "$0")"
for f in .env.*.example; do
  [ "$f" = .env.dev.example ] && continue
  [ -e "${f%.example}" ] && { echo "${f%.example} exists" >&2; exit 1; }
  cp "$f" "${f%.example}"
done
files=".env.postgres .env.nats .env.auth .env.notify .env.profile .env.web"
for name in $(grep -h -E '^[A-Z_]+(PASSWORD|SECRET|KEY|HMAC_KEY)=$' $files | grep -v -e CLIENT -e CLASSIFIER | cut -d= -f1 | sort -u); do
  if [ "$name" = KEY_ENCRYPTION_KEY ]; then value=$(openssl rand -base64 32); else value=p$(openssl rand -hex 24); fi
  sed -i "s|^$name=\$|$name=$value|; s|<$name>|$value|g" $files
done
