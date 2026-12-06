import { describe, expect, it } from "vitest";
import { buildDemoReport, lintSql } from "../src/index.js";

describe("migdiff", () => {
  it("detects destructive and table-locking SQL statements", () => {
    const sql = [
      "DROP TABLE legacy_logs;",
      "TRUNCATE sessions;",
      "ALTER TABLE users DROP COLUMN bio;",
      "ALTER TABLE users RENAME COLUMN name TO full_name;",
      "ALTER TABLE users ADD COLUMN tenant_id INT NOT NULL;",
      "ALTER TABLE orders ALTER COLUMN total TYPE BIGINT;",
      "CREATE INDEX idx_orders_uid ON orders (user_id);",
      "DELETE FROM audit_events;",
      "ALTER TABLE orders ADD CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id);",
    ].join("\n");

    const { statements, findings } = lintSql(sql, "001_bad.sql");
    const rules = findings.map((f) => f.rule);

    expect(statements).toBe(9);
    expect(rules).toContain("MG001-DROP-TABLE");
    expect(rules).toContain("MG002-TRUNCATE");
    expect(rules).toContain("MG003-DROP-COLUMN");
    expect(rules).toContain("MG004-RENAME-BREAKING");
    expect(rules).toContain("MG005-NOT-NULL-NO-DEFAULT");
    expect(rules).toContain("MG006-ALTER-COLUMN-TYPE");
    expect(rules).toContain("MG007-INDEX-NOT-CONCURRENT");
    expect(rules).toContain("MG008-UNBOUNDED-DML");
    expect(rules).toContain("MG009-FK-WITHOUT-NOT-VALID");
  });

  it("passes safe zero-downtime SQL migrations with zero findings", () => {
    const safeSql = [
      "-- Safe expand migration",
      "ALTER TABLE users ADD COLUMN org_id UUID;",
      "CREATE INDEX CONCURRENTLY idx_users_org_id ON users (org_id);",
      "ALTER TABLE orders ADD CONSTRAINT fk_org FOREIGN KEY (org_id) REFERENCES orgs(id) NOT VALID;",
      "UPDATE users SET status = 'active' WHERE id = 42;",
    ].join("\n");

    const { findings } = lintSql(safeSql, "002_safe.sql");
    expect(findings).toHaveLength(0);
  });

  it("builds demo report cleanly", () => {
    const report = buildDemoReport();
    expect(report.totalFindings).toBe(5);
    expect(report.bySeverity.critical).toBe(2);
    expect(report.bySeverity.high).toBe(3);
  });
});
