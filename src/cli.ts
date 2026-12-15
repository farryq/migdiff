#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { auditPath, buildDemoReport, suggestLockSafeRewrite, type SqlDialect } from "./linter.js";
import { filterReportWithBaseline, loadBaseline, loadConfig, saveBaseline } from "./baseline.js";
import { formatHtml, formatMarkdown, formatSarif, formatTable } from "./reporter.js";

function printHelp(): void {
  console.log(`
migdiff v0.6.0 — Zero-dependency SQL migration zero-downtime & breaking-change linter

Usage:
  migdiff [path] [options]

Options:
  --dialect <name>        SQL dialect: postgres | mysql | sqlite (default: postgres)
  --rewrite <file.sql>    Emit lock-safe zero-downtime Postgres SQL rewrite (CONCURRENTLY + NOT VALID + lock_timeout)
  --config <file>         Path to .migdiffrc.json config file
  --save-baseline <file>  Save current findings as a baseline JSON file
  --baseline <file>       Only report new findings not present in baseline JSON
  --ignore-rule <list>    Comma-separated rule IDs to ignore
  --format <fmt>          Output format: table | json | markdown | html | sarif (default: table)
  --out <file>            Write report to file
  --fail-on-high          Exit with code 1 if any critical or high hazard is detected
  --fail-on-any           Exit with code 1 if any hazard is detected
  --demo                  Run a zero-config synthetic demo
  -h, --help              Show help
`);
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes("-h") || args.includes("--help")) {
    printHelp();
    process.exit(0);
  }

  let target = ".";
  let dialect: SqlDialect | undefined;
  let format: "table" | "json" | "markdown" | "html" | "sarif" = "table";
  let outFile: string | undefined;
  let configPath: string | undefined;
  let saveBaselinePath: string | undefined;
  let baselinePath: string | undefined;
  let failOnHigh = false;
  let failOnAny = false;
  let demo = false;
  let rewritePath: string | undefined;
  const ignoreRules: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--fail-on-high") failOnHigh = true;
    else if (a === "--fail-on-any") failOnAny = true;
    else if (a === "--demo") demo = true;
    else if (a === "--rewrite" && args[i + 1]) rewritePath = args[++i];
    else if (a === "--config" && args[i + 1]) configPath = args[++i];
    else if (a === "--save-baseline" && args[i + 1]) saveBaselinePath = args[++i];
    else if (a === "--baseline" && args[i + 1]) baselinePath = args[++i];
    else if (a === "--dialect" && args[i + 1]) {
      const d = args[++i];
      if (d === "postgres" || d === "mysql" || d === "sqlite") dialect = d;
    } else if (a === "--ignore-rule" && args[i + 1]) {
      for (const r of args[++i].split(",")) {
        if (r.trim()) ignoreRules.push(r.trim());
      }
    } else if (a === "--format" && args[i + 1]) {
      const f = args[++i];
      if (f === "table" || f === "json" || f === "markdown" || f === "html" || f === "sarif") {
        format = f;
      }
    } else if (a === "--out" && args[i + 1]) outFile = args[++i];
    else if (!a.startsWith("-")) target = a;
  }

  if (rewritePath) {
    const res = suggestLockSafeRewrite(fs.readFileSync(path.resolve(rewritePath), "utf8"));
    if (outFile) {
      fs.writeFileSync(path.resolve(outFile), res.rewrittenSql, "utf8");
      console.log(`Wrote lock-safe migration (${res.changes.length} change(s)) to ${outFile}`);
    } else {
      process.stdout.write(res.rewrittenSql);
    }
    return;
  }

  let report = demo
    ? buildDemoReport()
    : (() => {
        const baseDir = fs.statSync(path.resolve(target)).isDirectory()
          ? path.resolve(target)
          : path.dirname(path.resolve(target));
        const cfg = loadConfig(baseDir, configPath);
        if (cfg.failOnHigh) failOnHigh = true;
        if (!baselinePath && cfg.baseline) baselinePath = cfg.baseline;
        return auditPath(target, {
          dialect: dialect ?? cfg.dialect ?? "postgres",
          ignoreRules: [...(cfg.ignoreRules ?? []), ...ignoreRules],
        });
      })();

  if (!demo && saveBaselinePath) {
    const saved = saveBaseline(saveBaselinePath, report.findings);
    console.log(`Saved baseline with ${saved.count} finding(s) to ${saveBaselinePath}`);
  }

  if (!demo && baselinePath && fs.existsSync(baselinePath)) {
    report = filterReportWithBaseline(report, loadBaseline(baselinePath)).report;
  }

  const rendered =
    format === "json"
      ? JSON.stringify(report, null, 2)
      : format === "markdown"
        ? formatMarkdown(report)
        : format === "html"
          ? formatHtml(report)
          : format === "sarif"
            ? formatSarif(report)
            : formatTable(report);

  if (outFile) {
    fs.writeFileSync(outFile, rendered, "utf8");
    console.log(`Wrote report to ${outFile}`);
  } else {
    console.log(rendered);
  }

  if (!demo) {
    if (failOnAny && report.totalFindings > 0) process.exit(1);
    if (failOnHigh && (report.bySeverity.critical > 0 || report.bySeverity.high > 0)) {
      process.exit(1);
    }
  }
}

main();
