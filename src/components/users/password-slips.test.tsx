import { describe, expect, it } from "vitest";

import { kelompokkanSlip } from "./password-slips";

describe("kelompokkanSlip (stage 14e)", () => {
  it("groups the slips per sheet/wilayah, each sorted by name, ungrouped last", () => {
    const slip = (nama: string, kelompok: string | null) => ({ nama, username: nama.toLowerCase(), password: "x", kelompok });
    const groups = kelompokkanSlip([
      slip("Yohanes", "Wil. 2"),
      slip("Budi", "Wil. 10"),
      slip("Andi", "Wil. 2"),
      slip("Citra", null),
      slip("Ani", "Wil. 1"),
    ]);
    expect(groups.map((g) => [g.kelompok, g.accounts.map((a) => a.nama)])).toEqual([
      ["Wil. 1", ["Ani"]],
      ["Wil. 2", ["Andi", "Yohanes"]],
      ["Wil. 10", ["Budi"]],
      ["Tanpa kelompok", ["Citra"]],
    ]);
  });
});
