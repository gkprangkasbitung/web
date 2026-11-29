"use client";

import { FileSpreadsheetIcon, FileTextIcon, Loader2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { LABEL_FORMAT, namaFileEkspor, unduhBlob, type AkunEkspor, type FormatEkspor } from "@/lib/akun-ekspor";
import { apiFetch, errorMessage } from "@/lib/api-client";

/**
 * "Unduh Excel" / "Unduh PDF" (brief §18.8, stage 14f). The file is built in
 * this browser from the accounts the page holds in memory (the writers and
 * their libraries are loaded on demand); nothing is sent to the server
 * except the format and the count, for the activity log.
 */
export function EksporAkunButtons({
  accounts,
  pemilihanId,
  pemilihanNama,
  onDiekspor,
}: {
  accounts: readonly AkunEkspor[];
  pemilihanId: string;
  pemilihanNama: string;
  /** Called with the number of accounts in the file once it is downloaded. */
  onDiekspor: (jumlah: number) => void;
}) {
  const [busy, setBusy] = useState<FormatEkspor | null>(null);

  async function ekspor(format: FormatEkspor) {
    if (busy || accounts.length === 0) return;
    setBusy(format);
    const jumlah = accounts.length;
    try {
      const blob =
        format === "xlsx"
          ? (await import("@/lib/akun-ekspor-xlsx")).buatXlsx(accounts)
          : await (await import("@/lib/akun-ekspor-pdf")).buatPdf(accounts, {
              pemilihanNama,
              origin: window.location.origin,
            });
      unduhBlob(blob, namaFileEkspor(pemilihanNama, format));
      onDiekspor(jumlah);
    } catch (error) {
      console.error("[ekspor-akun] building the file failed:", error instanceof Error ? error.name : typeof error);
      toast.error(`File ${LABEL_FORMAT[format]} gagal dibuat. Coba lagi.`);
      setBusy(null);
      return;
    }
    try {
      await apiFetch(`/api/admin/pemilihan/${pemilihanId}/akun/ekspor`, { method: "POST", body: { format, jumlah } });
      toast.success(`${jumlah} akun diekspor ke ${LABEL_FORMAT[format]}. Hapus file setelah slip diserahkan.`);
    } catch (error) {
      // The file is already downloaded; only the log entry is missing.
      toast.warning(`File sudah diunduh, tetapi pencatatan log gagal: ${errorMessage(error)}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => void ekspor("xlsx")} disabled={busy !== null || accounts.length === 0}>
        {busy === "xlsx" ? <Loader2Icon aria-hidden className="motion-safe:animate-spin" /> : <FileSpreadsheetIcon aria-hidden />}
        Unduh Excel
      </Button>
      <Button type="button" variant="outline" onClick={() => void ekspor("pdf")} disabled={busy !== null || accounts.length === 0}>
        {busy === "pdf" ? <Loader2Icon aria-hidden className="motion-safe:animate-spin" /> : <FileTextIcon aria-hidden />}
        Unduh PDF
      </Button>
    </>
  );
}
