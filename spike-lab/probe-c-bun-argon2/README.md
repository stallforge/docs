<!-- UNTESTED DRAFT -->
# probe-c-bun-argon2

## Hypothesis

Bun 1.4.x exposes `crypto.argon2` or `argon2Sync` through `node:crypto` and returns the correct tag for the RFC 9106 Argon2id test vector. Node does too.

## Threshold

Check ids from `thresholds.json` (values are never restated here):

- `pc.node_vector_match` (validity)
- `pc.bun_argon2_available`
- `pc.bun_vector_match`
- `pc.bun_version` (informational)

## Method

1. Download the RFC 9106 text into a new empty temporary folder and run `node compare-rfc.mjs <that file>` to confirm that `vector.json` holds the Argon2id vector of the RFC (32 bytes of `0x01` as the password, 16 bytes of `0x02` as the salt, 8 bytes of `0x03` as the secret, 12 bytes of `0x04` as associated data, parallelism 4, tag length 32, memory 32 KiB, 3 passes). If the RFC text differs, the RFC wins: fix `vector.json` from the RFC.
2. `argon2.mjs` runs `argon2Sync('argon2id', ...)` and compares the tag with the vector. `run.mjs` runs it under Node first (`pc.node_vector_match`).
3. `fetch-bun.sh` downloads the pinned Bun 1.4.5 release zip and `SHASUMS256.txt` into a new empty temporary folder, verifies the checksum with `sha256sum -c`, and unpacks the binary into `$LAB/.local/bun/`. `run.mjs` then runs the same script with that binary.
4. If Bun cannot be downloaded or verified, `run.mjs` records not-run entries with the reason and exits 2. The Bun checks are never marked as passed in that case.

## How to run

```bash
cd "$LAB"
tmp="$(mktemp -d)" && curl --fail --silent --location --output "$tmp/rfc9106.txt" https://www.rfc-editor.org/rfc/rfc9106.txt
node probe-c-bun-argon2/compare-rfc.mjs "$tmp/rfc9106.txt"
bash probe-c-bun-argon2/fetch-bun.sh
node tools/lock-thresholds.mjs --sync probe-c
node probe-c-bun-argon2/run.mjs
node tools/write-verdict.mjs --spike probe-c
```

## Fallback

Feature-detect and use scrypt where `crypto.argon2` is absent.