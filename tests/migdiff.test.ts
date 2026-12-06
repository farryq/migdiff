import { describe, expect, it } from "vitest";
import { buildDemoReport, formatSarif, lintSql } from "../src/index.js";

describe("migdiff v0.2.0", () => {
  it("detects all destructive, locking, and volatile-default SQL hazards", () => {
    const report = buildDemoReport();
    const rules = report.findings.map((f) => f.rule);

    expect(rules).toContain("MG003-DROP-COLUMN");
    expect(rules).toContain("MG005-NOT-NULL-NO-DEFAULT");
    expect(rules).toContain("MG006-ALTER-COLUMN-TYPE");
    expect(rules).toContain("MG007-INDEX-NOT-CONCURRENT");
    expect(rules).toContain("MG008-UNBOUNDED-DML");
    expect(rules).toContain("MG010-SET-NOT-NULL-LOCK");
    expect(rules).toContain("MG011-VACUUM-FULL");
    expect(rules).toContain("MG012-DEFAULT-VOLATILE");
  });

  it("supports inline -- migdiff-disable-next-line suppression and SQLite dialect", () => {
    const sql = [
      "-- migdiff-disable-next-line MG003-DROP-COLUMN",
      "ALTER TABLE users DROP COLUMN old_col;",
      "CREATE INDEX idx_name ON users (name);",
    ].join("\n");

    const { findings } = lintSql(sql, "001.sql", { dialect: "sqlite" });
    expect(findings).toHaveLength(0);
  });

  it("emits valid SARIF 2.1.0 output", () => {
    const sarif = JSON.parse(formatSarif(buildDemoReport()));
    expect(sarif.version).toBe("2.1.0");
    expect(sarif.runs[0].tool.driver.name).toBe("migdiff");
  });
});
