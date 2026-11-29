"use server";

import { z } from "zod";

import { requireJemaat } from "@/lib/auth/session";
import { loadPemilihanAktifSaya } from "@/lib/pemilihan/data";
import { berikanSuara } from "@/lib/pemilihan/mutations";
import { pesanSuaraRamah } from "@/lib/pemilihan/portal";
import type { MetodeSuara, PemilihanErrorReason } from "@/lib/pemilihan/types";
import { createClient } from "@/lib/supabase/server";

export type KirimSuaraResult =
  | { status: "tercatat"; waktu: string; metode: MetodeSuara }
  | { status: "gagal"; reason: PemilihanErrorReason; message: string };

/**
 * Sends the signed-in jemaat's ballot (brief §18.3) through
 * `berikanSuara` (Zod → portal.berikan_suara → activity log, never the
 * choices). "Already voted" (a second tab, a double tap, a retry after a
 * lost response) is not an error for the voter: it answers with the
 * recorded time and method, so the page shows the receipt.
 */
export async function kirimSuaraAction(input: unknown): Promise<KirimSuaraResult> {
  const user = await requireJemaat();
  const supabase = await createClient();
  const result = await berikanSuara({ supabase, user }, input);
  if (result.ok) return { status: "tercatat", waktu: result.data.waktu, metode: "mandiri" };

  if (result.reason === "sudah_memilih") {
    const id = z.object({ pemilihanId: z.uuid() }).safeParse(input);
    const tercatat = id.success
      ? await loadPemilihanAktifSaya(supabase)
          .then((list) => list.find((p) => p.id === id.data.pemilihanId) ?? null)
          .catch(() => null)
      : null;
    if (tercatat?.sudahMemilih && tercatat.waktuMemilih) {
      return { status: "tercatat", waktu: tercatat.waktuMemilih, metode: tercatat.metode ?? "mandiri" };
    }
  }

  return { status: "gagal", reason: result.reason, message: pesanSuaraRamah(result.reason, result.message) };
}
