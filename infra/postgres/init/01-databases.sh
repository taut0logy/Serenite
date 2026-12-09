#!/bin/bash
# One database per service, owned by a same-named role. PUBLIC loses CONNECT,
# so a role can only open its own database.
set -euo pipefail
for svc in auth profile groups matcher meet scheduler social analytics notify diary assistant; do
  pass_var="PG_${svc^^}_PASSWORD"
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres \
    -v svc="$svc" -v pass="${!pass_var}" <<'SQL'
CREATE ROLE :"svc" LOGIN PASSWORD :'pass';
CREATE DATABASE :"svc" OWNER :"svc";
REVOKE ALL ON DATABASE :"svc" FROM PUBLIC;
SQL
done
# scratch is for integration tests only, owned by the superuser
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -c 'CREATE DATABASE scratch'
# the shared databases stay closed to service roles too
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres \
  -c 'REVOKE CONNECT ON DATABASE postgres, template1, scratch FROM PUBLIC'
