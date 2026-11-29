import { z } from "zod";

import { isoDateSchema, TIME_PATTERN } from "@/lib/dates";

import type { KategoriImpor, Tanda } from "./impor";
import type { HasilKandidat, HasilPartisipasi, PemilihanStatus } from "./types";

/** What the live results page polls (GET /api/admin/pemilihan/[id]/hasil). */
export type HasilLive = {
  status: PemilihanStatus;
  tampilkanHasil: boolean;
  partisipasi: HasilPartisipasi;
  /** Null without pemilihan_hasil:read. */
  suara: HasilKandidat[] | null;
  /** When the server read it (ISO). */
  waktu: string;
};

/**
 * The panitia's pages (brief §18.4, stage 14b): row shapes and input
 * schemas. Client-safe; the loaders are in `admin-data.ts`, the routes in
 * `lib/pemilihan-routes.ts`.
 */

export type PemilihanRow = {
  id: string;
  nama: string;
  periode: string | null;
  status: PemilihanStatus;
  dibukaPada: string | null;
  ditutupPada: string | null;
  tampilkanHasil: boolean;
  waktuDibuka: string | null;
  waktuDitutup: string | null;
  waktuDiumumkan: string | null;
  createdAt: string;
  /** Days a temporary password from this election's import stays valid (§18.8). */
  masaBerlakuHari: number;
  totalPemilih: number;
  sudahMemilih: number;
  persen: number;
  barisBelumBeres: number;
};

export type Pencatat = {
  dibuatOleh: string | null;
  dibukaOleh: string | null;
  ditutupOleh: string | null;
  diumumkanOleh: string | null;
};

export type BarisImporRow = {
  id: string;
  urutan: number;
  sumber: string;
  kelompokWilayah: string;
  baris: number;
  nomor: string | null;
  nama: string;
  domisili: string | null;
  tandaMemilih: Tanda;
  tandaDipilih: Tanda;
  tandaTidakDipilih: Tanda;
  usia: string | null;
  keterangan: string | null;
  kategori: KategoriImpor;
  calonJemaatIds: string[];
  catatan: string[];
  jemaatId: string | null;
  dapatMemilih: boolean | null;
  dapatDipilih: boolean | null;
  perluKonfirmasiMemilih: boolean;
  dikeluarkan: boolean;
  beres: boolean;
};

export type PesertaRow = {
  jemaatId: string;
  namaTampilan: string;
  dapatMemilih: boolean;
  dapatDipilih: boolean;
  kelompokWilayah: string | null;
  keterangan: string | null;
  alasanTidakDapatDipilih: string | null;
  punyaAkun: boolean;
  /** The account's id, only for a jemaat-only account (the kind the panitia may reset). */
  akunJemaatId: string | null;
  username: string | null;
};

/** The election as the assisted-voting page shows it. */
export type PemilihanBantu = {
  id: string;
  nama: string;
  periode: string | null;
  status: PemilihanStatus;
  dibukaPada: string | null;
  ditutupPada: string | null;
};

/** A voter the panitia may assist: not voted yet, not the panitia's own record. */
export type PemilihBantu = { jemaatId: string; namaTampilan: string; kelompokWilayah: string | null };

/** A jemaat the panitia can match a row to: Domisili's hint shows alamat and wilayah. */
export type JemaatPilihan = {
  id: string;
  nama: string;
  alamat: string | null;
  wilayah: string | null;
  /** Already has a Portal Jemaat account (the preview's "N akun akan dibuat"). */
  punyaAkun: boolean;
};

/** A wilayah a sheet's new jemaat records can be put in (brief §18.8). */
export type WilayahPilihan = { id: string; nama: string };

/** Account status per peserta of an import (brief §18.8, stage 14e). */
export const STATUS_AKUN = ["menunggu", "dibuat", "sudah_ada", "gagal"] as const;
export type StatusAkun = (typeof STATUS_AKUN)[number];

export const LABEL_STATUS_AKUN: Record<StatusAkun, string> = {
  menunggu: "Menunggu",
  dibuat: "Dibuat",
  sudah_ada: "Sudah ada",
  gagal: "Gagal",
};

export type AkunImporRow = {
  jemaatId: string;
  namaTampilan: string;
  kelompokWilayah: string | null;
  status: StatusAkun;
  error: string | null;
  diprosesPada: string | null;
};

/** Whether an account run is going for the election (its lease hasn't lapsed). */
export type ProsesAkun = { berjalan: boolean; berlakuSampai: string | null };

export type RingkasanAkun = Record<StatusAkun, number>;

export function ringkasAkun(rows: readonly Pick<AkunImporRow, "status">[]): RingkasanAkun {
  const out: RingkasanAkun = { menunggu: 0, dibuat: 0, sudah_ada: 0, gagal: 0 };
  for (const row of rows) out[row.status] += 1;
  return out;
}

