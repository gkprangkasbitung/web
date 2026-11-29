import "server-only";

import { createHash, randomInt } from "node:crypto";

import type { ServerSupabase } from "@/lib/supabase/server";

import { menit, throttle, throttleSubject } from "./throttle";
import { verifyCurrentPassword } from "./verify-password";

/**
 * Server pieces of the Portal Jemaat's account security (brief §17.5,
 * stage 14f): the current-password check with its own throttle, and the
 * Email Pemulihan code. Neither a password nor a code is ever logged,
 * stored, or echoed back.
 */

/** Every refused current password takes at least this long. */
const MIN_REFUSAL_MS = 800;

async function padSince(started: number): Promise<void> {
  const left = MIN_REFUSAL_MS - (Date.now() - started);
  if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
}

function passwordFailPair(userId: string) {
  return [{ bucket: "password_fail_akun" as const, subject: throttleSubject("akun", userId) }];
}

/**
 * Re-checks the signed-in account's current password: null when right,
 * otherwise the message to show. 5 wrong ones per 15 minutes per account
 * (`password_fail_akun`), then a wait.
 */
export async function cekPasswordSaatIni(
  supabase: ServerSupabase,
  user: { id: string; email: string },
  password: string,
): Promise<string | null> {
  const started = Date.now();
  const wait = await throttle(supabase, passwordFailPair(user.id), false);
  if (wait > 0) {
    await padSince(started);
    return `Terlalu banyak percobaan password yang salah. Coba lagi dalam ${menit(wait)}.`;
  }
  const result = await verifyCurrentPassword(user.email, password);
  if (result === "ok") return null;
  if (result === "wrong") {
    await throttle(supabase, passwordFailPair(user.id), true);
    await padSince(started);
    return "Password saat ini salah.";
  }
  await padSince(started);
  return result === "rate_limited"
    ? "Terlalu banyak percobaan. Coba lagi beberapa saat lagi."
    : "Password tidak bisa diperiksa sekarang. Coba lagi beberapa saat lagi.";
}

/** A 6-digit Email Pemulihan code from crypto.randomInt (uniform). */
export function buatKodeVerifikasi(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

/**
 * What the database stores instead of the code: a SHA-256 digest salted
 * with the account id, so equal codes of two accounts don't match.
 */
export function hashKodeVerifikasi(userId: string, kode: string): string {
  return createHash("sha256").update(`email-pemulihan:${userId}:${kode}`).digest("hex");
}
