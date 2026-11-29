import type { Metadata } from "next";

import { PemilihanInfo, TandaTerimaSuara, type TautanInfo } from "@/components/jemaat-portal/pemilihan-info";
import { SuratSuaraPortal } from "@/components/jemaat-portal/surat-suara-portal";
import { requireJemaat } from "@/lib/auth/session";
import { formatTimestampLong } from "@/lib/dates";
import { loadKandidat, loadKontes, loadPemilihanAktifSaya, PemilihanError } from "@/lib/pemilihan/data";
import { hasilPortalPath, keadaanPemilihan, pesanSuaraRamah } from "@/lib/pemilihan/portal";
import type { Kandidat, Kontes, PemilihanSaya } from "@/lib/pemilihan/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pemilihan Majelis" };

const BERANDA: TautanInfo = { href: "/jemaat", label: "Kembali ke Beranda" };

function Judul({ pemilihan }: { pemilihan: PemilihanSaya | null }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium tracking-[0.08em] text-primary uppercase">Pemilihan Majelis</span>
      <h1 className="font-serif text-3xl leading-tight font-normal tracking-tight sm:text-4xl">
        {pemilihan?.nama ?? "Pemilihan Majelis"}
      </h1>
      {pemilihan && (
        <p className="text-base text-muted-foreground">
          {pemilihan.periode ? `Periode ${pemilihan.periode} · ` : ""}Ditutup {formatTimestampLong(pemilihan.ditutupPada)}
        </p>
      )}
    </div>
  );
}

function Halaman({ pemilihan, children }: { pemilihan: PemilihanSaya | null; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <Judul pemilihan={pemilihan} />
      {children}
    </div>
  );
}

function tautanUntuk(pemilihan: PemilihanSaya): TautanInfo[] {
  return pemilihan.hasilTersedia ? [{ href: hasilPortalPath(pemilihan.id), label: "Lihat hasil" }, BERANDA] : [BERANDA];
}

/**
 * `/jemaat/pemilihan/[id]` (brief §18.3): the ballot for a voter while the
 * election is open; otherwise an information page (not open yet, closed,
 * not a voter, unknown election), or the receipt once voted. What the
 * caller may see comes from portal.pemilihan_aktif_saya / portal.kandidat
 * with their own session; the database checks everything again on send.
 */
export default async function PemilihanPage({ params }: { params: Promise<{ id: string }> }) {
  await requireJemaat();
  const { id } = await params;
  const supabase = await createClient();

  let pemilihan: PemilihanSaya | null;
  try {
    pemilihan = (await loadPemilihanAktifSaya(supabase)).find((p) => p.id === id) ?? null;
  } catch {
    return (
      <Halaman pemilihan={null}>
        <PemilihanInfo judul="Gagal memuat pemilihan" tautan={[BERANDA]}>
          <p>Muat ulang halaman ini. Kalau masih gagal, coba lagi beberapa saat lagi.</p>
        </PemilihanInfo>
      </Halaman>
    );
  }

  if (!pemilihan) {
    return (
      <Halaman pemilihan={null}>
        <PemilihanInfo judul="Pemilihan tidak tersedia" tautan={[BERANDA]}>
          <p>Pemilihan ini tidak ditemukan, belum dibuka, atau Anda tidak terdaftar sebagai peserta.</p>
        </PemilihanInfo>
      </Halaman>
    );
  }

  const keadaan = keadaanPemilihan(pemilihan);
  if (keadaan === "sudah_memilih" && pemilihan.waktuMemilih) {
    return (
      <Halaman pemilihan={pemilihan}>
        <TandaTerimaSuara waktu={pemilihan.waktuMemilih} metode={pemilihan.metode} tautan={tautanUntuk(pemilihan)} />
      </Halaman>
    );
  }
  if (keadaan === "bukan_pemilih") {
    return (
      <Halaman pemilihan={pemilihan}>
        <PemilihanInfo judul="Anda tidak terdaftar sebagai pemilih" tautan={tautanUntuk(pemilihan)}>
          <p>Nama Anda ada dalam daftar peserta, tetapi tidak sebagai pemilih pada pemilihan ini.</p>
          <p>Jika menurut Anda ini keliru, hubungi panitia pemilihan.</p>
        </PemilihanInfo>
      </Halaman>
    );
  }
  if (keadaan === "belum_mulai") {
    return (
      <Halaman pemilihan={pemilihan}>
        <PemilihanInfo judul="Pemungutan suara belum dimulai" tautan={[BERANDA]}>
          <p>Anda dapat memberikan suara mulai {formatTimestampLong(pemilihan.dibukaPada)}.</p>
        </PemilihanInfo>
      </Halaman>
    );
  }
  if (keadaan === "berakhir") {
    return (
      <Halaman pemilihan={pemilihan}>
        <PemilihanInfo judul="Pemungutan suara sudah ditutup" tautan={tautanUntuk(pemilihan)}>
          <p>Waktu untuk memberikan suara pada pemilihan ini sudah berakhir.</p>
          {!pemilihan.hasilTersedia && <p>Hasil akan ditampilkan setelah diumumkan.</p>}
        </PemilihanInfo>
      </Halaman>
    );
  }

  let data: { kontes: Kontes[]; kandidat: Kandidat[] };
  try {
    const [kontes, kandidat] = await Promise.all([loadKontes(supabase), loadKandidat(supabase, id)]);
    data = { kontes, kandidat };
  } catch (error) {
    const message =
      error instanceof PemilihanError
        ? pesanSuaraRamah(error.reason, error.message)
        : "Muat ulang halaman ini. Kalau masih gagal, coba lagi beberapa saat lagi.";
    return (
      <Halaman pemilihan={pemilihan}>
        <PemilihanInfo judul="Surat suara tidak dapat ditampilkan" tautan={[BERANDA]}>
          <p>{message}</p>
        </PemilihanInfo>
      </Halaman>
    );
  }

  return (
    <Halaman pemilihan={pemilihan}>
      <p className="text-base text-muted-foreground">
        Pilih calon untuk setiap jabatan, periksa pilihan Anda, lalu kirim. Pilihan Anda dirahasiakan dan tidak dicatat
        atas nama Anda.
      </p>
      <SuratSuaraPortal pemilihanId={pemilihan.id} kontes={data.kontes} kandidat={data.kandidat} tautanSelesai={tautanUntuk(pemilihan)} />
    </Halaman>
  );
}
