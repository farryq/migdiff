import fs from "node:fs";
import path from "node:path";

export type Severity = "critical" | "high" | "medium";

export interface MigrationFinding {
  file: string;
  line: number;
  rule: string;
  severity: Severity;
  statement: string;
  message: string;
  fix: string;
}

export interface MigrationReport {
  scannedFiles: number;
  totalStatements: number;
  totalFindings: number;
  bySeverity: Record<Severity, number>;
  findings: MigrationFinding[];
}

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", ".venv", "__pycache__"]);

function stripCommentsKeepLines(sql: string): string {
  // Replace block comments with same number of newlines to preserve line numbers
  let out = sql.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  // Replace -- line comments with spaces
  out = out.replace(/--[^\n]*/g, (m) => " ".repeat(m.length));
  return out;
}

function splitStatements(sql: string): Array<{ line: number; text: string }> {
  const cleaned = stripCommentsKeepLines(sql);
  const stmts: Array<{ line: number; text: string }> = [];
  let start = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === ";" && !inSingle && !inDouble) {
      const slice = cleaned.slice(start, i);
      const trimmed = slice.trim();
      if (trimmed) {
        const leadingWs = slice.length - slice.trimStart().length;
        const line = cleaned.slice(0, start + leadingWs).split("\n").length;
        stmts.push({ line, text: trimmed });
      }
      start = i + 1;
    }
  }
  const tail = cleaned.slice(start);
  if (tail.trim()) {
    const leadingWs = tail.length - tail.trimStart().length;
    const line = cleaned.slice(0, start + leadingWs).split("\n").length;
    stmts.push({ line, text: tail.trim() });
  }
  return stmts;
}

function summarizeSql(stmt: string): string {
  const oneLine = stmt.replace(/\s+/g, " ").trim();
  return oneLine.length > 64 ? oneLine.slice(0, 61) + "..." : oneLine;
}

