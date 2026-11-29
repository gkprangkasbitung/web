import { CircleCheckIcon, InfoIcon } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { formatTimestampLong } from "@/lib/dates";
import type { MetodeSuara } from "@/lib/pemilihan/types";
import { cn } from "cn";

import { jemaatButtonClass } from "./control-classes";

export type TautanInfo = { href: string; label: string };

/** The receipt's sentence (brief §18.3, §18.5): when, never what. */
export function kalimatTandaTerima(waktu: string, metode: MetodeSuara | null): string {
  const kapan = formatTimestampLong(waktu);
  return metode === "dibantu" ? `Suara Anda dicatat oleh panitia pada ${kapan}` : `Suara Anda tercatat pada ${kapan}`;
}

function Tautan({ tautan }: { tautan: TautanInfo[] }) {
  if (tautan.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      {tautan.map((t, i) => (
        <Link
          key={t.href}
          href={t.href}
          className={cn(buttonVariants({ variant: i === 0 ? "default" : "outline" }), jemaatButtonClass)}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

/**
 * The page shown instead of the ballot when the caller can't vote (not
 * open yet, closed, not a voter, unknown election): information, not an
 * error page.
 */
export function PemilihanInfo({
  judul,
  children,
  tautan = [],
}: {
  judul: string;
  children: React.ReactNode;
  tautan?: TautanInfo[];
}) {
  return (
    <section aria-labelledby="pemilihan-info" className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <InfoIcon aria-hidden className="mt-1 size-5 shrink-0 text-primary" />
        <div className="flex flex-col gap-2">
          <h2 id="pemilihan-info" className="text-lg font-semibold">
            {judul}
          </h2>
          <div className="flex flex-col gap-2 text-base text-muted-foreground">{children}</div>
        </div>
      </div>
      <Tautan tautan={tautan} />
    </section>
  );
}

/**
 * The receipt after voting: the time in WIB and, for an assisted vote, that
 * the panitia recorded it. It never shows the choices (§18.2).
 */
export function TandaTerimaSuara({
  waktu,
  metode,
  judulRef,
  tautan = [],
}: {
  waktu: string;
  metode: MetodeSuara | null;
  judulRef?: React.Ref<HTMLHeadingElement>;
  tautan?: TautanInfo[];
}) {
  return (
    <section
      aria-labelledby="tanda-terima"
      className="flex flex-col gap-4 rounded-xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950 sm:p-6 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-100"
    >
      <div className="flex items-start gap-3">
        <CircleCheckIcon aria-hidden className="mt-1 size-6 shrink-0" />
        <div className="flex flex-col gap-2">
          <h2 id="tanda-terima" ref={judulRef} tabIndex={-1} className="text-lg font-semibold outline-none">
            Terima kasih, suara Anda sudah diterima
          </h2>
          <p className="text-base">{kalimatTandaTerima(waktu, metode)}.</p>
          <p className="text-sm opacity-80">
            Pilihan Anda dirahasiakan dan tidak ditampilkan di sini. Suara tidak dapat diubah setelah dikirim.
          </p>
        </div>
      </div>
      <Tautan tautan={tautan} />
    </section>
  );
}
