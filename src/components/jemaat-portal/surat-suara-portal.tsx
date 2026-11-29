"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { kirimSuaraAction, type KirimSuaraResult } from "@/app/jemaat/(portal)/pemilihan/[id]/actions";
import { SuratSuara, type PilihanSuara } from "@/components/pemilihan/surat-suara";
import { ALASAN_TERMINAL } from "@/lib/pemilihan/portal";
import type { Kandidat, Kontes, MetodeSuara } from "@/lib/pemilihan/types";

import { PemilihanInfo, TandaTerimaSuara, type TautanInfo } from "./pemilihan-info";

const OFFLINE = "Suara Anda belum terkirim karena koneksi terputus. Periksa internet Anda, lalu tekan Kirim Suara lagi.";

/**
 * `/jemaat/pemilihan/[id]`'s ballot (brief §18.3): the shared two-step
 * ballot in Portal Jemaat sizing, then the receipt. Choices stay in the
 * ballot's state until sent (no storage, no server draft), with a warning
 * before leaving the page. One send at a time: a second tap while the
 * first is in flight does nothing, and the database's unique key stops
 * any other second vote, which the action answers with the receipt.
 */
export function SuratSuaraPortal({
  pemilihanId,
  kontes,
  kandidat,
  tautanSelesai,
  kirim = kirimSuaraAction,
}: {
  pemilihanId: string;
  kontes: Kontes[];
  kandidat: Kandidat[];
  tautanSelesai: TautanInfo[];
  /** For tests; the Server Action by default. */
  kirim?: (input: unknown) => Promise<KirimSuaraResult>;
}) {
  const [tanda, setTanda] = useState<{ waktu: string; metode: MetodeSuara } | null>(null);
  const [berhenti, setBerhenti] = useState<string | null>(null);
  const mengirim = useRef(false);
  const tandaRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (tanda) tandaRef.current?.focus();
  }, [tanda]);

  async function onKirim(pilihan: PilihanSuara) {
    if (mengirim.current) throw new Error("sedang mengirim");
    mengirim.current = true;
    let result: KirimSuaraResult;
    try {
      result = await kirim({ pemilihanId, penatua: pilihan.penatua, ppj: pilihan.ppj });
    } catch {
      toast.error(OFFLINE);
      throw new Error("offline");
    } finally {
      mengirim.current = false;
    }

    if (result.status === "tercatat") {
      setTanda({ waktu: result.waktu, metode: result.metode });
      return;
    }
    if (ALASAN_TERMINAL.has(result.reason)) {
      setBerhenti(result.message);
      return;
    }
    toast.error(result.message);
    // Keep the confirmation open and the choices as they are.
    throw new Error(result.reason);
  }

  if (tanda) return <TandaTerimaSuara waktu={tanda.waktu} metode={tanda.metode} judulRef={tandaRef} tautan={tautanSelesai} />;
  if (berhenti) {
    return (
      <PemilihanInfo judul="Suara belum terkirim" tautan={tautanSelesai}>
        <p>{berhenti}</p>
      </PemilihanInfo>
    );
  }

  return (
    <SuratSuara
      kontes={kontes}
      kandidat={kandidat}
      onKirim={onKirim}
      besar
      // Below the portal's sticky mobile header (h-14); no header on desktop.
      stickyClassName="top-14 lg:top-0"
      peringatanKeluar
    />
  );
}
