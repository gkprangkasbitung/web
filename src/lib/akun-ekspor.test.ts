import { inflateSync } from "node:zlib";

import PizZip from "pizzip";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { escapeFormula, kelompokkanAkun, namaFileEkspor, PERINGATAN_EKSPOR, SERAHKAN } = await import("./akun-ekspor");
const { KOLOM, namaSheet, xlsxBytes, xlsxParts } = await import("./akun-ekspor-xlsx");
const { pdfBytes } = await import("./akun-ekspor-pdf");
const { readXlsx } = await import("./pemilihan/xlsx");

const BERLAKU = "2026-12-29T03:04:00.000Z"; // 29 Des 2026, 10.04 WIB

const AKUN = [
  { nama: "Bpk. Yohanes Santoso", username: "yohanes.santoso", password: "00123456", berlakuSampai: BERLAKU, kelompok: "Wilayah 2" },
  { nama: '=HYPERLINK("http://evil.example","klik")', username: "hyper.link", password: "k7m2p9q3r4s5", berlakuSampai: BERLAKU, kelompok: "Wilayah 1" },
  { nama: "Ibu Ani", username: "ani", password: "a2b3c4d5e6f7", berlakuSampai: BERLAKU, kelompok: "Wilayah 1" },
  { nama: "Sdr. Tanpa Kelompok", username: "tanpa.kelompok", password: "z9y8x7w6v5u4", berlakuSampai: BERLAKU, kelompok: null },
];

describe("escapeFormula (CSV/formula injection)", () => {
  it("prefixes values a spreadsheet would read as a formula", () => {
    for (const value of ["=1+1", "+62812", "-2", "@SUM(A1)", "\t=1", "\r=1", "  =1", "＝1"]) {
      expect(escapeFormula(value)).toBe(`'${value}`);
    }
  });
  it("leaves ordinary names alone", () => {
    for (const value of ["Yohanes", "Bpk. A-B", "O'Neil", "Ani = Budi"]) expect(escapeFormula(value)).toBe(value);
  });
});

describe("namaFileEkspor", () => {
  it("akun-portal-{pemilihan}-{YYYYMMDD-HHmm} in WIB", () => {
    // 2026-11-29 17:30 UTC is already 2026-11-30 00:30 WIB.
    const now = new Date("2026-11-29T17:30:00Z");
    expect(namaFileEkspor("Pemilihan Majelis 2027–2031", "xlsx", now)).toBe("akun-portal-pemilihan-majelis-2027-2031-20261130-0030.xlsx");
    expect(namaFileEkspor("Pemilihan Majelis 2027–2031", "pdf", now)).toBe("akun-portal-pemilihan-majelis-2027-2031-20261130-0030.pdf");
    expect(namaFileEkspor("///", "pdf", now)).toBe("akun-portal-pemilihan-20261130-0030.pdf");
  });
});

describe("kelompokkanAkun", () => {
  it("groups per kelompok, sorted, names sorted, Tanpa kelompok last", () => {
    expect(kelompokkanAkun(AKUN).map((g) => [g.kelompok, g.accounts.map((a) => a.username)])).toEqual([
      ["Wilayah 1", ["hyper.link", "ani"]],
      ["Wilayah 2", ["yohanes.santoso"]],
      ["Tanpa kelompok", ["tanpa.kelompok"]],
    ]);
  });
});

