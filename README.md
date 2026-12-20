# migdiff

[![npm version](https://img.shields.io/npm/v/@farryq/migdiff.svg)](https://www.npmjs.com/package/@farryq/migdiff)
[![CI](https://github.com/farryq/migdiff/actions/workflows/ci.yml/badge.svg)](https://github.com/farryq/migdiff/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Zero-dependency local SQL migration zero-downtime & breaking-change linter.**

## What's New in v0.2.0

- **SARIF 2.1.0 Output (`--format sarif`)**: Native GitHub Code Scanning integration.
- **Dialect Awareness (`--dialect postgres|mysql|sqlite`)**: Avoids Postgres-only `CONCURRENTLY` / `NOT VALID` false positives on SQLite/MySQL.
- **Inline Suppression**: `-- migdiff-disable-next-line <RULE>` and `--ignore-rule <list>`.
- **3 New Production-Lock Rules**: `MG010-SET-NOT-NULL-LOCK`, `MG011-VACUUM-FULL`, `MG012-DEFAULT-VOLATILE` (12 rules total).

## Quick Start

```bash
# Instant zero-config demo
npx @farryq/migdiff --demo

# Audit PostgreSQL migrations with SARIF output
npx @farryq/migdiff ./migrations --dialect postgres --format sarif --out migdiff.sarif
```

## License

MIT © [farryq](https://github.com/farryq)


## v0.6.0 Lock-Safe Postgres Rewrite (`--rewrite`)

Automatically convert blocking `CREATE INDEX` and `ADD CONSTRAINT ... FOREIGN KEY` migrations into zero-downtime Postgres SQL (`SET lock_timeout = '2s'`, `CONCURRENTLY`, `NOT VALID` + `VALIDATE CONSTRAINT`):

```bash
npx @farryq/migdiff --rewrite migrations/0042_add_fk.sql --out migrations/0042_add_fk.safe.sql
```
