"use client";

import { FileSpreadsheetIcon, Loader2Icon, TriangleAlertIcon, UploadIcon } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { FormError } from "@/components/auth/form-error";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiFetch, errorMessage } from "@/lib/api-client";
import { STATUS_KEANGGOTAAN, STATUS_KEANGGOTAAN_LABELS, type StatusKeanggotaan } from "@/lib/jemaat";
import {
  IMPOR_FILE,
  MASA_BERLAKU_DEFAULT,
  type HasilCommitImpor,
  type JemaatPilihan,
  type WilayahPilihan,
} from "@/lib/pemilihan/admin-types";
import {
  kekuranganBaris,
  keputusanAwal,
  ringkasKeputusan,
  type KeputusanBaris,
  type PratinjauImpor,
} from "@/lib/pemilihan/impor";

import { KeputusanLembar, type BarisDenganIndeks } from "./keputusan-lembar";

const TANPA_WILAYAH = "__tanpa__";

/** A sheet name and a wilayah name that mean the same place ("Wil. 1" / "Wilayah 1"). */
function kunciWilayah(value: string): string {
  return value
    .toLowerCase()
    .replace(/\bwil\b\.?/g, "wilayah")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** The sentence the summary and the log share (brief §18.8). */
export function kalimatRingkasan(r: { cocok: number; baru: number; dikeluarkan: number; akun: number }): string {
  return `${r.cocok} cocok, ${r.baru} jemaat baru, ${r.dikeluarkan} dikeluarkan, ${r.akun} akun akan dibuat`;
}

/**
 * Import the peserta list (brief §18.4, §18.8): read one or more .xlsx files
 * (nothing saved), decide every row that needs it per sheet, map the sheets
 * of new jemaat records to a wilayah, then commit everything at once. The
 * Portal Jemaat accounts are made right after (`onCommitted`).
 */
export function ImporPeserta({
  pemilihanId,
  adaDaftar,
  jemaat,
  wilayah,
  onCommitted,
}: {
  pemilihanId: string;
  /** A list exists already: committing replaces it. */
  adaDaftar: boolean;
  jemaat: readonly JemaatPilihan[];
  wilayah: readonly WilayahPilihan[];
  onCommitted: (hasil: HasilCommitImpor) => void;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pratinjau, setPratinjau] = useState<PratinjauImpor | null>(null);
  const [keputusan, setKeputusan] = useState<KeputusanBaris[]>([]);
  const [petaWilayah, setPetaWilayah] = useState<Record<string, string | null>>({});
  const [statusAnggota, setStatusAnggota] = useState<StatusKeanggotaan>("sidi");
  const [masaBerlaku, setMasaBerlaku] = useState(String(MASA_BERLAKU_DEFAULT));
  const [confirmOpen, setConfirmOpen] = useState(false);

  const punyaAkun = useMemo(() => new Set(jemaat.filter((j) => j.punyaAkun).map((j) => j.id)), [jemaat]);

  function reset() {
    setPratinjau(null);
    setKeputusan([]);
    setPetaWilayah({});
    setError(null);
  }

  function pick(list: FileList | null) {
    const chosen = Array.from(list ?? []);
    reset();
    if (chosen.length > IMPOR_FILE.maxFiles) {
      setFiles([]);
      return void setError(`Maksimal ${IMPOR_FILE.maxFiles} file sekali impor.`);
    }
    const bad = chosen.find((file) => !/\.xlsx$/i.test(file.name));
    if (bad) {
      setFiles([]);
      return void setError(`"${bad.name}" bukan file .xlsx. Simpan sebagai Excel Workbook (.xlsx).`);
    }
    const big = chosen.find((file) => file.size > IMPOR_FILE.maxBytes);
    if (big) {
      setFiles([]);
      return void setError(`"${big.name}" lebih dari 1 MB.`);
    }
    setFiles(chosen);
  }

  async function baca() {
    if (files.length === 0) return void setError("Pilih minimal satu file .xlsx.");
    const form = new FormData();
    for (const file of files) form.append("file", file);
    setReading(true);
    reset();
    try {
      const result = await apiFetch<PratinjauImpor>(`/api/admin/pemilihan/${pemilihanId}/impor/pratinjau`, { method: "POST", body: form });
      setPratinjau(result);
      setKeputusan(result.baris.map(keputusanAwal));
      // A sheet named like an existing wilayah starts mapped to it; the panitia confirms.
      const byKey = new Map(wilayah.map((w) => [kunciWilayah(w.nama), w.id]));
      const peta: Record<string, string | null> = {};
      for (const row of result.baris) peta[row.kelompokWilayah] ??= byKey.get(kunciWilayah(row.kelompokWilayah)) ?? null;
      setPetaWilayah(peta);
    } catch (readError) {
      setError(errorMessage(readError));
    } finally {
      setReading(false);
    }
  }

  const perLembar = useMemo(() => {
    const groups = new Map<string, BarisDenganIndeks[]>();
    pratinjau?.baris.forEach((row, index) => {
      const list = groups.get(row.kelompokWilayah) ?? [];
      list.push({ index, row });
      groups.set(row.kelompokWilayah, list);
    });
    return [...groups.entries()];
  }, [pratinjau]);

  // One jemaat per list: which row holds which jemaat.
  const dipakai = useMemo(() => {
    const map = new Map<string, number>();
    keputusan.forEach((k, index) => {
      if (k.pilihan?.jenis === "pakai" && k.pilihan.jemaatId) map.set(k.pilihan.jemaatId, index);
    });
    return map;
  }, [keputusan]);

  const belum = pratinjau ? pratinjau.baris.filter((row, i) => kekuranganBaris(row, keputusan[i]!).length > 0).length : 0;
  const kelompokBaru = pratinjau
    ? [...new Set(pratinjau.baris.filter((_, i) => keputusan[i]?.pilihan?.jenis === "baru").map((row) => row.kelompokWilayah))]
    : [];
  const wilayahBelum = kelompokBaru.filter((k) => !petaWilayah[k]);
  const hari = Number(masaBerlaku);
  const hariValid = Number.isInteger(hari) && hari >= 1 && hari <= 365;
  const ringkasan = ringkasKeputusan(keputusan, (jemaatId) => punyaAkun.has(jemaatId));
  const siap = pratinjau !== null && belum === 0 && wilayahBelum.length === 0 && hariValid;

  function ubah(index: number, next: KeputusanBaris) {
    setKeputusan((current) => current.map((k, i) => (i === index ? next : k)));
  }

  async function commit() {
    if (!pratinjau || !siap) return;
    try {
      const hasil = await apiFetch<HasilCommitImpor>(`/api/admin/pemilihan/${pemilihanId}/impor`, {
        method: "POST",
        body: {
          baris: pratinjau.baris.map((row, i) => ({
            ...row,
            pilihan: keputusan[i]!.pilihan!,
            dapatMemilih: keputusan[i]!.dapatMemilih,
            dapatDipilih: keputusan[i]!.dapatDipilih,
          })),
          wilayah: kelompokBaru.map((k) => ({ kelompokWilayah: k, wilayahId: petaWilayah[k] === TANPA_WILAYAH ? null : petaWilayah[k]! })),
          statusKeanggotaan: statusAnggota,
          masaBerlakuHari: hari,
        },
      });
      toast.success(`Impor disimpan: ${hasil.cocok} cocok, ${hasil.baru} jemaat baru, ${hasil.dikeluarkan} dikeluarkan.`);
      reset();
      setFiles([]);
      if (inputRef.current) inputRef.current.value = "";
      onCommitted(hasil);
    } catch (commitError) {
      toast.error(errorMessage(commitError));
      throw commitError;
    }
  }

  const dilewati = pratinjau?.lembar.filter((l) => l.dilewati) ?? [];
  const wilayahItems = [{ value: TANPA_WILAYAH, label: "Tanpa wilayah" }, ...wilayah.map((w) => ({ value: w.id, label: w.nama }))];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Impor Peserta</CardTitle>
        <CardDescription>
          File Excel (.xlsx) dengan kolom No, Nama, Dapat Memilih, Dapat Dipilih, Tidak Dapat Dipilih, Usia (&lt;25 / &gt;65),
          Domisili (boleh tidak ada), dan Keterangan. Boleh satu file berisi beberapa sheet, atau beberapa file sekaligus (satu per
          wilayah). Maksimal {IMPOR_FILE.maxFiles} file, masing-masing 1 MB. Setelah disimpan, setiap peserta yang belum punya akun
          Portal Jemaat dibuatkan akun username.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-file`}>File peserta</Label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              ref={inputRef}
              id={`${id}-file`}
              type="file"
              multiple
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => pick(event.target.files)}
              disabled={reading}
              className="text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm file:font-medium"
            />
            <Button type="button" variant="outline" onClick={baca} disabled={reading || files.length === 0}>
              {reading ? <Loader2Icon aria-hidden className="motion-safe:animate-spin" /> : <FileSpreadsheetIcon aria-hidden />}
              Baca file
            </Button>
          </div>
          <FormError id={`${id}-error`} message={error} />
        </div>

        {pratinjau && (
          <div className="flex flex-col gap-4">
            <h3 className="text-base font-semibold">Pratinjau (belum disimpan)</h3>
            {dilewati.length > 0 && (
              <Alert>
                <TriangleAlertIcon aria-hidden="true" />
                <AlertTitle>Ada sheet yang tidak dibaca</AlertTitle>
                <AlertDescription>
                  {dilewati.map((l) => (
                    <span key={l.sumber} className="block">
                      {l.sumber}: {l.dilewati}
                    </span>
                  ))}
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-3">
              {perLembar.map(([kelompok, items]) => (
                <KeputusanLembar
                  key={kelompok}
                  kelompok={kelompok}
                  items={items}
                  keputusan={keputusan}
                  onUbah={ubah}
                  jemaat={jemaat}
                  dipakai={dipakai}
                />
              ))}
            </div>

            <div className="flex flex-col gap-4 rounded-lg border p-4">
              <h4 className="text-sm font-semibold">Sebelum menyimpan</h4>
              {kelompokBaru.length > 0 && (
                <>
                  <fieldset className="flex flex-col gap-3">
                    <legend className="mb-1 text-sm font-medium">Wilayah untuk jemaat baru, per sheet</legend>
                    {kelompokBaru.map((k) => (
                      <div key={k} className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-3">
                        <Label htmlFor={`${id}-wil-${k}`} className="font-normal">
                          Sheet <span className="font-medium">{k}</span>
                        </Label>
                        <Select
                          items={wilayahItems}
                          value={petaWilayah[k] ?? null}
                          onValueChange={(next) => setPetaWilayah((current) => ({ ...current, [k]: next ?? null }))}
                        >
                          <SelectTrigger id={`${id}-wil-${k}`} className="w-full" aria-invalid={!petaWilayah[k] || undefined}>
                            <SelectValue placeholder="Pilih wilayah" />
                          </SelectTrigger>
                          <SelectContent>
                            {wilayahItems.map((item) => (
                              <SelectItem key={item.value} value={item.value}>
                                {item.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </fieldset>
                  <div className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-3">
                    <Label htmlFor={`${id}-status`} className="font-normal">
                      Status keanggotaan jemaat baru
                    </Label>
                    <Select
                      items={STATUS_KEANGGOTAAN.map((value) => ({ value, label: STATUS_KEANGGOTAAN_LABELS[value] }))}
                      value={statusAnggota}
                      onValueChange={(next) => next && setStatusAnggota(next as StatusKeanggotaan)}
                    >
                      <SelectTrigger id={`${id}-status`} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_KEANGGOTAAN.map((value) => (
                          <SelectItem key={value} value={value}>
                            {STATUS_KEANGGOTAAN_LABELS[value]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
              <div className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-3">
                <Label htmlFor={`${id}-hari`} className="font-normal">
                  Masa berlaku password sementara (hari)
                </Label>
                <Input
                  id={`${id}-hari`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={365}
                  value={masaBerlaku}
                  onChange={(event) => setMasaBerlaku(event.target.value)}
                  aria-invalid={!hariValid || undefined}
                  aria-describedby={`${id}-hari-info`}
                />
                <p id={`${id}-hari-info`} className="text-xs text-muted-foreground sm:col-start-2">
                  {hariValid ? "Setelah itu password sementara tidak bisa dipakai lagi dan harus direset panitia." : "Isi 1–365 hari."}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between" aria-live="polite">
              <div className="flex flex-col gap-1 text-sm">
                <p className="font-medium">{kalimatRingkasan(ringkasan)}</p>
                {belum > 0 && <p className="text-destructive">Masih ada {belum} baris yang perlu diputuskan.</p>}
                {wilayahBelum.length > 0 && (
                  <p className="text-destructive">Pilih wilayah untuk sheet {wilayahBelum.map((k) => `"${k}"`).join(", ")}.</p>
                )}
              </div>
              <Button type="button" onClick={() => setConfirmOpen(true)} disabled={!siap} focusableWhenDisabled>
                <UploadIcon aria-hidden />
                Simpan impor
              </Button>
            </div>
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Simpan impor peserta?"
        description={
          <>
            <span className="block font-medium text-foreground">{kalimatRingkasan(ringkasan)}.</span>
            {adaDaftar && <span className="mt-2 block">Daftar peserta dan hasil impor sebelumnya diganti seluruhnya.</span>}
            <span className="mt-2 block">
              Jemaat baru ditandai &quot;Perlu verifikasi&quot; di Data Jemaat. Akun portal dibuat setelah disimpan, dengan password
              sementara yang berlaku {hariValid ? hari : MASA_BERLAKU_DEFAULT} hari.
            </span>
          </>
        }
        confirmLabel="Simpan impor"
        confirmVariant="default"
        onConfirm={commit}
      />
    </Card>
  );
}