describe("XLSX export", () => {
  it("one sheet per kelompok, warning on top, the columns, and every value read back as text", () => {
    const sheets = readXlsx(xlsxBytes(AKUN));
    expect(sheets.map((s) => s.name)).toEqual(["Wilayah 1", "Wilayah 2", "Tanpa kelompok"]);
    const w2 = sheets[1]!;
    expect(w2.rows[0]![0]).toBe(PERINGATAN_EKSPOR);
    expect(w2.rows[2]).toEqual([...KOLOM]);
    expect(w2.rows[3]).toEqual(["1", "Bpk. Yohanes Santoso", "yohanes.santoso", "00123456", "29 Des 2026, 10.04 WIB"]);
  });

  it('keeps "00123456" as the text 00123456: inline string, Text format, never a number cell', () => {
    const sheet = xlsxParts(AKUN)["xl/worksheets/sheet2.xml"]!;
    const cell = sheet.match(/<c r="D4"[^>]*>.*?<\/c>/)?.[0];
    expect(cell).toBe('<c r="D4" t="inlineStr" s="1"><is><t xml:space="preserve">00123456</t></is></c>');
    // Every cell in the workbook is an inline string, and no cell has a formula or a bare value.
    for (const [path, xml] of Object.entries(xlsxParts(AKUN))) {
      if (!path.startsWith("xl/worksheets/")) continue;
      const cells = xml.match(/<c [^>]*>/g) ?? [];
      expect(cells.length).toBeGreaterThan(0);
      for (const c of cells) expect(c).toMatch(/t="inlineStr"/);
      expect(xml).not.toMatch(/<f[ >]/);
      expect(xml).not.toMatch(/<v>/);
    }
    // Style 1–3 all use numFmtId 49 ("@", Text).
    const styles = xlsxParts(AKUN)["xl/styles.xml"]!;
    expect(styles.match(/numFmtId="49"/g)).toHaveLength(3);
  });

  it('escapes a name like =HYPERLINK(...) and XML-escapes it', () => {
    const w1 = readXlsx(xlsxBytes(AKUN))[0]!;
    expect(w1.rows[3]![1]).toBe(`'=HYPERLINK("http://evil.example","klik")`);
    const xml = xlsxParts(AKUN)["xl/worksheets/sheet1.xml"]!;
    expect(xml).toContain("'=HYPERLINK(&quot;http://evil.example&quot;,&quot;klik&quot;)");
    expect(xml).not.toContain("<f>");
    expect(new PizZip(xlsxBytes(AKUN)).file(/hyperlink/i)).toHaveLength(0);
  });

  it("sheet names follow Excel's rules and stay unique", () => {
    const taken = new Set<string>();
    expect(namaSheet("Wilayah: A/B [1]?", taken)).toBe("Wilayah A B 1");
    expect(namaSheet("wilayah a b 1", taken)).toBe("wilayah a b 1 (2)");
    expect(namaSheet("'x'", taken)).toBe("x");
    expect(namaSheet("A".repeat(40), taken)).toHaveLength(31);
    expect(namaSheet("A".repeat(40), taken)).toBe(`${"A".repeat(27)} (2)`);
    expect(namaSheet("   ", taken)).toBe("Sheet");
  });

  it("drops characters XML can't hold instead of writing a broken file", () => {
    const sheets = readXlsx(xlsxBytes([{ ...AKUN[0]!, nama: "Ani\u0007 Budi" }]));
    expect(sheets[0]!.rows[3]![1]).toBe("Ani Budi");
  });
});

/** The text a pdf-lib file draws: its content streams inflated, and the hex strings inside decoded. */
function pdfText(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes).toString("latin1");
  const texts: string[] = [];
  const stream = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = stream.exec(raw))) {
    const start = match.index + match[0].length;
    const end = raw.indexOf("endstream", start);
    const chunk = Buffer.from(raw.slice(start, end), "latin1");
    let content: string;
    try {
      content = inflateSync(chunk).toString("latin1");
    } catch {
      content = chunk.toString("latin1");
    }
    for (const hex of content.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) texts.push(Buffer.from(hex[1]!, "hex").toString("latin1"));
  }
  return texts.join("\n");
}

describe("PDF export", () => {
  it("has the table per kelompok, the slips with the hand-over line, and the notice", async () => {
    const bytes = await pdfBytes(AKUN, { pemilihanNama: "Pemilihan Uji", origin: "https://gkp.example", now: new Date(BERLAKU) });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const text = pdfText(bytes);
    expect(text).toContain("Daftar Akun Portal Jemaat");
    expect(text).toContain("Pemilihan Uji");
    for (const label of KOLOM) expect(text).toContain(label);
    for (const kelompok of ["Wilayah 1 · 2 akun", "Wilayah 2 · 1 akun", "Tanpa kelompok · 1 akun"]) expect(text).toContain(kelompok);
    expect(text).toContain("Slip potong · Wilayah 1");
    for (const akun of AKUN) {
      expect(text).toContain(akun.username);
      // Table and slip.
      expect(text.split(akun.password).length - 1).toBe(2);
    }
    expect(text).toContain("00123456");
    expect(text.split(SERAHKAN).length - 1).toBe(AKUN.length);
    expect(text).toContain("29 Des 2026, 10.04 WIB");
    expect(text).toContain("https://gkp.example/portal/masuk");
    expect(text).toContain("RAHASIA");
    expect(text).toContain("Halaman 1 dari");
  });

  it("writes names outside WinAnsi without failing", async () => {
    const bytes = await pdfBytes([{ ...AKUN[0]!, nama: "Ŝtefan Nguyễn 李" }], { pemilihanNama: "Uji", origin: "https://x.example" });
    const text = pdfText(bytes);
    expect(text).toContain("Stefan Nguyen ?");
  });
});
