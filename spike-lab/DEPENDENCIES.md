<!-- UNTESTED DRAFT -->
# Dependency ledger

Rule: any package or image not in the table needs a new row with a one-line reason before it is installed. A package that is not named in the research stack file also needs the owner's approval first. Prefer Node built-ins. Install only with `--ignore-scripts`.

| Package or image | Exact version or tag | Reason | Used by | Install scripts | Source of confidence |
|---|---|---|---|---|---|
| hono | 4.13.23 | Web application under test for the rebuild and swap experiments | spike-03-app-rebuild, spike-04-drain-swap and any experiment that serves an HTTP app | no (confirm with `npm view hono@4.13.23 scripts` and edit this cell if the output lists install, preinstall or postinstall) | Registry verification recorded in the research stack file on 2026-11-30 |
| @hono/node-server | 2.1.11 | Node to Fetch bridge that serves a Hono app on a Node HTTP server | spike-03-app-rebuild, spike-04-drain-swap | no (confirm with `npm view @hono/node-server@2.1.11 scripts`) | Registry verification recorded in the research stack file on 2026-11-30 |
| ajv | 8.20.0 | JSON schema compiler whose compile cost and code generation are measured | spike-03-app-rebuild | no (confirm with `npm view ajv@8.20.0 scripts`) | Registry verification recorded in the research stack file on 2026-11-30 |
| pg | 8.23.1 | PostgreSQL client for every database experiment and for `lib/pgtest.mjs` | every PostgreSQL experiment | no (confirm with `npm view pg@8.23.1 scripts`) | Registry verification recorded in the research stack file on 2026-11-30 |
| postgres (container image) | 18.7 | Real PostgreSQL 18 server for database experiments, bound to loopback only | infra/compose.yaml | not applicable | Official PostgreSQL image on the container registry; if the tag 18.7 does not exist, the newest existing 18.x tag is used and this row says so |
| node (container image) | 26.13.0-slim | Node 26 runtime with a hard memory limit for memory experiments | infra/node-container.sh | not applicable | Official Node image on the container registry; exact patch tag of at least 26.13.0 |
| openapi-typescript | 7.13.0 | Generates TypeScript types from an OpenAPI document; the probe checks it runs under the TypeScript 6 alias | probe-a-ts6-alias/generator | no (confirmed: no install/preinstall/postinstall; has prepublish only) | Named in the research stack file; versions checked against registry on 2026-12-02 |
| @typescript/typescript6 | 6.0.2 | TypeScript 6 compiler package installed under the name `typescript` inside the generator folder only | probe-a-ts6-alias/generator | no (confirmed: no scripts) | Named in the research stack file; versions checked against registry on 2026-12-02 |
| typescript | 7.0.2 | Default `tsc` of the probe root, used to type-check the generated types | probe-a-ts6-alias | no (confirmed: no scripts) | Named in the research stack file; versions checked against registry on 2026-12-02 |
| rolldown | 1.3.4 | Bundler whose single-file output is compared across clean rebuilds | probe-b-rolldown | no (confirmed: no install/preinstall/postinstall); its native binding comes as an optional platform package and goes in the transitive section | Named in the research stack file; versions checked against registry on 2026-12-02 |

| edoburu/pgbouncer (container image) | v1.23.1-p1 | Local transaction-mode pooler control for managed-Postgres probe | spike-16-managed-pg | not applicable | Maintained community PgBouncer image; exact tag verified via docker manifest inspect on 2026-12-02; owner-delegated approval |

## Transitive packages with install scripts

None recorded yet. After the first install, a row is added here for any transitive package that has install scripts, with the reason it is acceptable, or the owner is told and the install stops.

