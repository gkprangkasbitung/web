"use client";

import { ArrowLeftIcon, ArrowRightIcon, SearchIcon, SendIcon } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "cn";

import { jemaatButtonClass, jemaatFieldClass } from "@/components/jemaat-portal/control-classes";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Kandidat, Kontes, KontesKode } from "@/lib/pemilihan/types";

import { usePeringatanKeluar } from "./use-peringatan-keluar";

export type PilihanSuara = Record<KontesKode, string[]>;

export type SuratSuaraProps = {
  /** The contests in ballot order, with their limits from pemilihan_kontes (never hardcoded). */
  kontes: readonly Kontes[];
  /** Candidates, already sorted by name. */
  kandidat: readonly Kandidat[];
  /**
   * Sends the ballot after the confirmation. Reject (after showing the
   * error) to keep the confirmation open and the choices as they are.
   */
  onKirim: (pilihan: PilihanSuara) => Promise<unknown>;
  /** Why the ballot can't be sent yet (shown at the review step), or null. */
  alasanTidakBisaKirim?: string | null;
  /** Extra text for the confirmation, after the summary and the "can't be changed" line. */
  deskripsiKonfirmasi?: React.ReactNode;
  disabled?: boolean;
  /**
   * Portal Jemaat sizing (§17.3): 48px controls, 16px text, a tall tap
   * target per candidate, and the list flowing with the page (no inner
   * scroll) so the sticky counter stays in view.
   */
  besar?: boolean;
  /** Where the counter sticks, for a page with its own sticky header. */
  stickyClassName?: string;
  /** Warn before leaving the page while choices are unsent. */
  peringatanKeluar?: boolean;
};

function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLocaleLowerCase("id")
    .trim();
}

function kosong(kontes: readonly Kontes[]): PilihanSuara {
  return Object.fromEntries(kontes.map((k) => [k.kode, []])) as unknown as PilihanSuara;
}

/** "Penatua (Majelis Jemaat)" → "Penatua", for the confirmation's one-line summary. */
export function namaKontesSingkat(nama: string): string {
  return nama.replace(/\s*\([^)]*\)\s*$/, "").trim() || nama;
}

/** "Penatua: 14 orang, PPJ: 7 orang". */
export function ringkasanPilihan(kontes: readonly Kontes[], pilihan: PilihanSuara): string {
  return kontes.map((k) => `${namaKontesSingkat(k.nama)}: ${pilihan[k.kode].length} orang`).join(", ");
}

const peringatanClass =
  "rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-200";
const infoClass =
  "rounded-md border border-sky-300 bg-sky-50 px-3 py-2 text-sky-900 dark:border-sky-400/40 dark:bg-sky-400/10 dark:text-sky-200";

/**
 * The ballot (brief §18.3, §18.5), shared by the panitia's assisted voting
 * and the Portal Jemaat (14c): one step per contest (searchable
 * alphabetical list, sticky counter, inline warnings read out through
 * aria-live, further checkboxes disabled at the maximum), a review step,
 * then a confirmation that the vote can't be changed. Choices live only in
 * this component's state: never in storage, never on the server before
 * sending. Remount with a new `key` to start a fresh ballot.
 */