/** One new or reset account, once, for the slips. Never stored. */
export type AkunSlip = {
  jemaatId: string;
  nama: string;
  kelompok: string | null;
  username: string;
  password: string;
  berlakuSampai: string;
  disesuaikan: boolean;
};

/** POST /api/admin/pemilihan/[id]/akun/proses: one batch of the run. */
export type HasilBatchAkun = {
  token: string;
  /** No rows left for this run: the lease is released. */
  selesai: boolean;
  akun: AkunSlip[];
  gagal: { jemaatId: string; nama: string; error: string }[];
  ringkasan: RingkasanAkun;
  /** A follow-up write failed after the accounts were made (they exist; the passwords are still here). */
  peringatan: string | null;
};

/** POST /api/admin/pemilihan/[id]/akun/reset: one chunk of the bulk reset. */
export type HasilResetAkun = { akun: AkunSlip[]; gagal: { nama: string; error: string }[] };

/** GET /api/admin/pemilihan/[id]/akun/belum-login. */
export type AkunBelumLogin = { userId: string; nama: string; kelompok: string | null };

/** What still keeps a row from being resolved, in the panitia's words. Empty when resolved or left out. */
export function masalahBaris(row: BarisImporRow): string[] {
  if (row.dikeluarkan) return [];
  const masalah: string[] = [];
  if (!row.jemaatId) masalah.push("Pilih jemaat yang dimaksud.");
  if (row.dapatDipilih === null) masalah.push("Tentukan Dapat Dipilih atau Tidak Dapat Dipilih.");
  if (row.dapatMemilih === null) masalah.push("Tentukan Dapat Memilih.");
  else if (row.perluKonfirmasiMemilih) masalah.push("Dapat Memilih kosong: konfirmasi.");
  return masalah;
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

const INVALID = "Data yang dikirim tidak valid.";

const jadwalSchema = z
  .object({ tanggal: isoDateSchema, jam: z.string().regex(TIME_PATTERN, "Jam tidak valid.") })
  .nullable();

/** Create / edit an election (draft only). The schedule is in WIB; both ends or neither. */
export const pemilihanInputSchema = z
  .strictObject(
    {
      nama: z.string({ error: "Nama wajib diisi." }).trim().min(1, "Nama wajib diisi.").max(200, "Nama maksimal 200 karakter."),
      periode: z
        .string()
        .trim()
        .max(50, "Periode maksimal 50 karakter.")
        .nullish()
        .transform((value) => value || null),
      dibuka: jadwalSchema,
      ditutup: jadwalSchema,
    },
    { error: INVALID },
  )
  .superRefine((value, ctx) => {
    if ((value.dibuka === null) !== (value.ditutup === null)) {
      ctx.addIssue({ code: "custom", message: "Isi jadwal dibuka dan ditutup, atau kosongkan keduanya." });
      return;
    }
    if (value.dibuka && value.ditutup) {
      const a = `${value.dibuka.tanggal}T${value.dibuka.jam}`;
      const b = `${value.ditutup.tanggal}T${value.ditutup.jam}`;
      if (a >= b) ctx.addIssue({ code: "custom", message: "Jadwal ditutup harus setelah jadwal dibuka." });
    }
  });

export type PemilihanInput = z.input<typeof pemilihanInputSchema>;

export const STATUS_AKSI = ["buka", "tutup", "umumkan"] as const;
export type StatusAksi = (typeof STATUS_AKSI)[number];

/** Which status an action moves from and to. */
export const STATUS_TRANSISI: Record<StatusAksi, { dari: PemilihanStatus; ke: PemilihanStatus }> = {
  buka: { dari: "draft", ke: "dibuka" },
  tutup: { dari: "dibuka", ke: "ditutup" },
  umumkan: { dari: "ditutup", ke: "diumumkan" },
};

export const statusInputSchema = z.strictObject({ aksi: z.enum(STATUS_AKSI, { error: INVALID }) }, { error: INVALID });

export const tampilkanHasilInputSchema = z.strictObject({ aktif: z.boolean({ error: INVALID }) }, { error: INVALID });

const tanda = z.enum(["ya", "tidak", "kosong", "tidak_dikenal"]);
const teks = (max: number) => z.string().max(max, INVALID);

/** One row as the preview built it, sent back to be committed (commit_impor_peserta re-derives the values). */
export const barisImporInputSchema = z.strictObject({
  sumber: teks(300).min(1, INVALID),
  kelompokWilayah: teks(100).min(1, INVALID),
  baris: z.number().int().min(1).max(1_000_000),
  nomor: teks(20).nullable(),
  nama: teks(200).min(1, INVALID),
  domisili: teks(300).nullable(),
  tandaMemilih: tanda,
  tandaDipilih: tanda,
  tandaTidakDipilih: tanda,
  usia: teks(20).nullable(),
  keterangan: teks(500).nullable(),
  kategori: z.enum(["cocok", "ambigu", "tidak_ditemukan", "error"]),
  calonJemaatIds: z.array(z.uuid()).max(50),
  jemaatId: z.uuid().nullable(),
  catatan: z.array(teks(300)).max(10),
});

export const MAKS_BARIS_IMPOR = 5000;

/** Status keanggotaan a new jemaat record may get (the same values as Data Jemaat). */
const STATUS_KEANGGOTAAN_BARU = ["simpatisan", "baptis_anak", "sidi", "anggota_penuh"] as const;

const keputusanSchema = z.discriminatedUnion(
  "jenis",
  [
    z.strictObject({ jenis: z.literal("pakai"), jemaatId: z.uuid({ error: INVALID }) }),
    z.strictObject({ jenis: z.literal("baru") }),
    z.strictObject({ jenis: z.literal("keluarkan") }),
  ],
  { error: INVALID },
);

/** A previewed row with the panitia's decision (brief §18.8). */
export const barisCommitInputSchema = barisImporInputSchema.extend({
  pilihan: keputusanSchema,
  dapatMemilih: z.boolean().nullable(),
  dapatDipilih: z.boolean().nullable(),
});

/** POST /api/admin/pemilihan/[id]/impor: the whole import, decided. */
export const commitImporInputSchema = z.strictObject(
  {
    baris: z
      .array(barisCommitInputSchema, { error: INVALID })
      .min(1, "Tidak ada baris peserta untuk diimpor.")
      .max(MAKS_BARIS_IMPOR, `Maksimal ${MAKS_BARIS_IMPOR} baris peserta sekali impor.`),
    /** Sheet → wilayah for the new jemaat records; null = tanpa wilayah. */
    wilayah: z
      .array(z.strictObject({ kelompokWilayah: teks(100).min(1, INVALID), wilayahId: z.uuid({ error: INVALID }).nullable() }), {
        error: INVALID,
      })
      .max(500, INVALID),
    statusKeanggotaan: z.enum(STATUS_KEANGGOTAAN_BARU, { error: "Status keanggotaan tidak dikenal." }),
    masaBerlakuHari: z
      .number({ error: "Masa berlaku password sementara harus 1–365 hari." })
      .int("Masa berlaku password sementara harus 1–365 hari.")
      .min(1, "Masa berlaku password sementara harus 1–365 hari.")
      .max(365, "Masa berlaku password sementara harus 1–365 hari."),
  },
  { error: INVALID },
);

export type CommitImporInput = z.infer<typeof commitImporInputSchema>;

export type HasilCommitImpor = { cocok: number; baru: number; dikeluarkan: number; peserta: number; akun: number };

export const MASA_BERLAKU_DEFAULT = 30;

/** One batch of the account run, at most this many accounts. */
export const AKUN_BATCH = 20;

export const prosesAkunInputSchema = z.strictObject(
  {
    token: z.uuid({ error: INVALID }).optional(),
    mode: z.enum(["menunggu", "gagal"], { error: INVALID }).default("menunggu"),
  },
  { error: INVALID },
);

export const resetAkunInputSchema = z.strictObject(
  {
    userIds: z
      .array(z.uuid({ error: INVALID }), { error: INVALID })
      .min(1, INVALID)
      .max(AKUN_BATCH, INVALID)
      .refine((ids) => new Set(ids).size === ids.length, INVALID),
  },
  { error: INVALID },
);

/**
 * POST /api/admin/pemilihan/[id]/akun/ekspor: only that an export happened
 * (format and count) for the activity log; never its contents (§18.8).
 */
export const eksporAkunInputSchema = z.strictObject(
  {
    format: z.enum(["xlsx", "pdf"], { error: INVALID }),
    jumlah: z.number({ error: INVALID }).int(INVALID).min(1, INVALID).max(10_000, INVALID),
  },
  { error: INVALID },
);

/** Resolving one imported row; an omitted field stays as it is. */
export const perbaruiBarisInputSchema = z
  .strictObject(
    {
      jemaatId: z.uuid({ error: INVALID }).optional(),
      dapatMemilih: z.boolean({ error: INVALID }).optional(),
      dapatDipilih: z.boolean({ error: INVALID }).optional(),
      dikeluarkan: z.boolean({ error: INVALID }).optional(),
    },
    { error: INVALID },
  )
  .refine((value) => Object.values(value).some((v) => v !== undefined), INVALID);

export type PerbaruiBarisInput = z.infer<typeof perbaruiBarisInputSchema>;

/** File limits for the import (each file, and how many at once). Panitia lists are a few dozen KB. */
export const IMPOR_FILE = { maxBytes: 1024 * 1024, maxFiles: 10, totalBytes: 4 * 1024 * 1024 } as const;
