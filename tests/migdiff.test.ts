import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDemoReport,
  filterReportWithBaseline,
  formatSarif,
  lintSql,
  loadBaseline,
  loadConfig,
  saveBaseline,
} from "../src/index.js";

describe("migdiff v0.3.0", () => {
  it("detects all destructive, locking, and volatile-default SQL hazards", () => {
    const report = buildDemoReport();
    const rules = report.findings.map((f) => f.rule);

    expect(rules).toContain("MG003-DROP-COLUMN");
    expect(rules).toContain("MG010-SET-NOT-NULL-LOCK");
    expect(rules).toContain("MG011-VACUUM-FULL");
    expect(rules).toContain("MG012-DEFAULT-VOLATILE");
  });

  it("supports baseline diffing and .migdiffrc.json config", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "migdiff-v3-"));
    fs.writeFileSync(
      path.join(tmp, ".migdiffrc.json"),
      JSON.stringify({ dialect: "sqlite", ignoreRules: ["MG011-VACUUM-FULL"] }),
      "utf8"
    );
    const cfg = loadConfig(tmp);
    expect(cfg.dialect).toBe("sqlite");

    const demo = buildDemoReport();
    const bl = path.join(tmp, "baseline.json");
    saveBaseline(bl, demo.findings);
    const diff = filterReportWithBaseline(demo, loadBaseline(bl));
    expect(diff.suppressedByBaseline).toBe(demo.totalFindings);
    expect(diff.report.totalFindings).toBe(0);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("supports SQLite dialect and valid SARIF 2.1.0", () => {
    expect(lintSql("CREATE INDEX idx_a ON t (a);", "001.sql", { dialect: "sqlite" }).findings).toHaveLength(0);
    const sarif = JSON.parse(formatSarif(buildDemoReport()));
    expect(sarif.version).toBe("2.1.0");
  });
});
