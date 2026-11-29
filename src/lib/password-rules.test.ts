import { describe, expect, it } from "vitest";

import { passwordBaruError, passwordBaruSchema, passwordUmum } from "./password-rules";

describe("Portal Jemaat password rules (brief §17.5)", () => {
  it("at least 8 and at most 72 characters", () => {
    expect(passwordBaruError("a1b2c3d", null)).toBe("Password minimal 8 karakter.");
    expect(passwordBaruError("a1b2c3d4", null)).toBeNull();
    expect(passwordBaruError("x".repeat(73), null)).toBe("Password maksimal 72 karakter.");
  });

  it("not the username, ignoring case and spaces", () => {
    expect(passwordBaruError("yohanes.santoso", "yohanes.santoso")).toBe("Password tidak boleh sama dengan username.");
    expect(passwordBaruError("Yohanes.Santoso ", "yohanes.santoso")).toBe("Password tidak boleh sama dengan username.");
    expect(passwordBaruError("yohanes.santoso1", "yohanes.santoso")).toBeNull();
  });

  it("not a common password, ignoring case and spaces", () => {
    for (const value of ["12345678", "Password123", "QWERTYUI", "bismillah", "Rahasia 123", "gkprangkasbitung"]) {
      expect(passwordUmum(value)).toBe(true);
      expect(passwordBaruError(value, null)).toMatch(/terlalu umum/);
    }
    expect(passwordUmum("kopi-tubruk-pagi")).toBe(false);
  });

  it("the schema also checks the confirmation", () => {
    const schema = passwordBaruSchema("ani");
    expect(schema.safeParse({ password: "kopi-tubruk-pagi", confirm: "kopi-tubruk-pagi" }).success).toBe(true);
    const mismatch = schema.safeParse({ password: "kopi-tubruk-pagi", confirm: "kopi-tubruk-sore" });
    expect(mismatch.error?.issues[0]?.message).toBe("Konfirmasi password tidak sama.");
    expect(schema.safeParse({ password: "ani", confirm: "ani" }).error?.issues[0]?.message).toBe("Password minimal 8 karakter.");
  });
});
