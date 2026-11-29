"use client";

import { KeyRoundIcon, Loader2Icon, PlayIcon, RotateCcwIcon } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PasswordTable, PrintSlipsButton, type SlipAccount } from "@/components/users/password-slips";
import { apiFetch, errorMessage } from "@/lib/api-client";
import {
  AKUN_BATCH,
  LABEL_STATUS_AKUN,
  ringkasAkun,
  STATUS_AKUN,
  type AkunBelumLogin,
  type AkunImporRow,
  type AkunSlip,
  type HasilBatchAkun,
  type HasilResetAkun,
  type ProsesAkun,
  type RingkasanAkun,
} from "@/lib/pemilihan/admin-types";

import { EksporAkunButtons } from "./ekspor-akun-buttons";
import { usePeringatanKeluar } from "./use-peringatan-keluar";

/** A pause between two batches (each one already paces its accounts). */
const JEDA_BATCH_MS = 500;

const PESAN_KELUAR =
  "Ada password sementara yang belum diekspor (Excel/PDF). Password itu akan hilang jika Anda meninggalkan halaman. Tetap tinggalkan halaman?";

export type AkunPortalImporHandle = { mulai: () => void };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function toSlip(akun: AkunSlip): SlipAccount {
  return {
    nama: akun.nama,
    username: akun.username,
    password: akun.password,
    berlakuSampai: akun.berlakuSampai,
    kelompok: akun.kelompok,
    disesuaikan: akun.disesuaikan,
  };
}

/**
 * Portal Jemaat accounts for the election's peserta (brief §18.8, step 4):
 * how many are waiting, made, already had one, or failed (with the
 * reasons), "Lanjutkan" / "Coba lagi yang gagal", and the bulk reset of
 * accounts that never signed in. The run goes batch by batch from this page;
 * its state lives in the database, so closing the page only pauses it.
 *
 * The temporary passwords of this page's batches are kept in memory only
 * (React state: no localStorage, sessionStorage, IndexedDB, or server),
 * for the slips (per sheet, by name) and the Excel/PDF export (stage 14f).
 * Nothing is stored; leaving the page loses them (the page warns while some
 * aren't exported yet), and the fix is the bulk reset, never showing them
 * again.
 */
