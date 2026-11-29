import "server-only";

import type { ServerSupabase } from "@/lib/supabase/server";

/** How long after opening the emailed link the new password may be set (matches 0042's selesai_reset_password). */
export const RESET_WINDOW_SECONDS = 3600;

/**
 * Whether this session came from an emailed link (GoTrue records a recovery
 * link as amr method "otp") in the last hour (brief §17.5). The database
 * checks the same thing again in selesai_reset_password(); this only picks
 * what /auth/reset-password shows.
 */
export async function sesiResetBerlaku(supabase: ServerSupabase, now: number = Date.now()): Promise<boolean> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return false;
  const amr = (data.claims as { amr?: unknown }).amr;
  if (!Array.isArray(amr)) return false;
  const batas = Math.floor(now / 1000) - RESET_WINDOW_SECONDS;
  return amr.some((entry: unknown) => {
    const { method, timestamp } = (entry ?? {}) as { method?: unknown; timestamp?: unknown };
    return (method === "otp" || method === "recovery") && typeof timestamp === "number" && timestamp >= batas;
  });
}
