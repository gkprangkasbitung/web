import { fileStampWib } from "@/lib/dates";

/**
 * The account list export (brief §18.8, stage 14f): pure helpers shared by
 * the Excel and PDF writers (`akun-ekspor-xlsx.ts`, `akun-ekspor-pdf.ts`,
 * both loaded on demand in the browser). The data comes only from the
 * batch responses the page holds in memory; nothing here talks to the
 * server, and nothing is stored.
 */

/** One account's login details, as a batch response returned them once. */
export type AkunEkspor = {
  nama: string;
  username: string;
  password: string;
  /** When the temporary password expires (ISO). */
  berlakuSampai?: string;
  /** The sheet/wilayah of the import. */
  kelompok?: string | null;
};

export type FormatEkspor = "xlsx" | "pdf";

export const LABEL_FORMAT: Record<FormatEkspor, string> = { xlsx: "Excel", pdf: "PDF" };

export const TANPA_KELOMPOK = "Tanpa kelompok";

export const PERINGATAN_EKSPOR =
  "RAHASIA: berisi password sementara. Simpan di tempat aman, jangan dibagikan, dan hapus file ini setelah semua slip diserahkan.";

export const SERAHKAN = "Serahkan langsung kepada yang bersangkutan.";

/** Accounts per sheet/wilayah, each sorted by name; "Tanpa kelompok" last (brief §18.8). */
export function kelompokkanAkun<T extends AkunEkspor>(accounts: readonly T[]): { kelompok: string; accounts: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const account of accounts) {
    const key = account.kelompok || TANPA_KELOMPOK;
    groups.set(key, [...(groups.get(key) ?? []), account]);
  }
  const collator = new Intl.Collator("id", { sensitivity: "base", numeric: true });
  return [...groups.entries()]
    .sort(([a], [b]) => (a === TANPA_KELOMPOK ? 1 : b === TANPA_KELOMPOK ? -1 : collator.compare(a, b)))
    .map(([kelompok, list]) => ({ kelompok, accounts: [...list].sort((x, y) => collator.compare(x.nama, y.nama)) }));
}

/**
 * A cell value that a spreadsheet (or a CSV made from this file later)
 * could read as a formula — starting with = + - @, a tab, or a carriage
 * return, after any leading spaces — gets a leading apostrophe, so it stays
 * plain text (OWASP CSV injection).
 */
export function escapeFormula(value: string): string {
  return /^\s*[=+\-@\t\r＝＋－＠]/.test(value) ? `'${value}` : value;
}

function slug(value: string): string {
  const slugged = value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slugged || "pemilihan";
}

/** akun-portal-{pemilihan}-{YYYYMMDD-HHmm}.{xlsx|pdf}, the time in WIB. */
export function namaFileEkspor(pemilihanNama: string, format: FormatEkspor, now: Date = new Date()): string {
  return `akun-portal-${slug(pemilihanNama)}-${fileStampWib(now)}.${format}`;
}

/** Hands a generated file to the browser as a download; the object URL is revoked right after. */
export function unduhBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = "noopener";
    anchor.style.display = "none";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    // Give the browser a moment to start the download before the URL goes.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
