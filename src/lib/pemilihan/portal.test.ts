import { describe, expect, it } from "vitest";

import { pemilihanUntukKartu } from "@/components/jemaat-portal/pemilihan-kartu";

import { keadaanPemilihan, pesanSuaraRamah } from "./portal";
import type { PemilihanSaya } from "./types";

const BASE: PemilihanSaya = {
  id: "p1",
  nama: "Pemilihan Uji",
  periode: null,
  status: "dibuka",
  dibukaPada: "2026-12-07T01:00:00Z",
  ditutupPada: "2026-12-07T10:00:00Z",
  dapatMemilih: true,
  sudahMemilih: false,
  waktuMemilih: null,
  metode: null,
  hasilTersedia: false,
};
const at = (iso: string) => new Date(iso);

describe("keadaanPemilihan", () => {
  it("follows the window: start inclusive, end exclusive", () => {
    expect(keadaanPemilihan(BASE, at("2026-12-07T00:59:59Z"))).toBe("belum_mulai");
    expect(keadaanPemilihan(BASE, at("2026-12-07T01:00:00Z"))).toBe("bisa_memilih");
    expect(keadaanPemilihan(BASE, at("2026-12-07T09:59:59Z"))).toBe("bisa_memilih");
    expect(keadaanPemilihan(BASE, at("2026-12-07T10:00:00Z"))).toBe("berakhir");
  });

  it("puts voted first, then not a voter, then the status", () => {
    const now = at("2026-12-07T05:00:00Z");
    expect(keadaanPemilihan({ ...BASE, sudahMemilih: true, status: "diumumkan" }, now)).toBe("sudah_memilih");
    expect(keadaanPemilihan({ ...BASE, dapatMemilih: false }, now)).toBe("bukan_pemilih");
    expect(keadaanPemilihan({ ...BASE, status: "ditutup" }, now)).toBe("berakhir");
  });
});

describe("pemilihanUntukKartu", () => {
  const now = at("2026-12-07T05:00:00Z");
  it("lists open elections for voters, voted ones, and ones with results", () => {
    const list: PemilihanSaya[] = [
      { ...BASE, id: "open" },
      { ...BASE, id: "voted", sudahMemilih: true, waktuMemilih: "2026-12-07T03:00:00Z", metode: "mandiri" },
      { ...BASE, id: "candidate-only", dapatMemilih: false },
      { ...BASE, id: "closed", status: "ditutup" },
      { ...BASE, id: "announced", status: "diumumkan", hasilTersedia: true },
      { ...BASE, id: "window-over", ditutupPada: "2026-12-07T04:00:00Z" },
    ];
    expect(pemilihanUntukKartu(list, now).map((p) => p.id)).toEqual(["open", "voted", "announced"]);
  });

  it("never lists an election to someone who may not vote in it, results included (§18.8)", () => {
    const list: PemilihanSaya[] = [
      { ...BASE, id: "announced-candidate", status: "diumumkan", hasilTersedia: true, dapatMemilih: false },
      { ...BASE, id: "live-candidate", hasilTersedia: true, dapatMemilih: false },
    ];
    expect(pemilihanUntukKartu(list, now)).toEqual([]);
  });
});

describe("pesanSuaraRamah", () => {
  it("keeps the count message from the database and maps the rest", () => {
    expect(pesanSuaraRamah("jumlah_pilihan", "Pilih minimal 10 calon Penatua. Saat ini 9 dipilih.")).toBe(
      "Pilih minimal 10 calon Penatua. Saat ini 9 dipilih. Periksa lagi pilihan Anda.",
    );
    expect(pesanSuaraRamah("gagal", "connection reset")).not.toContain("connection");
    expect(pesanSuaraRamah("kandidat_tidak_valid", "x")).toMatch(/Muat ulang halaman/);
  });
});
