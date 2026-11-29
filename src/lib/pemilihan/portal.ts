import type { PemilihanErrorReason, PemilihanSaya } from "./types";

/**
 * Portal Jemaat side of Pemilihan (brief §18.3, §18.5–18.6; stage 14c).
 * Client-safe: what the caller may do with one election right now, and the
 * friendly wording for the ballot's errors. Shared by the Beranda card and
 * `/jemaat/pemilihan/[id]`, so both always agree.
 */

export type KeadaanPemilihan =
  /** Voted (mandiri or dibantu): show the receipt, never the choices. */
  | "sudah_memilih"
  /** Not a voter of this election (a candidate-only peserta). */
  | "bukan_pemilih"
  /** dibuka, but dibuka_pada hasn't come yet. */
  | "belum_mulai"
  /** dibuka and inside the window: the ballot. */
  | "bisa_memilih"
  /** dibuka but ditutup_pada has passed, or ditutup/diumumkan. */
  | "berakhir";

/**
 * The window is dibuka_pada (inclusive) to ditutup_pada (exclusive), as
 * `berikan_suara` checks it (stage 14a). The database decides in the end;
 * this only picks the page to show.
 */
export function keadaanPemilihan(pemilihan: PemilihanSaya, now: Date = new Date()): KeadaanPemilihan {
  if (pemilihan.sudahMemilih) return "sudah_memilih";
  if (!pemilihan.dapatMemilih) return "bukan_pemilih";
  if (pemilihan.status !== "dibuka") return "berakhir";
  const t = now.getTime();
  if (t < new Date(pemilihan.dibukaPada).getTime()) return "belum_mulai";
  if (t >= new Date(pemilihan.ditutupPada).getTime()) return "berakhir";
  return "bisa_memilih";
}

/**
 * What anyone who isn't a voter of an election sees on its pages (brief
 * §18.8): nothing about the election itself.
 */
export const BUKAN_PEMILIH = "Anda tidak terdaftar sebagai pemilih pada pemilihan ini.";

/** The ballot's path for one election. */
export function suratSuaraPath(id: string): string {
  return `/jemaat/pemilihan/${id}`;
}

/** The portal results path for one election (§18.6). */
export function hasilPortalPath(id: string): string {
  return `/jemaat/pemilihan/${id}/hasil`;
}

/** Errors after which the ballot can't be sent at all: the page switches to an information view. */
export const ALASAN_TERMINAL: ReadonlySet<PemilihanErrorReason> = new Set([
  "di_luar_jadwal",
  "bukan_pemilih",
  "tidak_ditemukan",
  "bukan_jemaat",
]);

/**
 * A friendly message for a failed ballot. "sudah_memilih" never reaches the
 * voter as an error (the receipt is shown instead). The database's own
 * message is kept only for the count error, which names the contest and the
 * limits; none of these name a choice.
 */
export function pesanSuaraRamah(reason: PemilihanErrorReason, pesanDatabase: string): string {
  switch (reason) {
    case "di_luar_jadwal":
      return "Pemungutan suara tidak sedang berlangsung, jadi suara Anda belum terkirim.";
    case "bukan_pemilih":
      return BUKAN_PEMILIH;
    case "tidak_ditemukan":
      return "Pemilihan ini tidak ditemukan.";
    case "bukan_jemaat":
      return "Akun ini belum terhubung ke data jemaat. Hubungi sekretariat gereja.";
    case "jumlah_pilihan":
      return `${pesanDatabase} Periksa lagi pilihan Anda.`;
    case "kandidat_tidak_valid":
    case "pilihan_ganda":
    case "tidak_valid":
      return "Ada pilihan yang tidak sesuai daftar calon. Muat ulang halaman, lalu periksa lagi pilihan Anda.";
    case "sudah_memilih":
      return "Anda sudah memberikan suara.";
    case "wajib_ganti_password":
      return "Ganti password sementara terlebih dahulu.";
    default:
      return "Suara Anda belum terkirim karena ada gangguan di server. Coba kirim lagi sebentar lagi.";
  }
}