export function lintSql(
  sql: string,
  fileLabel = "migration.sql"
): { statements: number; findings: MigrationFinding[] } {
  const stmts = splitStatements(sql);
  const findings: MigrationFinding[] = [];

  for (const { line, text } of stmts) {
    const flat = text.replace(/\s+/g, " ").trim();
    const summary = summarizeSql(flat);

    if (/^DROP\s+TABLE\b/i.test(flat)) {
      findings.push({
        file: fileLabel,
        line,
        rule: "MG001-DROP-TABLE",
        severity: "critical",
        statement: summary,
        message: "DROP TABLE permanently destroys data and breaks running application instances.",
        fix: "Stop reading/writing the table in a prior release, archive/backup, then drop in a follow-up migration.",
      });
    }

    if (/^TRUNCATE\s+/i.test(flat)) {
      findings.push({
        file: fileLabel,
        line,
        rule: "MG002-TRUNCATE",
        severity: "critical",
        statement: summary,
        message: "TRUNCATE acquires ACCESS EXCLUSIVE lock and wipes all table rows irreversibly.",
        fix: "Avoid TRUNCATE in production migrations; use batched DELETE with WHERE if cleanup is needed.",
      });
    }

    if (/^ALTER\s+TABLE\b[\s\S]*\bDROP\s+COLUMN\b/i.test(flat)) {
      findings.push({
        file: fileLabel,
        line,
        rule: "MG003-DROP-COLUMN",
        severity: "critical",
        statement: summary,
        message: "DROP COLUMN breaks running app pods still selecting or inserting that column.",
        fix: "Remove all app references first, deploy, then drop the column in a subsequent migration.",
      });
    }

    if (/^ALTER\s+TABLE\b[\s\S]*\bRENAME\s+(?:COLUMN|TO)\b/i.test(flat)) {
      findings.push({
        file: fileLabel,
        line,
        rule: "MG004-RENAME-BREAKING",
        severity: "high",
        statement: summary,
        message: "Renaming a table or column causes immediate errors on rolling-deploy app instances.",
        fix: "Use expand-and-contract: add new column/table, dual-write, backfill, switch reads, then drop old.",
      });
    }

    if (
      /^ALTER\s+TABLE\b[\s\S]*\bADD\s+(?:COLUMN\s+)?\S+[\s\S]*\bNOT\s+NULL\b/i.test(flat) &&
      !/\bDEFAULT\b/i.test(flat)
    ) {
      findings.push({
        file: fileLabel,
        line,
        rule: "MG005-NOT-NULL-NO-DEFAULT",
        severity: "high",
        statement: summary,
        message: "ADD COLUMN ... NOT NULL without DEFAULT fails on non-empty tables and locks writes.",
        fix: "Add nullable column first (or provide a constant DEFAULT), backfill, then add NOT NULL constraint.",
      });
    }

    if (/^ALTER\s+TABLE\b[\s\S]*\bALTER\s+(?:COLUMN\s+)?\S+\s+(?:SET\s+DATA\s+)?TYPE\b/i.test(flat)) {
      findings.push({
        file: fileLabel,
        line,
        rule: "MG006-ALTER-COLUMN-TYPE",
        severity: "high",
        statement: summary,
        message: "Changing column type often triggers a full table rewrite under ACCESS EXCLUSIVE lock.",
        fix: "Add a new column with the target type, backfill in batches, swap in app code, then drop old column.",
      });
    }

    if (
      /^CREATE\s+(?:UNIQUE\s+)?INDEX\b/i.test(flat) &&
      !/\bCONCURRENTLY\b/i.test(flat)
    ) {
      findings.push({
        file: fileLabel,
        line,
        rule: "MG007-INDEX-NOT-CONCURRENT",
        severity: "high",
        statement: summary,
        message: "CREATE INDEX without CONCURRENTLY blocks all table writes until index build finishes.",
        fix: "Use CREATE INDEX CONCURRENTLY (outside a transaction block) on PostgreSQL.",
      });
    }

    if (
      /^(?:DELETE\s+FROM|UPDATE)\b/i.test(flat) &&
      !/\bWHERE\b/i.test(flat)
    ) {
      findings.push({
        file: fileLabel,
        line,
        rule: "MG008-UNBOUNDED-DML",
        severity: "critical",
        statement: summary,
        message: "UPDATE or DELETE without a WHERE clause modifies every row in the table.",
        fix: "Add an explicit WHERE filter or batch the backfill outside DDL migrations.",
      });
    }

    if (
      /^ALTER\s+TABLE\b[\s\S]*\bADD\s+CONSTRAINT\b[\s\S]*\bFOREIGN\s+KEY\b/i.test(flat) &&
      !/\bNOT\s+VALID\b/i.test(flat)
    ) {
      findings.push({
        file: fileLabel,
        line,
        rule: "MG009-FK-WITHOUT-NOT-VALID",
        severity: "medium",
        statement: summary,
        message: "Adding a FOREIGN KEY without NOT VALID scans the entire table under a SHARE ROW EXCLUSIVE lock.",
        fix: "Add CONSTRAINT ... NOT VALID first, then run ALTER TABLE ... VALIDATE CONSTRAINT in a separate step.",
      });
    }
  }

  return { statements: stmts.length, findings };
}

export function buildReport(
  findings: MigrationFinding[],
  scannedFiles: number,
  totalStatements: number
): MigrationReport {
  const bySeverity: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
  };
  for (const f of findings) bySeverity[f.severity]++;
  return {
    scannedFiles,
    totalStatements,
    totalFindings: findings.length,
    bySeverity,
    findings,
  };
}

export function auditPath(targetPath: string): MigrationReport {
  const abs = path.resolve(targetPath);
  const stat = fs.statSync(abs);
  const files: string[] = [];

  if (stat.isFile()) {
    files.push(abs);
  } else {
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && entry.name.toLowerCase().endsWith(".sql")) {
          files.push(full);
        }
      }
    };
    walk(abs);
  }

  const baseDir = stat.isDirectory() ? abs : path.dirname(abs);
  const findings: MigrationFinding[] = [];
  let totalStatements = 0;

  for (const fp of files.sort()) {
    const rel = path.relative(baseDir, fp) || path.basename(fp);
    const sql = fs.readFileSync(fp, "utf8");
    const res = lintSql(sql, rel);
    totalStatements += res.statements;
    findings.push(...res.findings);
  }

  return buildReport(findings, files.length, totalStatements);
}

export function buildDemoReport(): MigrationReport {
  const demoSql = [
    "-- 2026_12_07_refactor_users.sql",
    "ALTER TABLE users ADD COLUMN org_id UUID NOT NULL;",
    "CREATE INDEX idx_users_email ON users (email);",
    "ALTER TABLE orders ALTER COLUMN amount TYPE NUMERIC(12,2);",
    "ALTER TABLE users DROP COLUMN legacy_token;",
    "UPDATE users SET status = 'active';",
  ].join("\n");

  const res = lintSql(demoSql, "migrations/2026_12_07_refactor_users.sql");
  return buildReport(res.findings, 1, res.statements);
}
