import { VoteIcon } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { formatTimestampLong } from "@/lib/dates";
import { hasilPortalPath, keadaanPemilihan, suratSuaraPath } from "@/lib/pemilihan/portal";
import type { PemilihanSaya } from "@/lib/pemilihan/types";
import { cn } from "cn";

import { jemaatButtonClass } from "./control-classes";
import { kalimatTandaTerima } from "./pemilihan-info";

/**
 * Which of the caller's elections the Beranda card lists: only those the
 * caller may vote in (brief §18.8: anyone else sees nothing about voting),
 * while open for them (inside the window, before it, or voted already), or
 * once the portal may show their results.
 */
export function pemilihanUntukKartu(list: readonly PemilihanSaya[], now: Date = new Date()): PemilihanSaya[] {
  return list.filter((p) => {
    if (!p.dapatMemilih) return false;
    if (p.hasilTersedia) return true;
    if (p.status !== "dibuka") return false;
    const keadaan = keadaanPemilihan(p, now);
    return keadaan === "bisa_memilih" || keadaan === "sudah_memilih" || keadaan === "belum_mulai";
  });
}

function Baris({ pemilihan, now }: { pemilihan: PemilihanSaya; now: Date }) {
  const keadaan = keadaanPemilihan(pemilihan, now);
  const dibuka = pemilihan.status === "dibuka" && pemilihan.dapatMemilih;
  return (
    <li className="flex flex-col gap-3 border-b border-border pb-4 last:border-b-0 last:pb-0">
      <div className="flex flex-col gap-0.5">
        <span className="text-base font-medium">{pemilihan.nama}</span>
        {dibuka && keadaan !== "sudah_memilih" && (
          <span className="text-sm text-muted-foreground">
            {keadaan === "belum_mulai"
              ? `Dibuka ${formatTimestampLong(pemilihan.dibukaPada)}`
              : `Ditutup ${formatTimestampLong(pemilihan.ditutupPada)}`}
          </span>
        )}
      </div>

      {keadaan === "sudah_memilih" && pemilihan.waktuMemilih ? (
        <p className="text-base">
          <span className="font-medium text-emerald-700 dark:text-emerald-400">Sudah memilih</span>
          <span className="text-muted-foreground">
            {pemilihan.metode === "dibantu"
              ? ` · ${kalimatTandaTerima(pemilihan.waktuMemilih, "dibantu")}`
              : ` pada ${formatTimestampLong(pemilihan.waktuMemilih)}`}
          </span>
        </p>
      ) : dibuka && (keadaan === "bisa_memilih" || keadaan === "belum_mulai") ? (
        <p className="text-base">
          <span className="font-medium text-amber-700 dark:text-amber-400">Belum memilih</span>
        </p>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        {keadaan === "bisa_memilih" && (
          <Link href={suratSuaraPath(pemilihan.id)} className={cn(buttonVariants(), jemaatButtonClass)}>
            Berikan Suara
          </Link>
        )}
        {pemilihan.hasilTersedia && (
          <Link href={hasilPortalPath(pemilihan.id)} className={cn(buttonVariants({ variant: "outline" }), jemaatButtonClass)}>
            Lihat hasil
          </Link>
        )}
      </div>
    </li>
  );
}

/** Beranda's "Pemilihan Majelis" card (stage 14c). Renders nothing without an election to show. */
export function PemilihanKartu({ list, now = new Date() }: { list: readonly PemilihanSaya[]; now?: Date }) {
  const items = pemilihanUntukKartu(list, now);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="pemilihan-majelis" className="flex flex-col gap-4 rounded-xl border-2 border-primary/40 bg-card p-5">
      <h2 id="pemilihan-majelis" className="flex items-center gap-2 font-serif text-2xl leading-tight font-normal">
        <VoteIcon aria-hidden className="size-6 text-primary" />
        Pemilihan Majelis
      </h2>
      <ul className="flex flex-col gap-4">
        {items.map((p) => (
          <Baris key={p.id} pemilihan={p} now={now} />
        ))}
      </ul>
    </section>
  );
}