export function AkunPortalImpor({
  pemilihanId,
  pemilihanNama,
  rows,
  proses,
  masaBerlakuHari,
  onBerubah,
  ref,
}: {
  pemilihanId: string;
  /** For the export's file name and title. */
  pemilihanNama: string;
  rows: readonly AkunImporRow[];
  proses: ProsesAkun;
  masaBerlakuHari: number;
  /** After a run or a reset: reload the page's data. */
  onBerubah: () => void;
  ref?: Ref<AkunPortalImporHandle>;
}) {
  const [running, setRunning] = useState<null | "menunggu" | "gagal" | "reset">(null);
  const runningRef = useRef(false);
  const mounted = useRef(true);
  const [ringkasanLive, setRingkasanLive] = useState<RingkasanAkun | null>(null);
  const [slips, setSlips] = useState<SlipAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [resetDaftar, setResetDaftar] = useState<AkunBelumLogin[] | null>(null);
  const [confirmTutup, setConfirmTutup] = useState(false);
  // How many of `slips` (always appended to, so a prefix) were in the last exported file.
  const [diekspor, setDiekspor] = useState(0);
  const belumDiekspor = slips.length - diekspor;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  usePeringatanKeluar(belumDiekspor > 0 || running !== null, PESAN_KELUAR);

  const ringkasan = running && ringkasanLive ? ringkasanLive : ringkasAkun(rows);
  const gagal = rows.filter((row) => row.status === "gagal");
  const total = STATUS_AKUN.reduce((sum, status) => sum + ringkasan[status], 0);

  async function jalankan(mode: "menunggu" | "gagal") {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(mode);
    setError(null);
    let token: string | undefined;
    let dibuat = 0;
    let gagalBaru = 0;
    try {
      for (;;) {
        const batch: HasilBatchAkun = await apiFetch<HasilBatchAkun>(`/api/admin/pemilihan/${pemilihanId}/akun/proses`, {
          method: "POST",
          body: token ? { token, mode } : { mode },
        });
        token = batch.token;
        dibuat += batch.akun.length;
        gagalBaru += batch.gagal.length;
        if (batch.akun.length > 0) setSlips((current) => [...current, ...batch.akun.map(toSlip)]);
        setRingkasanLive(batch.ringkasan);
        if (batch.peringatan) toast.warning(batch.peringatan, { duration: 10_000 });
        if (batch.selesai || !mounted.current) break;
        await sleep(JEDA_BATCH_MS);
      }
      if (dibuat > 0 || gagalBaru > 0) {
        const pesan = `${dibuat} akun dibuat${gagalBaru > 0 ? `, ${gagalBaru} gagal` : ""}.`;
        if (gagalBaru > 0) toast.warning(pesan);
        else toast.success(pesan);
      } else {
        toast.info("Tidak ada akun yang perlu dibuat.");
      }
    } catch (runError) {
      setError(errorMessage(runError));
    } finally {
      runningRef.current = false;
      if (mounted.current) setRunning(null);
      onBerubah();
    }
  }

  useImperativeHandle(ref, () => ({ mulai: () => void jalankan("menunggu") }));

  async function bukaReset() {
    setError(null);
    try {
      const daftar = await apiFetch<AkunBelumLogin[]>(`/api/admin/pemilihan/${pemilihanId}/akun/belum-login`, { method: "GET" });
      if (daftar.length === 0) return void toast.info("Semua akun peserta sudah pernah masuk.");
      setResetDaftar(daftar);
    } catch (loadError) {
      toast.error(errorMessage(loadError));
    }
  }

  async function resetSemua() {
    const daftar = resetDaftar ?? [];
    if (runningRef.current || daftar.length === 0) return;
    runningRef.current = true;
    setRunning("reset");
    setError(null);
    let direset = 0;
    const gagalReset: string[] = [];
    try {
      for (let i = 0; i < daftar.length; i += AKUN_BATCH) {
        const chunk = daftar.slice(i, i + AKUN_BATCH);
        const result = await apiFetch<HasilResetAkun>(`/api/admin/pemilihan/${pemilihanId}/akun/reset`, {
          method: "POST",
          body: { userIds: chunk.map((a) => a.userId) },
        });
        direset += result.akun.length;
        gagalReset.push(...result.gagal.map((g) => `${g.nama} (${g.error})`));
        if (result.akun.length > 0) setSlips((current) => [...current, ...result.akun.map(toSlip)]);
        if (!mounted.current) break;
      }
      if (gagalReset.length > 0) toast.warning(`${direset} password direset, ${gagalReset.length} gagal: ${gagalReset.join("; ")}`);
      else toast.success(`${direset} password direset.`);
    } catch (resetError) {
      setError(errorMessage(resetError));
    } finally {
      runningRef.current = false;
      if (mounted.current) setRunning(null);
      setResetDaftar(null);
      onBerubah();
    }
  }

  const sibukDiTempatLain = proses.berjalan && running === null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Akun Portal Peserta</CardTitle>
        <CardDescription>
          Setiap peserta yang belum punya akun Portal Jemaat dibuatkan akun username dengan password sementara (berlaku{" "}
          {masaBerlakuHari} hari). Password hanya tampil di halaman ini, sekali, untuk dicetak.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-live="polite">
          {STATUS_AKUN.map((status) => (
            <div key={status} className="flex flex-col gap-1 rounded-lg border p-4">
              <dt className="text-sm text-muted-foreground">{LABEL_STATUS_AKUN[status]}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{ringkasan[status]}</dd>
            </div>
          ))}
        </dl>
        {total === 0 && <p className="text-sm text-muted-foreground">Belum ada peserta. Impor daftar peserta terlebih dahulu.</p>}

        {sibukDiTempatLain && (
          <Alert>
            <Loader2Icon aria-hidden className="motion-safe:animate-spin" />
            <AlertTitle>Pembuatan akun sedang berjalan di tempat lain</AlertTitle>
            <AlertDescription>
              Panitia lain (atau tab lain) sedang membuat akun untuk pemilihan ini. Tunggu sampai selesai, lalu muat ulang halaman.
            </AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertTitle>Proses berhenti</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-wrap gap-2">
          {(ringkasan.menunggu > 0 || running === "menunggu") && (
            <Button type="button" onClick={() => void jalankan("menunggu")} disabled={running !== null} focusableWhenDisabled>
              {running === "menunggu" ? <Loader2Icon aria-hidden className="motion-safe:animate-spin" /> : <PlayIcon aria-hidden />}
              {running === "menunggu" ? "Membuat akun…" : `Buat ${ringkasan.menunggu} akun`}
            </Button>
          )}
          {(gagal.length > 0 || running === "gagal") && (
            <Button type="button" variant="outline" onClick={() => void jalankan("gagal")} disabled={running !== null} focusableWhenDisabled>
              {running === "gagal" ? <Loader2Icon aria-hidden className="motion-safe:animate-spin" /> : <RotateCcwIcon aria-hidden />}
              Coba lagi yang gagal
            </Button>
          )}
          {total > 0 && (
            <Button type="button" variant="outline" onClick={() => void bukaReset()} disabled={running !== null} focusableWhenDisabled>
              {running === "reset" ? <Loader2Icon aria-hidden className="motion-safe:animate-spin" /> : <KeyRoundIcon aria-hidden />}
              Reset password akun yang belum pernah login
            </Button>
          )}
        </div>

        {gagal.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Gagal dibuat ({gagal.length})</h3>
            <ul className="flex flex-col gap-1 text-sm">
              {gagal.map((row) => (
                <li key={row.jemaatId}>
                  <span className="font-medium">{row.namaTampilan}</span>
                  {row.kelompokWilayah && <span className="text-muted-foreground"> ({row.kelompokWilayah})</span>}:{" "}
                  <span className="text-destructive">{row.error}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {slips.length > 0 && (
          <div className="flex flex-col gap-3 rounded-lg border border-dashed p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-semibold">Password sementara ({slips.length} akun)</h3>
                <p className="text-sm text-muted-foreground">
                  Tidak disimpan di mana pun. Unduh Excel/PDF atau cetak slip sekarang (per sheet/wilayah, urut nama). Kalau halaman
                  ini tertutup sebelum diekspor, pakai &quot;Reset password akun yang belum pernah login&quot;. Hapus file setelah slip
                  diserahkan.
                </p>
                <p className="text-sm font-medium" aria-live="polite">
                  {belumDiekspor > 0 ? `${belumDiekspor} akun belum diekspor.` : "Semua akun di daftar ini sudah diekspor."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <EksporAkunButtons
                  accounts={slips}
                  pemilihanId={pemilihanId}
                  pemilihanNama={pemilihanNama}
                  onDiekspor={(jumlah) => setDiekspor((current) => Math.max(current, jumlah))}
                />
                <PrintSlipsButton accounts={slips} perKelompok label="Cetak Slip" />
                <Button type="button" variant="outline" onClick={() => setConfirmTutup(true)} disabled={running !== null}>
                  Selesai
                </Button>
              </div>
            </div>
            <PasswordTable accounts={slips} />
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={resetDaftar !== null}
        onOpenChange={(next) => !next && running === null && setResetDaftar(null)}
        title={`Reset password ${resetDaftar?.length ?? 0} akun yang belum pernah login?`}
        description={`Akun peserta yang belum pernah masuk portal (masih memakai password sementara, termasuk yang sudah kedaluwarsa). Password sementara lama tidak bisa dipakai lagi; setiap akun mendapat password sementara baru (berlaku ${masaBerlakuHari} hari) yang hanya tampil di halaman ini untuk dicetak.`}
        confirmLabel="Reset Password"
        onConfirm={resetSemua}
      />
      <ConfirmDialog
        open={confirmTutup}
        onOpenChange={setConfirmTutup}
        title="Tutup password sementara?"
        description="Setelah ditutup, password sementara tidak bisa ditampilkan lagi. Kalau belum diekspor atau dicetak, password harus direset ulang."
        confirmLabel="Tutup"
        onConfirm={() => {
          setSlips([]);
          setDiekspor(0);
        }}
      />
    </Card>
  );
}
