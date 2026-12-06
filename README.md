# migdiff

**Zero-dependency local SQL migration zero-downtime & breaking-change linter.**

Catch `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `ADD COLUMN ... NOT NULL` without `DEFAULT`, `ALTER COLUMN TYPE` table rewrites, non-`CONCURRENTLY` indexes, and unbounded `UPDATE`/`DELETE` in < 1 second — before a migration locks production.

## Quick Start

```bash
# Instant zero-config demo
npx @farryq/migdiff --demo

# Audit a migrations directory
npx @farryq/migdiff ./migrations

# CI gate on Critical / High hazards
npx @farryq/migdiff ./migrations --fail-on-high --format markdown

# Generate standalone HTML audit report
npx @farryq/migdiff ./migrations --format html --out migdiff-report.html
```

## Rules Checked

- `MG001-DROP-TABLE` (Critical)
- `MG002-TRUNCATE` (Critical)
- `MG003-DROP-COLUMN` (Critical)
- `MG004-RENAME-BREAKING` (High)
- `MG005-NOT-NULL-NO-DEFAULT` (High)
- `MG006-ALTER-COLUMN-TYPE` (High)
- `MG007-INDEX-NOT-CONCURRENT` (High)
- `MG008-UNBOUNDED-DML` (Critical)
- `MG009-FK-WITHOUT-NOT-VALID` (Medium)

## GitHub Actions

```yaml
- uses: farryq/migdiff@v0.1.0
  with:
    path: ./migrations
    fail-on-high: "true"
    format: markdown
```

## License

MIT © [farryq](https://github.com/farryq)
