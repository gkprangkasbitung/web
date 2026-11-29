import "server-only";

import { createHash } from "node:crypto";

import type { ServerSupabase } from "@/lib/supabase/server";

/**
 * The database's throttle (0034 auth_throttle; limits per bucket fixed in
 * private.auth_throttle_limits, 0039/0042) for the account-security forms of
 * stage 14f (brief §17.5):
 *
 * - `password_fail_akun`: wrong current passwords (Ganti Password, Email Pemulihan), 5 per 15 minutes per account.
 * - `email_verif_kirim`: Email Pemulihan codes, 1 per minute and 5 per hour per account.
 * - `lupa_password_id` / `lupa_password_ip`: Lupa Password, 1 per minute and 3 per hour per identifier, 10 per hour per IP.
 *
 * Subjects are SHA-256 digests, so no account id, identifier, or IP is stored.
 */
export type ThrottleBucket = "password_fail_akun" | "email_verif_kirim" | "lupa_password_id" | "lupa_password_ip";

/** Seconds to wait when the throttle can't be checked: fail closed. */
const UNAVAILABLE_WAIT = 60;

export function throttleSubject(prefix: string, value: string): string {
  return createHash("sha256").update(`${prefix}:${value}`).digest("hex");
}

/**
 * Seconds until another try is allowed for every (bucket, subject) pair; 0
 * means now. With `record`, an allowed call also counts one event for each
 * pair (all or nothing).
 */
export async function throttle(
  supabase: ServerSupabase,
  pairs: readonly { bucket: ThrottleBucket; subject: string }[],
  record: boolean,
): Promise<number> {
  const { data, error } = await supabase.rpc("auth_throttle", {
    p_buckets: pairs.map((pair) => pair.bucket),
    p_subjects: pairs.map((pair) => pair.subject),
    p_record: record,
  });
  if (error || typeof data !== "number") {
    console.error("[throttle] auth_throttle failed:", error?.code ?? "no data");
    return UNAVAILABLE_WAIT;
  }
  return data;
}

/** "N menit" for a wait in seconds (at least one minute). */
export function menit(seconds: number): string {
  return `${Math.max(1, Math.ceil(seconds / 60))} menit`;
}