export function SuratSuara({
  kontes,
  kandidat,
  onKirim,
  alasanTidakBisaKirim = null,
  deskripsiKonfirmasi,
  disabled,
  besar = false,
  stickyClassName = "top-0",
  peringatanKeluar = false,
}: SuratSuaraProps) {
  const id = useId();
  const [langkah, setLangkah] = useState(0);
  const [pilihan, setPilihan] = useState<PilihanSuara>(() => kosong(kontes));
  const [cari, setCari] = useState("");
  const [konfirmasi, setKonfirmasi] = useState(false);
  const judulRef = useRef<HTMLHeadingElement>(null);
  const sudahPindah = useRef(false);

  const namaById = useMemo(() => new Map(kandidat.map((k) => [k.jemaatId, k.namaTampilan])), [kandidat]);
  const urutanById = useMemo(() => new Map(kandidat.map((k, i) => [k.jemaatId, i])), [kandidat]);
  const tinjau = langkah >= kontes.length;
  const aktif = tinjau ? null : kontes[langkah]!;
  const totalLangkah = kontes.length + 1;

  const terpilih = aktif ? pilihan[aktif.kode] : [];
  const penuh = aktif ? terpilih.length >= aktif.maxPilih : false;
  const kurang = aktif ? Math.max(0, aktif.minPilih - terpilih.length) : 0;
  const daftar = useMemo(() => {
    const q = normalize(cari);
    return q ? kandidat.filter((k) => normalize(k.namaTampilan).includes(q)) : kandidat;
  }, [kandidat, cari]);

  const semuaSah = kontes.every((k) => pilihan[k.kode].length >= k.minPilih && pilihan[k.kode].length <= k.maxPilih);
  const adaPilihan = kontes.some((k) => pilihan[k.kode].length > 0);

  usePeringatanKeluar(peringatanKeluar && adaPilihan);

  // Keyboard and screen-reader users land on the new step's heading.
  useEffect(() => {
    if (!sudahPindah.current) return;
    judulRef.current?.focus();
  }, [langkah]);

  function toggle(kode: KontesKode, jemaatId: string, checked: boolean, max: number) {
    setPilihan((current) => {
      const list = current[kode];
      if (checked) {
        if (list.includes(jemaatId) || list.length >= max) return current;
        return { ...current, [kode]: [...list, jemaatId] };
      }
      return { ...current, [kode]: list.filter((x) => x !== jemaatId) };
    });
  }

  function keLangkah(next: number) {
    sudahPindah.current = true;
    setCari("");
    setLangkah(next);
  }

  const buttonClass = besar ? jemaatButtonClass : undefined;
  const langkahLabel = (
    <p className={cn("text-muted-foreground", besar ? "text-sm" : "text-xs")}>
      Langkah {Math.min(langkah, kontes.length) + 1} dari {totalLangkah}
    </p>
  );

  if (tinjau) {
    return (
      <section className="flex flex-col gap-4" aria-labelledby={`${id}-judul`}>
        <div className="flex flex-col gap-1">
          {langkahLabel}
          <h3 id={`${id}-judul`} ref={judulRef} tabIndex={-1} className={cn("font-semibold outline-none", besar ? "text-lg" : "text-base")}>
            Tinjau pilihan
          </h3>
          <p className={cn("text-muted-foreground", besar ? "text-base" : "text-sm")}>
            Periksa nama-nama di bawah. Tekan &ldquo;Ubah&rdquo; untuk mengganti pilihan.
          </p>
        </div>
        {kontes.map((k, index) => (
          <div key={k.kode} className="flex flex-col gap-2 rounded-lg border p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-medium">
                {k.nama}{" "}
                <span className={cn("font-normal text-muted-foreground", besar ? "text-base" : "text-sm")}>
                  ({pilihan[k.kode].length} dipilih)
                </span>
              </h4>
              <Button
                type="button"
                variant="outline"
                size={besar ? "default" : "sm"}
                className={buttonClass}
                onClick={() => keLangkah(index)}
                disabled={disabled}
              >
                Ubah<span className="sr-only"> pilihan {k.nama}</span>
              </Button>
            </div>
            <ol className={cn("list-decimal pl-5 sm:columns-2", besar ? "text-base" : "text-sm")}>
              {[...pilihan[k.kode]]
                .sort((a, b) => (urutanById.get(a) ?? 0) - (urutanById.get(b) ?? 0))
                .map((jemaatId) => (
                  <li key={jemaatId}>{namaById.get(jemaatId) ?? "?"}</li>
                ))}
            </ol>
          </div>
        ))}
        {alasanTidakBisaKirim && (
          <p role="alert" className="text-sm text-destructive">
            {alasanTidakBisaKirim}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button type="button" variant="outline" className={buttonClass} onClick={() => keLangkah(kontes.length - 1)} disabled={disabled}>
            <ArrowLeftIcon aria-hidden />
            Kembali
          </Button>
          <Button
            type="button"
            className={buttonClass}
            onClick={() => setKonfirmasi(true)}
            disabled={disabled || !semuaSah || alasanTidakBisaKirim !== null}
          >
            <SendIcon aria-hidden />
            Kirim Suara
          </Button>
        </div>
        <ConfirmDialog
          open={konfirmasi}
          onOpenChange={setKonfirmasi}
          title="Kirim suara sekarang?"
          description={
            <span className="flex flex-col gap-2">
              <span className="font-medium text-foreground">{ringkasanPilihan(kontes, pilihan)}</span>
              <span>Suara tidak dapat diubah setelah dikirim.</span>
              {deskripsiKonfirmasi && <span>{deskripsiKonfirmasi}</span>}
            </span>
          }
          confirmLabel="Kirim Suara"
          cancelLabel="Periksa Lagi"
          confirmVariant="default"
          onConfirm={() => onKirim(pilihan)}
        />
      </section>
    );
  }

  const k = aktif!;
  return (
    <section className="flex flex-col gap-3" aria-labelledby={`${id}-judul`}>
      <div className="flex flex-col gap-1">
        {langkahLabel}
        <h3 id={`${id}-judul`} ref={judulRef} tabIndex={-1} className={cn("font-semibold outline-none", besar ? "text-lg" : "text-base")}>
          {k.nama}
        </h3>
        <p className={cn("text-muted-foreground", besar ? "text-base" : "text-sm")}>
          Pilih minimal {k.minPilih} dan maksimal {k.maxPilih} calon.
        </p>
      </div>

      <div className={cn("sticky z-10 border-b bg-background py-2", stickyClassName)}>
        <div aria-live="polite" aria-atomic="true" className={cn("flex flex-col gap-1.5", besar ? "text-base" : "text-sm")}>
          <p className="font-medium tabular-nums">
            {terpilih.length} dari maks. {k.maxPilih} dipilih
          </p>
          {kurang > 0 && (
            <p className={peringatanClass}>
              Pilih minimal {k.minPilih} orang (kurang {kurang})
            </p>
          )}
          {penuh && <p className={infoClass}>Batas maksimal {k.maxPilih} tercapai</p>}
        </div>
      </div>

      <div className="relative">
        <SearchIcon
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground",
            besar ? "left-3.5 size-5" : "left-2.5 size-4",
          )}
        />
        <Input
          type="search"
          aria-label={`Cari calon ${k.nama}`}
          placeholder="Cari nama calon..."
          value={cari}
          onChange={(event) => setCari(event.target.value)}
          className={besar ? cn(jemaatFieldClass, "pl-11") : "pl-8"}
          disabled={disabled}
        />
      </div>

      <ul
        className={cn("flex flex-col rounded-lg border", !besar && "max-h-[28rem] overflow-y-auto")}
        aria-label={`Calon ${k.nama}`}
      >
        {daftar.length === 0 && <li className="p-3 text-sm text-muted-foreground">Tidak ada calon yang cocok.</li>}
        {daftar.map((calon) => {
          const checked = terpilih.includes(calon.jemaatId);
          const nonaktif = disabled || (!checked && penuh);
          const inputId = `${id}-${k.kode}-${calon.jemaatId}`;
          return (
            <li key={calon.jemaatId} className={cn("flex items-center border-b last:border-b-0", besar ? "gap-4 px-4" : "gap-3 px-3")}>
              <Checkbox
                id={inputId}
                checked={checked}
                onCheckedChange={(next) => toggle(k.kode, calon.jemaatId, next === true, k.maxPilih)}
                disabled={nonaktif}
                className={besar ? "size-6 rounded-md [&_svg]:size-5" : undefined}
              />
              <Label
                htmlFor={inputId}
                className={cn(
                  "flex-1 font-normal",
                  nonaktif ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                  besar ? "min-h-14 py-3 text-base" : "py-2",
                )}
              >
                {calon.namaTampilan}
              </Label>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <Button
          type="button"
          variant="outline"
          className={buttonClass}
          onClick={() => keLangkah(langkah - 1)}
          disabled={disabled || langkah === 0}
        >
          <ArrowLeftIcon aria-hidden />
          Kembali
        </Button>
        <Button
          type="button"
          className={buttonClass}
          onClick={() => keLangkah(langkah + 1)}
          disabled={disabled || kurang > 0 || terpilih.length > k.maxPilih}
        >
          {langkah === kontes.length - 1 ? "Tinjau" : "Lanjut"}
          <ArrowRightIcon aria-hidden />
        </Button>
      </div>
    </section>
  );
}
