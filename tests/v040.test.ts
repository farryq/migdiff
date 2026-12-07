import { describe, expect, it } from "vitest";
import { lintSql } from "../src/index.js";

describe("migdiff v0.4.0 lock-timeout & concurrent-in-tx rules", () => {
  it("catches missing lock_timeout on ALTER TABLE and CREATE INDEX CONCURRENTLY inside BEGIN/COMMIT", () => {
    const sql = [
      "BEGIN;",
      "ALTER TABLE users ADD COLUMN nickname TEXT;",
      "CREATE INDEX CONCURRENTLY idx_users_nick ON users (nickname);",
      "COMMIT;",
    ].join("\n");

    const rules = lintSql(sql, "005.sql", { dialect: "postgres" }).findings.map((f) => f.rule);
    expect(rules).toContain("MG013-MISSING-LOCK-TIMEOUT");
    expect(rules).toContain("MG014-CONCURRENT-IN-TX");
  });
});
