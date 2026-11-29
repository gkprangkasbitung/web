import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PemilihanInfo } from "@/components/jemaat-portal/pemilihan-info";
import { TabelPeringkat } from "@/components/pemilihan/tabel-peringkat";
import { requireJemaat } from "@/lib/auth/session";
import { loadHasilPemilihan, loadPemilihanAktifSaya, PemilihanError } from "@/lib/pemilihan/data";
import { BUKAN_PEMILIH } from "@/lib/pemilihan/portal";
import { KONTES_KODE, type HasilKandidat, type PemilihanSaya } from "@/lib/pemilihan/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Hasil Pemilihan" };

const BERANDA = { href: "/jemaat", label: "Kembali ke Beranda" };

/** The rows per contest, in ballot order, each still ranked as the database returned them. */
function perKontes(hasil: readonly HasilKandidat[]): { kode: string; nama: string; hasil: HasilKandidat[] }[] {
  return KONTES_KODE.map((kode) => {
    const rows = hasil.filter((h) => h.kontes === kode);
    return { kode, nama: rows[0]?.kontesNama ?? kode, hasil: rows };
  }).filter((group) => group.hasil.length > 0);
}

/**
 * `/jemaat/pemilihan/[id]/hasil` (brief §18.6, §18.8): the ranked tally
 * from portal.hasil_pemilihan, which returns rows only when the portal may
 * show them (announced, or open/closed with the panitia's switch on). Only
 * the election's voters see it (stage 14e, on request): anyone else, and an
 * unknown id, gets "Anda tidak terdaftar sebagai pemilih".
 */
export default async function HasilPemilihanPage({ params }: { params: Promise<{ id: string }> }) {
  await requireJemaat();
  const { id } = await params;
  const supabase = await createClient();

  // Brief §18.8: only a voter of this election sees anything about it.
  let pemilihan: PemilihanSaya | null;
  try {
    pemilihan = (await loadPemilihanAktifSaya(supabase)).find((p) => p.id === id) ?? null;
  } catch {
    return (
      <PemilihanInfo judul="Gagal memuat hasil" tautan={[BERANDA]}>
        <p>Muat ulang halaman ini. Kalau masih gagal, coba lagi beberapa saat lagi.</p>
      </PemilihanInfo>
    );
  }
  if (!pemilihan || !pemilihan.dapatMemilih) {
    return (
      <PemilihanInfo judul={BUKAN_PEMILIH} tautan={[BERANDA]}>
        <p>Jika menurut Anda ini keliru, hubungi panitia pemilihan.</p>
      </PemilihanInfo>
    );
  }

  let hasil: HasilKandidat[];
  try {
    hasil = await loadHasilPemilihan(supabase, id);
  } catch (error) {
    if (error instanceof PemilihanError && error.reason === "tidak_ditemukan") notFound();
    return (
      <PemilihanInfo judul="Gagal memuat hasil" tautan={[BERANDA]}>
        <p>Muat ulang halaman ini. Kalau masih gagal, coba lagi beberapa saat lagi.</p>
      </PemilihanInfo>
    );
  }

  const grup = perKontes(hasil);
  const sementara = pemilihan.status !== "diumumkan";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium tracking-[0.08em] text-primary uppercase">Hasil Pemilihan</span>
        <h1 className="font-serif text-3xl leading-tight font-normal tracking-tight sm:text-4xl">
          {pemilihan.nama}
        </h1>
        {pemilihan.periode && <p className="text-base text-muted-foreground">Periode {pemilihan.periode}</p>}
      </div>

      {grup.length === 0 ? (
        <PemilihanInfo judul="Hasil belum tersedia" tautan={[BERANDA]}>
          <p>Hasil akan ditampilkan setelah diumumkan.</p>
        </PemilihanInfo>
      ) : (
        <>
          {sementara && (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-base text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-200">
              Hasil sementara. Hasil resmi diumumkan oleh panitia pemilihan.
            </p>
          )}
          {grup.map((g) => (
            <TabelPeringkat key={g.kode} judul={g.nama} hasil={g.hasil} />
          ))}
          <Link href="/jemaat" className="text-base font-medium text-primary underline-offset-4 hover:underline">
            Kembali ke Beranda
          </Link>
        </>
      )}
    </div>
  );
}
