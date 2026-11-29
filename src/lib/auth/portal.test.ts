import { describe, expect, it } from "vitest";

import { homePath, isJemaat, isStaff, passwordSementaraKedaluwarsa } from "./portal";

describe("portal access (stage 11f)", () => {
  it("staff = at least one role, jemaat = a linked jemaat", () => {
    expect(isStaff({ roles: [{ id: "r" }] })).toBe(true);
    expect(isStaff({ roles: [] })).toBe(false);
    expect(isJemaat({ jemaatId: "j" })).toBe(true);
    expect(isJemaat({ jemaatId: null })).toBe(false);
  });

  it("sends staff to /admin first, a jemaat-only account to /jemaat, and anyone else nowhere", () => {
    expect(homePath({ roles: ["r"], jemaatId: "j" })).toBe("/admin");
    expect(homePath({ roles: ["r"], jemaatId: null })).toBe("/admin");
    expect(homePath({ roles: [], jemaatId: "j" })).toBe("/jemaat");
    expect(homePath({ roles: [], jemaatId: null })).toBeNull();
  });
});

describe("passwordSementaraKedaluwarsa (stage 14e)", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  it("is true only while a temporary password is in use and its time has passed", () => {
    expect(passwordSementaraKedaluwarsa({ wajibGantiPassword: true, passwordSementaraBerlakuSampai: "2026-11-30T23:59:59Z" }, now)).toBe(true);
    expect(passwordSementaraKedaluwarsa({ wajibGantiPassword: true, passwordSementaraBerlakuSampai: "2026-12-01T00:00:00Z" }, now)).toBe(true);
    expect(passwordSementaraKedaluwarsa({ wajibGantiPassword: true, passwordSementaraBerlakuSampai: "2026-12-01T00:00:01Z" }, now)).toBe(false);
    expect(passwordSementaraKedaluwarsa({ wajibGantiPassword: false, passwordSementaraBerlakuSampai: "2026-11-01T00:00:00Z" }, now)).toBe(false);
    expect(passwordSementaraKedaluwarsa({ wajibGantiPassword: true, passwordSementaraBerlakuSampai: null }, now)).toBe(false);
  });
});
