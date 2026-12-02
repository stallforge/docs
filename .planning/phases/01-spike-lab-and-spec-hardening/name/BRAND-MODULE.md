# Brand module plan

UNTESTED DRAFT. This is a plan. No product code is written in this phase. The module is built in a later phase. Inside this file the name is written as "the proposed name" on purpose.

## Purpose

Route every brand string through one module so a late rename is a one-file change plus a search, not a scattered edit.

## Where it lives

A module named `brand` in the contracts package. Every other package imports from it. No other file contains a brand literal.

## Constants it exports

| Constant | Meaning | Derived from |
|----------|---------|--------------|
| brand name | the display name | the proposed name, capitalized |
| npm scope | the long-term package scope | `@` plus the lowercase proposed name (`@stallforge`; org creation deferred) |
| interim npm scope | the scope used until the dedicated org exists | owner interim: `@jeenlabs` (publish Stallforge packages from the jeenlabs npm account, e.g. `@jeenlabs/stallforge-*`) |
| command-line name | the CLI binary name | the lowercase proposed name |
| domain | the long-term primary apex domain | lowercase proposed name plus `.dev` (purchase deferred) |
| public base URL | the URL used for docs, schema and registry hosting until a dedicated domain exists | owner interim: `https://jeenlabs.com/stallforge` (path under an existing domain; no new registrar cost) |
| environment-variable prefix | prefix for all configuration variables | uppercase proposed name plus `_` |
| HTTP header prefix | prefix for custom HTTP headers | `X-` plus the capitalized proposed name plus `-` |
| cookie prefix | name part after the fixed `__Host-` | the lowercase proposed name plus `_`; the `__Host-` prefix stays a literal in the cookie code |
| manifest schema URL | the `$schema` URL of the plugin manifest | the public base URL plus the schema path (later: `https://` plus the apex domain plus the schema path) |
| database table prefix | prefix for tables owned by the platform | the lowercase proposed name plus `_` |

## Neutral strings

Signature, key domain-separation and context strings are neutral and never derived from the brand. Examples: `registry-index-v1`, `plugin-package-v1`, `webhook-envelope-v1`. A rename must never invalidate a signature or a derived key.

## Lint rule

A lint rule forbids brand literals (the lowercase and capitalized name, the scope, the domain) in any source file outside the `brand` module. Docs, the license and the About-the-name note are exempt by path. The rule is built in the same phase as the module and runs in continuous integration.

## Rename procedure (for the record)

1. Change the constants in the module.
2. Run the lint rule and a repository-wide search for the old name.
3. Publish a new scope; keep the old scope as a deprecation pointer.
4. Re-issue the registry signing context only if the neutral strings changed (they should not).
