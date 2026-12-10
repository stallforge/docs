#!/usr/bin/env bash
# Start (or create) the local Penpot stack. Generates .env with random secrets on first run.
# Usage: ./up.sh [up|down|logs|ps|reset-hint]
set -euo pipefail
cd "$(dirname "$0")"

# The Docker Desktop context on this machine is not running; the system daemon is. Respect an
# explicit choice, otherwise use the default context for these commands only.
export DOCKER_CONTEXT="${DOCKER_CONTEXT:-default}"

if [ ! -f .env ]; then
  umask 077
  secret="$(python3 -c 'import secrets; print(secrets.token_urlsafe(64))')"
  dbpass="$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')"
  cat > .env <<EOF
PENPOT_VERSION=2.20.0
PENPOT_PORT=9001
PENPOT_SECRET_KEY=${secret}
PENPOT_DB_PASSWORD=${dbpass}
EOF
  echo "created .env with fresh random secrets (not committed)"
fi

case "${1:-up}" in
  up)    docker compose -p penpot up -d && echo "Penpot: http://localhost:$(grep ^PENPOT_PORT= .env | cut -d= -f2)  mail inbox: http://localhost:8025" ;;
  down)  docker compose -p penpot down ;;
  logs)  docker compose -p penpot logs -f --tail=100 ;;
  ps)    docker compose -p penpot ps ;;
  *)     echo "usage: $0 [up|down|logs|ps]"; exit 2 ;;
esac
