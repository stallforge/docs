#!/usr/bin/env bash
# UNTESTED DRAFT
# usage: infra/node-container.sh MEMORY_LIMIT SCRIPT [args...]
# example: infra/node-container.sh 512m spike-02-bundle-memory/run.mjs
set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "usage: node-container.sh MEMORY_LIMIT SCRIPT [args...]" >&2
  exit 1
fi
if ! command -v docker >/dev/null 2>&1; then
  echo "docker is not installed: cannot run in a container (not run)" >&2
  exit 2
fi

limit="$1"
script="$2"
shift 2

image="${SPIKE_NODE_IMAGE:-node:26.13.0-slim}"
network="${SPIKE_NODE_NETWORK:-bridge}"
lab="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
out="${SPIKE_OUT_DIR:-$lab/.local/out}"
mkdir -p "$out"

exec docker run --rm \
  --memory "$limit" \
  --memory-swap "$limit" \
  --network "$network" \
  --user "$(id -u):$(id -g)" \
  --tmpfs /tmp \
  --mount "type=bind,source=$lab,target=/lab,readonly" \
  --mount "type=bind,source=$out,target=/out" \
  --workdir /lab \
  --env SPIKE_OUT_DIR=/out \
  "$image" \
  node --expose-gc "$script" "$@"
