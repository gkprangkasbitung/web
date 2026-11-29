"use client";

import { PrinterIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatTimestamp } from "@/lib/dates";

/** One account's login details, as the server returned them once (brief §18.7). */
export type SlipAccount = {
  nama: string;
  username: string;
  password: string;
  disesuaikan?: boolean;
  /** When the temporary password expires (stage 14e, §18.8). */
  berlakuSampai?: string;
  /** The sheet/wilayah the slips are grouped by (an election import). */
  kelompok?: string | null;
};

const TANPA_KELOMPOK = "Tanpa kelompok";

/** Slips per sheet/wilayah, each sorted by name (brief §18.8). */
export function kelompokkanSlip(accounts: readonly SlipAccount[]): { kelompok: string; accounts: SlipAccount[] }[] {
  const groups = new Map<string, SlipAccount[]>();
  for (const account of accounts) {
    const key = account.kelompok || TANPA_KELOMPOK;
    groups.set(key, [...(groups.get(key) ?? []), account]);
  }
  const collator = new Intl.Collator("id", { sensitivity: "base", numeric: true });
  return [...groups.entries()]
    .sort(([a], [b]) => (a === TANPA_KELOMPOK ? 1 : b === TANPA_KELOMPOK ? -1 : collator.compare(a, b)))
    .map(([kelompok, list]) => ({ kelompok, accounts: [...list].sort((x, y) => collator.compare(x.nama, y.nama)) }));
}

const subscribe = () => () => {};

/** The site's origin, for the "Masuk di …" line; empty during SSR. */
function useOrigin(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => "",
  );
}

/**
 * The on-screen table of new login details: name, username, temporary
 * password. Shown once; nothing here is stored anywhere.
 */
export function PasswordTable({ accounts }: { accounts: readonly SlipAccount[] }) {
  return (
    <div className="max-h-[50vh] overflow-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-card text-left text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="px-3 py-2 font-medium">
              Nama
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Username
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Password sementara
            </th>
            {accounts.some((a) => a.berlakuSampai) && (
              <th scope="col" className="px-3 py-2 font-medium">
                Berlaku sampai
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {accounts.map((account) => (
            <tr key={account.username} className="border-b border-border last:border-0">
              <td className="px-3 py-2">{account.nama}</td>
              <td className="px-3 py-2">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono">{account.username}</span>
                  {account.disesuaikan && <Badge variant="neutral">disesuaikan</Badge>}
                </span>
              </td>
              <td className="px-3 py-2 font-mono tracking-wide">{account.password}</td>
              {accounts.some((a) => a.berlakuSampai) && (
                <td className="px-3 py-2">{account.berlakuSampai ? formatTimestamp(account.berlakuSampai) : "—"}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Slip({ account, origin, serahkan }: { account: SlipAccount; origin: string; serahkan: boolean }) {
  return (
    <section className="flex break-inside-avoid flex-col gap-3 rounded-lg border border-dashed border-black p-5 text-[11pt] leading-snug">
      <div>
        <p className="text-[9pt] tracking-[0.1em] uppercase">Portal Jemaat</p>
        <p className="text-[13pt] font-semibold">GKP Rangkasbitung</p>
      </div>
      <dl className="flex flex-col gap-2">
        <div>
          <dt className="text-[9pt]">Nama</dt>
          <dd className="font-medium">{account.nama}</dd>
        </div>
        <div>
          <dt className="text-[9pt]">Username</dt>
          <dd className="font-mono text-[14pt] font-semibold">{account.username}</dd>
        </div>
        <div>
          <dt className="text-[9pt]">Password sementara</dt>
          <dd className="font-mono text-[14pt] font-semibold tracking-[0.08em]">{account.password}</dd>
        </div>
        {account.berlakuSampai && (
          <div>
            <dt className="text-[9pt]">Berlaku sampai</dt>
            <dd className="font-medium">{formatTimestamp(account.berlakuSampai)}</dd>
          </div>
        )}
      </dl>
      <p className="text-[9.5pt]">
        Masuk di <span className="font-mono">{origin}/portal/masuk</span>. Saat pertama masuk, Anda akan diminta membuat
        password baru. Simpan slip ini sampai password diganti, lalu musnahkan.
      </p>
      {serahkan && <p className="text-[9.5pt] font-semibold">Serahkan langsung kepada yang bersangkutan.</p>}
    </section>
  );
}

/**
 * The printable slips (one per account, two per row on A4, dashed cut
 * lines), rendered into <body> so the print stylesheet in globals.css can
 * hide everything else. Invisible on screen. `perKelompok` (an election
 * import) groups them per sheet/wilayah, each group on its own page and
 * sorted by name, with the hand-over line.
 */
function PrintableSlips({ accounts, perKelompok }: { accounts: readonly SlipAccount[]; perKelompok: boolean }) {
  const origin = useOrigin();
  if (!origin) return null;
  return createPortal(
    <div className="slip-cetak hidden bg-white text-black" aria-hidden="true">
      {perKelompok ? (
        kelompokkanSlip(accounts).map((group, index) => (
          <div key={group.kelompok} className={index > 0 ? "break-before-page" : undefined}>
            <h2 className="mb-3 text-[12pt] font-semibold">
              {group.kelompok} · {group.accounts.length} akun
            </h2>
            <div className="grid grid-cols-2 gap-4">
              {group.accounts.map((account) => (
                <Slip key={account.username} account={account} origin={origin} serahkan />
              ))}
            </div>
          </div>
        ))
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {accounts.map((account) => (
            <Slip key={account.username} account={account} origin={origin} serahkan={false} />
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}

/** "Cetak Slip": the browser's print dialog, showing only the slips. */
export function PrintSlipsButton({
  accounts,
  perKelompok = false,
  label = "Cetak Slip",
}: {
  accounts: readonly SlipAccount[];
  perKelompok?: boolean;
  label?: string;
}) {
  return (
    <>
      <Button type="button" onClick={() => window.print()}>
        <PrinterIcon aria-hidden />
        {label}
      </Button>
      <PrintableSlips accounts={accounts} perKelompok={perKelompok} />
    </>
  );
}

export const SHOWN_ONCE =
  "Password sementara hanya ditampilkan sekali dan tidak disimpan. Cetak slipnya sekarang; kalau terlewat, password harus direset.";
