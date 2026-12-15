export {
  lintSql,
  auditPath,
  buildReport,
  buildDemoReport,
  suggestLockSafeRewrite,
  type SqlRewriteResult,
  type Severity,
  type SqlDialect,
  type MigrationFinding,
  type MigrationReport,
  type MigLintOptions,
} from "./linter.js";

export { formatTable, formatMarkdown, formatHtml, formatSarif } from "./reporter.js";
export {
  findingFingerprint,
  saveBaseline,
  loadBaseline,
  filterReportWithBaseline,
  loadConfig,
  type MigdiffConfig,
  type BaselineFile,
} from "./baseline.js";
