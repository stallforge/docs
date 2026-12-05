#!/usr/bin/env bash
# UNTESTED DRAFT
# usage: probe-c-bun-argon2/fetch-bun.sh
# Downloads the pinned Bun release and its checksum list into a new empty temporary folder,
# verifies the checksum, and unpacks the binary into .local/bun/. Never pipes a script to a shell.
# Exit 2 when Bun cannot be downloaded or verified.
set -euo pipefail

version="1.4.5"
lab="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

case "$(uname -m)" in
  x86_64) asset="bun-linux-x64.zip" ;;
  aarch64|arm64) asset="bun-linux-aarch64.zip" ;;
  *) echo "unsupported machine type: $(uname -m)" >&2; exit 2 ;;
esac

for tool in curl sha256sum unzip; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "$tool is not installed (not run)" >&2
    exit 2
  fi
done

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
base="https://github.com/oven-sh/bun/releases/download/bun-v${version}"

if ! curl --fail --silent --show-error --location --output "$tmp/$asset" "$base/$asset"; then
  echo "could not download $asset (not run)" >&2
  exit 2
fi
if ! curl --fail --silent --show-error --location --output "$tmp/SHASUMS256.txt" "$base/SHASUMS256.txt"; then
  echo "could not download SHASUMS256.txt (not run)" >&2
  exit 2
fi

cd "$tmp"
grep " ${asset}\$" SHASUMS256.txt > expected.txt || { echo "no checksum line for $asset (not run)" >&2; exit 2; }
if ! sha256sum -c expected.txt; then
  echo "checksum verification failed (not run)" >&2
  exit 2
fi

mkdir -p "$lab/.local/bun"
unzip -o -j "$asset" '*/bun' -d "$lab/.local/bun"
chmod +x "$lab/.local/bun/bun"
"$lab/.local/bun/bun" --version