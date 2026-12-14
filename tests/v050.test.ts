import { describe, expect, it } from "vitest";
import { lintSql } from "../src/linter.js";

describe("migdiff v0.5.0 zero-downtime rules", () => {
  it("flags MG015-FOREIGN-KEY-NOT-VALID and MG016-VACUUM-FULL-LOCK", () => {
    const sql = `
SET lock_timeout = '3s';
ALTER TABLE orders ADD CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id);
VACUUM FULL orders;
`;
    const { findings } = lintSql(sql, "005_fk.sql", { dialect: "postgres" });
    expect(findings.some((f) => f.rule === "MG015-FOREIGN-KEY-NOT-VALID")).toBe(true);
    expect(findings.some((f) => f.rule === "MG016-VACUUM-FULL-LOCK")).toBe(true);
  });
});
