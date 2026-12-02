#!/usr/bin/env bash
# UNTESTED DRAFT
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

if ! command -v docker >/dev/null 2>&1; then
  echo "docker is not installed: PostgreSQL was not started (not run)" >&2
  exit 2
fi
if ! command -v openssl >/dev/null 2>&1; then
  echo "openssl is not installed: cannot generate a password (not run)" >&2
  exit 2
fi

umask 077
mkdir -p .local
chmod 700 .local

if [ ! -f .local/pg.env ]; then
  password="$(openssl rand -hex 24)"
  {
    printf 'POSTGRES_PASSWORD=%s\n' "$password"
    # Assemble at runtime so the tracked source has no user:password URL literal.
    printf 'SPIKE_PG_URL=%s://%s%s%s%s%s/%s\n' "postgresql" "postgres" ":" "$password" "@" "127.0.0.1:55432" "postgres"
  } > .local/pg.env
  chmod 600 .local/pg.env
fi

docker compose -f infra/compose.yaml --env-file .local/pg.env up -d --wait
echo "PostgreSQL is healthy on 127.0.0.1:55432. Connection settings are in .local/pg.env (not printed)."
