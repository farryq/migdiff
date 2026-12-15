import { describe, expect, it } from "vitest";
import { suggestLockSafeRewrite } from "../src/index.js";

describe("migdiff v0.6.0 suggestLockSafeRewrite", () => {
  it("rewrites blocking CREATE INDEX and ADD CONSTRAINT FOREIGN KEY into lock-safe Postgres SQL", () => {
    const unsafe = [
      "CREATE INDEX idx_users_email ON users(email);",
      "ALTER TABLE orders ADD CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id);",
    ].join("\n");

    const res = suggestLockSafeRewrite(unsafe);
    expect(res.changes.length).toBeGreaterThanOrEqual(3);
    expect(res.rewrittenSql).toContain("SET lock_timeout = '2s';");
    expect(res.rewrittenSql).toContain("CREATE INDEX CONCURRENTLY idx_users_email");
    expect(res.rewrittenSql).toContain("NOT VALID;");
    expect(res.rewrittenSql).toContain("ALTER TABLE orders VALIDATE CONSTRAINT fk_orders_user;");
  });
});
