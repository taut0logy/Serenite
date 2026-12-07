#!/bin/bash
# Grafana's read-only login. It sees only the report schema, which analytics grants at boot.
set -euo pipefail
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -v pass="$PG_ANALYTICS_READER_PASSWORD" <<'SQL'
CREATE ROLE analytics_reader LOGIN PASSWORD :'pass';
GRANT CONNECT ON DATABASE analytics TO analytics_reader;
SQL
