"use client";

import { useId, useMemo } from "react";

import { PersonPicker, type PersonOption } from "@/components/shared/person-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { JemaatPilihan } from "@/lib/pemilihan/admin-types";
import {
  identitasBaris,
  jawabanDiperlukan,
  kekuranganBaris,
  LABEL_KATEGORI,
  type BarisImpor,
  type KeputusanBaris,
} from "@/lib/pemilihan/impor";
import { namaJemaatBaru } from "@/lib/nama-jemaat";

/** One previewed row with its place in the whole preview. */
export type BarisDenganIndeks = { index: number; row: BarisImpor };

type Ubah = (index: number, next: KeputusanBaris) => void;

const LAIN = "__lain__";
const KELUAR = "__keluar__";

function lokasi(j: JemaatPilihan): string {
  return [j.alamat, j.wilayah].filter(Boolean).join(" · ") || "Alamat belum diisi";
}

function YaTidak({
  name,
  legend,
  value,
  ya,
  tidak,
  onChange,
  disabled,
}: {
  name: string;
  legend: string;
  value: boolean | null;
  ya: string;
  tidak: string;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-1">
        {[
          { v: true, label: ya },
          { v: false, label: tidak },
        ].map((option) => (
          <label key={String(option.v)} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={name}
              checked={value === option.v}
              onChange={() => onChange(option.v)}
              disabled={disabled}
              className="size-4 accent-primary"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Where the row came from, for the panitia to find it in the file. */
function Asal({ row }: { row: BarisImpor }) {
  return (
    <span className="text-muted-foreground">
      baris {row.baris}
      {row.nomor ? ` · No. ${row.nomor}` : ""}
      {row.domisili ? ` · Domisili: ${row.domisili}` : ""}
    </span>
  );
}

/** Dapat Memilih / Dapat Dipilih, only where the file's ticks left them open. */
function JawabanNilai({ item, keputusan, onUbah, disabled }: { item: BarisDenganIndeks; keputusan: KeputusanBaris; onUbah: Ubah; disabled?: boolean }) {
  const id = useId();
  const perlu = jawabanDiperlukan(item.row);
  if (keputusan.pilihan?.jenis === "keluarkan" || (!perlu.memilih && !perlu.dipilih)) return null;
  return (
    <div className="flex flex-col gap-3">
      {perlu.dipilih && (
        <YaTidak
          name={`${id}-dipilih`}
          legend="Dapat Dipilih"
          value={keputusan.dapatDipilih}
          ya="Dapat dipilih"
          tidak="Tidak dapat dipilih"
          onChange={(v) => onUbah(item.index, { ...keputusan, dapatDipilih: v })}
          disabled={disabled}
        />
      )}
      {perlu.memilih && (
        <YaTidak
          name={`${id}-memilih`}
          legend={item.row.tandaMemilih === "kosong" ? "Dapat Memilih (kosong di file, konfirmasi)" : "Dapat Memilih"}
          value={keputusan.dapatMemilih}
          ya="Dapat memilih"
          tidak="Tidak dapat memilih"
          onChange={(v) => onUbah(item.index, { ...keputusan, dapatMemilih: v })}
          disabled={disabled}
        />
      )}
    </div>
  );
}

function BarisKartu({
  item,
  keputusan,
  children,
}: {
  item: BarisDenganIndeks;
  keputusan: KeputusanBaris;
  children: React.ReactNode;
}) {
  const kurang = kekuranganBaris(item.row, keputusan);
  return (
    <li className="flex flex-col gap-3 rounded-lg border p-3 text-sm" data-baris={item.index}>
      <div className="flex flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{item.row.nama}</span>
          {keputusan.pilihan?.jenis === "keluarkan" && <Badge variant="neutral">Dikeluarkan</Badge>}
          {keputusan.pilihan?.jenis === "baru" && <Badge variant="outline-accent">Jemaat baru</Badge>}
        </span>
        <Asal row={item.row} />
        {item.row.catatan.map((c) => (
          <span key={c} className="text-muted-foreground">
            {c}
          </span>
        ))}
      </div>
      {children}
      {kurang.length > 0 && (
        <p className="text-sm text-destructive">
          {kurang.join(" ")}
        </p>
      )}
    </li>
  );
}

/** Ambigu: one of the candidates, another jemaat, or leave the row out. Never a new record. */
function PilihJemaat({
  item,
  keputusan,
  onUbah,
  byId,
  people,
  dipakai,
  disabled,
}: {
  item: BarisDenganIndeks;
  keputusan: KeputusanBaris;
  onUbah: Ubah;
  byId: ReadonlyMap<string, JemaatPilihan>;
  people: readonly PersonOption[];
  dipakai: ReadonlyMap<string, number>;
  disabled?: boolean;
}) {
  const id = useId();
  const calon = item.row.calonJemaatIds.map((cid) => byId.get(cid)).filter((j): j is JemaatPilihan => Boolean(j));
  const p = keputusan.pilihan;
  const dipilih = p?.jenis === "pakai" && p.jemaatId ? p.jemaatId : null;
  // "Jemaat lain" is a "pakai" whose jemaat isn't a candidate (or not picked yet: "").
  const nilai = !p ? null : p.jenis === "keluarkan" ? KELUAR : p.jenis === "pakai" ? (item.row.calonJemaatIds.includes(p.jemaatId) ? p.jemaatId : LAIN) : null;
  const dipakaiLain = (jemaatId: string) => {
    const at = dipakai.get(jemaatId);
    return at !== undefined && at !== item.index;
  };

  function pilih(jemaatId: string | null) {
    onUbah(item.index, { ...keputusan, pilihan: jemaatId ? { jenis: "pakai", jemaatId } : null });
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Jemaat yang dimaksud</legend>
      {calon.map((j) => (
        <label key={j.id} className="flex items-start gap-2 rounded-md border p-2 has-[:checked]:border-primary">
          <input
            type="radio"
            name={`${id}-jemaat`}
            checked={nilai === j.id}
            onChange={() => pilih(j.id)}
            disabled={disabled || dipakaiLain(j.id)}
            className="mt-0.5 size-4 accent-primary"
          />
          <span className="flex flex-col">
            <span className="font-medium">{j.nama}</span>
            <span className="text-xs text-muted-foreground">{lokasi(j)}</span>
            {dipakaiLain(j.id) && <span className="text-xs text-destructive">Sudah dipakai di baris lain</span>}
          </span>
        </label>
      ))}
      <label className="flex items-center gap-2">
        <input
          type="radio"
          name={`${id}-jemaat`}
          checked={nilai === LAIN}
          onChange={() => onUbah(item.index, { ...keputusan, pilihan: { jenis: "pakai", jemaatId: "" } })}
          disabled={disabled}
          className="size-4 accent-primary"
        />
        Jemaat lain
      </label>
      {nilai === LAIN && (
        <PersonPicker
          id={`${id}-lain`}
          people={people}
          value={dipilih}
          onValueChange={(next) => onUbah(item.index, { ...keputusan, pilihan: { jenis: "pakai", jemaatId: next ?? "" } })}
          disabled={disabled}
          placeholder="Cari nama jemaat..."
          disabledReason={(person) => (dipakaiLain(person.id) ? "Sudah dipakai di baris lain" : null)}
        />
      )}
      <label className="flex items-center gap-2">
        <input
          type="radio"
          name={`${id}-jemaat`}
          checked={nilai === KELUAR}
          onChange={() => onUbah(item.index, { ...keputusan, pilihan: { jenis: "keluarkan" } })}
          disabled={disabled}
          className="size-4 accent-primary"
        />
        Keluarkan dari daftar
      </label>
    </fieldset>
  );
}

/**
 * One sheet of the preview with the panitia's decisions (brief §18.8,
 * step 2): Ambigu rows pick their jemaat (or leave), unmatched rows are
 * ticked to become new jemaat records (unticked = left out, the default),
 * and rows whose ticks left Dapat Memilih / Dapat Dipilih open get an
 * answer. Cocok rows need nothing and are only counted.
 */
export function KeputusanLembar({
  kelompok,
  items,
  keputusan,
  onUbah,
  jemaat,
  dipakai,
  disabled,
}: {
  kelompok: string;
  items: readonly BarisDenganIndeks[];
  keputusan: readonly KeputusanBaris[];
  onUbah: Ubah;
  jemaat: readonly JemaatPilihan[];
  /** jemaat id → the row index that uses it. */
  dipakai: ReadonlyMap<string, number>;
  disabled?: boolean;
}) {
  const id = useId();
  const byId = useMemo(() => new Map(jemaat.map((j) => [j.id, j])), [jemaat]);
  const people: PersonOption[] = useMemo(
    () => jemaat.map((j) => ({ id: j.id, nama: j.nama, labels: [j.wilayah, j.alamat].filter((x): x is string => Boolean(x)).slice(0, 2) })),
    [jemaat],
  );

  const ambigu = items.filter((it) => identitasBaris(it.row) === "ambigu");
  const tidakDitemukan = items.filter((it) => identitasBaris(it.row) === "tidak_ditemukan");
  const cocok = items.filter((it) => identitasBaris(it.row) === "cocok");
  const error = cocok.filter((it) => it.row.kategori === "error");
  const konfirmasi = cocok.filter((it) => it.row.kategori !== "error" && jawabanDiperlukan(it.row).memilih);
  const lancar = cocok.length - error.length - konfirmasi.length;
  const belum = items.filter((it) => kekuranganBaris(it.row, keputusan[it.index]!).length > 0).length;

  const semuaBaru = tidakDitemukan.length > 0 && tidakDitemukan.every((it) => keputusan[it.index]!.pilihan?.jenis === "baru");
  const sebagianBaru = tidakDitemukan.some((it) => keputusan[it.index]!.pilihan?.jenis === "baru");

  function pilihSemua(baru: boolean) {
    for (const it of tidakDitemukan) {
      onUbah(it.index, { ...keputusan[it.index]!, pilihan: baru ? { jenis: "baru" } : { jenis: "keluarkan" } });
    }
  }

  function konfirmasiSemua(memilih: boolean) {
    for (const it of konfirmasi) {
      if (keputusan[it.index]!.dapatMemilih === null) onUbah(it.index, { ...keputusan[it.index]!, dapatMemilih: memilih });
    }
  }

  return (
    <details className="rounded-lg border p-3" open={belum > 0}>
      <summary className="cursor-pointer text-sm">
        <span className="font-medium">{kelompok}</span>{" "}
        <span className="text-muted-foreground">
          · {items.length} baris:{" "}
          {(["cocok", "ambigu", "tidak_ditemukan", "error"] as const)
            .map((k) => `${items.filter((it) => it.row.kategori === k).length} ${LABEL_KATEGORI[k].toLowerCase()}`)
            .join(", ")}
        </span>{" "}
        {belum > 0 ? <Badge variant="destructive">{belum} perlu diputuskan</Badge> : <Badge variant="accent">Siap</Badge>}
      </summary>

      <div className="mt-3 flex flex-col gap-5">
        {lancar > 0 && <p className="text-sm text-muted-foreground">{lancar} baris cocok dengan Data Jemaat dan tidak perlu diubah.</p>}

        {ambigu.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby={`${id}-ambigu`}>
            <h4 id={`${id}-ambigu`} className="text-sm font-semibold">
              Ambigu ({ambigu.length})
            </h4>
            <p className="text-sm text-muted-foreground">Pilih jemaat yang dimaksud, atau keluarkan barisnya. Baris ambigu tidak pernah dibuatkan data baru.</p>
            <ul className="flex flex-col gap-2">
              {ambigu.map((it) => (
                <BarisKartu key={it.index} item={it} keputusan={keputusan[it.index]!}>
                  <PilihJemaat
                    item={it}
                    keputusan={keputusan[it.index]!}
                    onUbah={onUbah}
                    byId={byId}
                    people={people}
                    dipakai={dipakai}
                    disabled={disabled}
                  />
                  <JawabanNilai item={it} keputusan={keputusan[it.index]!} onUbah={onUbah} disabled={disabled} />
                </BarisKartu>
              ))}
            </ul>
          </section>
        )}

        {tidakDitemukan.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby={`${id}-baru`}>
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <h4 id={`${id}-baru`} className="text-sm font-semibold">
                Tidak ditemukan ({tidakDitemukan.length})
              </h4>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={semuaBaru}
                  ref={(el) => {
                    if (el) el.indeterminate = sebagianBaru && !semuaBaru;
                  }}
                  onChange={(event) => pilihSemua(event.target.checked)}
                  disabled={disabled}
                  className="size-4 accent-primary"
                />
                Pilih semua di sheet ini
              </label>
            </div>
            <p className="text-sm text-muted-foreground">
              Centang untuk membuat data jemaat baru (perlu diverifikasi sekretariat). Yang tidak dicentang dikeluarkan dari daftar.
            </p>
            <ul className="flex flex-col gap-2">
              {tidakDitemukan.map((it) => {
                const k = keputusan[it.index]!;
                return (
                  <BarisKartu key={it.index} item={it} keputusan={k}>
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={k.pilihan?.jenis === "baru"}
                        onChange={(event) =>
                          onUbah(it.index, { ...k, pilihan: event.target.checked ? { jenis: "baru" } : { jenis: "keluarkan" } })
                        }
                        disabled={disabled}
                        className="mt-0.5 size-4 accent-primary"
                      />
                      <span>
                        Buat data jemaat baru: <span className="font-medium">{namaJemaatBaru(it.row.nama)}</span>
                      </span>
                    </label>
                    <JawabanNilai item={it} keputusan={k} onUbah={onUbah} disabled={disabled} />
                  </BarisKartu>
                );
              })}
            </ul>
          </section>
        )}

        {error.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby={`${id}-error`}>
            <h4 id={`${id}-error`} className="text-sm font-semibold">
              Error validasi ({error.length})
            </h4>
            <ul className="flex flex-col gap-2">
              {error.map((it) => {
                const k = keputusan[it.index]!;
                return (
                  <BarisKartu key={it.index} item={it} keputusan={k}>
                    <JawabanNilai item={it} keputusan={k} onUbah={onUbah} disabled={disabled} />
                    <Keluarkan item={it} keputusan={k} onUbah={onUbah} disabled={disabled} />
                  </BarisKartu>
                );
              })}
            </ul>
          </section>
        )}

        {konfirmasi.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby={`${id}-konfirmasi`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h4 id={`${id}-konfirmasi`} className="text-sm font-semibold">
                Perlu konfirmasi: Dapat Memilih kosong ({konfirmasi.length})
              </h4>
              <Button type="button" variant="outline" size="sm" onClick={() => konfirmasiSemua(false)} disabled={disabled}>
                Yang belum dijawab: tidak dapat memilih
              </Button>
            </div>
            <ul className="flex flex-col gap-2">
              {konfirmasi.map((it) => {
                const k = keputusan[it.index]!;
                return (
                  <BarisKartu key={it.index} item={it} keputusan={k}>
                    <JawabanNilai item={it} keputusan={k} onUbah={onUbah} disabled={disabled} />
                    <Keluarkan item={it} keputusan={k} onUbah={onUbah} disabled={disabled} />
                  </BarisKartu>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </details>
  );
}

/** A matched row can still be left out. */
function Keluarkan({ item, keputusan, onUbah, disabled }: { item: BarisDenganIndeks; keputusan: KeputusanBaris; onUbah: Ubah; disabled?: boolean }) {
  return (
    <label className="flex items-center gap-2">
      <input
        type="checkbox"
        checked={keputusan.pilihan?.jenis === "keluarkan"}
        onChange={(event) =>
          onUbah(item.index, {
            ...keputusan,
            pilihan: event.target.checked ? { jenis: "keluarkan" } : { jenis: "pakai", jemaatId: item.row.jemaatId! },
          })
        }
        disabled={disabled}
        className="size-4 accent-primary"
      />
      Keluarkan dari daftar
    </label>
  );
}
