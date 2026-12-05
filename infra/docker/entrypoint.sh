#!/bin/sh
if [ "$MIGRATE_ONLY" = 1 ]; then exec node_modules/.bin/prisma migrate deploy; fi
exec "$@"
