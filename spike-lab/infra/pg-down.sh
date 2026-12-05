#!/usr/bin/env bash
# UNTESTED DRAFT
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

if ! command -v docker >/dev/null 2>&1; then
  echo "docker is not installed: nothing to stop (not run)" >&2
  exit 2
fi
if [ ! -f .local/pg.env ]; then
  echo "no .local/pg.env: PostgreSQL was never started from this folder, nothing to stop"
  exit 0
fi

docker compose -f infra/compose.yaml --env-file .local/pg.env down -v
echo "PostgreSQL stopped and its data removed."
