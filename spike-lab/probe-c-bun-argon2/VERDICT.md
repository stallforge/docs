# Verdict: spike probe-c crypto.argon2 on Bun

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

## Environment
- cpu_model: 12th Gen Intel(R) Core(TM) i7-1255U
- cpu_cores: 12
- memory_total_mb: 15218
- os_name: Ubuntu 26.04.1 LTS
- os_release: 7.0.0-44-generic
- kernel: Linux 7.0.0-44-generic
- arch: x64
- node_version: v26.13.0
- in_container: false
- cgroup_memory_limit_mb: null
- cgroup_cpu_max: null
- cgroup_cpu_quota_cores: null
- fs_type: ext2/ext3
- fs_free_mb: 23974
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: c9618ad918087b981e16c56bf0853e54b2735915

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| pc.node_vector_match | validity | eq | true | true | bool | true |
| pc.bun_argon2_available | threshold | eq | true | true | bool | true |
| pc.bun_vector_match | threshold | eq | true | true | bool | true |
| pc.bun_version | informational | record | null | 1.4.5 | version | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- SYS-10
- AUT-01
- D-85

## Fallback
Feature-detect and use scrypt where `crypto.argon2` is absent.

Fallback triggered: no

## Notes
