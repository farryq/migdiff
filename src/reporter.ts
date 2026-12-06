import type { MigrationReport } from "./linter.js";

function pad(str: string, width: number): string {
  return str.length >= width ? str.slice(0, width) : str + " ".repeat(width - str.length);
}

export function formatTable(report: MigrationReport): string {
  const lines: string[] = [];
  lines.push("");
  lines.push(`  migdiff v0.2.0 (${report.dialect}) — SQL Migration Zero-Downtime Linter`);
  lines.push("");
  lines.push(
    `  SQL files: ${report.scannedFiles} · Statements: ${report.totalStatements} · Findings: ${report.totalFindings} (Critical: ${report.bySeverity.critical}, High: ${report.bySeverity.high}, Medium: ${report.bySeverity.medium})`
  );

  if (report.findings.length === 0) {
    lines.push("");
    lines.push("  No destructive or locking migration hazards detected.");
    lines.push("");
    return lines.join("\n");
  }

  const c1 = 10;
  const c2 = 26;
  const c3 = 28;
  const c4 = 44;
  lines.push("");
  lines.push(`┌${"─".repeat(c1 + 2)}┬${"─".repeat(c2 + 2)}┬${"─".repeat(c3 + 2)}┬${"─".repeat(c4 + 2)}┐`);
  lines.push(`│ ${pad("Severity", c1)} │ ${pad("Rule", c2)} │ ${pad("Location", c3)} │ ${pad("Statement", c4)} │`);
  lines.push(`├${"─".repeat(c1 + 2)}┼${"─".repeat(c2 + 2)}┼${"─".repeat(c3 + 2)}┼${"─".repeat(c4 + 2)}┤`);

  for (const f of report.findings) {
    const loc = `${f.file}:${f.line}`;
    lines.push(
      `│ ${pad(f.severity.toUpperCase(), c1)} │ ${pad(f.rule, c2)} │ ${pad(loc, c3)} │ ${pad(f.statement, c4)} │`
    );
  }
  lines.push(`└${"─".repeat(c1 + 2)}┴${"─".repeat(c2 + 2)}┴${"─".repeat(c3 + 2)}┴${"─".repeat(c4 + 2)}┘`);
  lines.push("");
  return lines.join("\n");
}

export function formatMarkdown(report: MigrationReport): string {
  const lines: string[] = [
    `## migdiff (${report.dialect}) — SQL Migration Safety Audit`,
    "",
    `- **SQL files**: ${report.scannedFiles} | **Statements**: ${report.totalStatements} | **Findings**: ${report.totalFindings}`,
    `- **Critical**: ${report.bySeverity.critical} | **High**: ${report.bySeverity.high} | **Medium**: ${report.bySeverity.medium}`,
    "",
  ];
  if (report.findings.length === 0) {
    lines.push("No migration hazards detected.");
    return lines.join("\n");
  }
  lines.push("| Severity | Rule | Location | Message | Safe Pattern |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const f of report.findings) {
    lines.push(
      `| ${f.severity.toUpperCase()} | \`${f.rule}\` | \`${f.file}:${f.line}\` | ${f.message} | ${f.fix} |`
    );
  }
  return lines.join("\n");
}

export function formatSarif(report: MigrationReport): string {
  const sarif = {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "migdiff",
            version: "0.2.0",
            informationUri: "https://github.com/farryq/migdiff",
          },
        },
        results: report.findings.map((f) => ({
          ruleId: f.rule,
          level: f.severity === "critical" ? "error" : f.severity === "high" ? "warning" : "note",
          message: { text: `${f.message} Safe pattern: ${f.fix}` },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: f.file },
                region: { startLine: f.line },
              },
            },
          ],
        })),
      },
    ],
  };
  return JSON.stringify(sarif, null, 2);
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function formatHtml(report: MigrationReport): string {
  const rows = report.findings
    .map(
      (f) =>
        `<tr><td><span class="badge ${f.severity}">${esc(f.severity.toUpperCase())}</span></td><td><code>${esc(f.rule)}</code></td><td><code>${esc(f.file)}:${f.line}</code></td><td><code>${esc(f.statement)}</code></td><td>${esc(f.fix)}</td></tr>`
    )
    .join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>migdiff Audit Report</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:32px}
  .card{max-width:1080px;margin:0 auto;background:#1e293b;border-radius:12px;padding:24px}
  table{width:100%;border-collapse:collapse;font-size:13px;margin-top:16px}
  th,td{text-align:left;padding:10px;border-bottom:1px solid #334155}
  .badge{padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700}
  .critical{background:#dc2626;color:#fff}.high{background:#ea580c;color:#fff}.medium{background:#ca8a04;color:#fff}
  code{background:#0f172a;padding:2px 5px;border-radius:4px}
</style></head><body><div class="card">
<h1>migdiff — SQL Migration Safety Report (${esc(report.dialect)})</h1>
<p>Files: <strong>${report.scannedFiles}</strong> · Statements: <strong>${report.totalStatements}</strong> · Critical: <strong>${report.bySeverity.critical}</strong> · High: <strong>${report.bySeverity.high}</strong></p>
<table><thead><tr><th>Severity</th><th>Rule</th><th>Location</th><th>Statement</th><th>Safe Pattern</th></tr></thead>
<tbody>${rows || '<tr><td colspan="5">No hazards detected.</td></tr>'}</tbody></table>
</div></body></html>`;
}
