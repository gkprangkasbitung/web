"use server";

import { after } from "next/server";
import { z } from "zod";

import { getClientIp } from "@/lib/activity-log";
import { menit, throttle, throttleSubject } from "@/lib/auth/throttle";
import { sendPasswordResetEmail } from "@/lib/auth/verify-password";
import { isPortalInternalEmail } from "@/lib/portal-login-domain";
import { normalizeUsername } from "@/lib/portal-username";
import { siteOrigin } from "@/lib/site-url";
import { cariAkunPortal } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type LupaPasswordState = { error: string | null; terkirim: boolean };

/**
 * Every answer that isn't a validation error or the throttle takes exactly
 * this long from the start of the request, whether or not an email goes out:
 * the lookup and the send happen after the response (next/server `after`).
 */
const RESPONSE_MS = 1200;

const identifierSchema = z.string().trim().min(1, "Masukkan username atau email.").max(254, "Username atau email terlalu panjang.");

async function waitUntil(started: number, ms: number): Promise<void> {
  const left = ms - (Date.now() - started);
  if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
}

/** "nama@contoh.com" is an email (lowercased); anything else a username (normalized like the login). */
function normalisasiIdentifier(value: string): { email: string } | { username: string } {
  return value.includes("@") ? { email: value.toLowerCase() } : { username: normalizeUsername(value) };
}

/**
 * Finds the account and, only for one linked to a jemaat whose auth email is
 * a real address (not the internal PORTAL_LOGIN_DOMAIN), asks Supabase for
 * the reset email. Runs after the response; its failures go to the server
 * log without the identifier.
 */
async function kirimJikaAda(identifier: { email: string } | { username: string }): Promise<void> {
  try {
    const origin = siteOrigin();
    if (!origin) {
      console.error("[lupa-password] SITE_URL is missing or invalid; no reset email sent.");
      return;
    }
    const akun = await cariAkunPortal(identifier);
    if (!akun || !akun.terhubungJemaat || isPortalInternalEmail(akun.email)) return;
    await sendPasswordResetEmail(akun.email, `${origin}/auth/reset-password`);
  } catch (error) {
    console.error("[lupa-password]", error instanceof Error ? error.message : "sending failed");
  }
}

/**
 * Lupa Password (brief §17.5): a username or an email. The answer is always
 * the same sentence after the same time, so it never tells whether the
 * account exists or has an email pemulihan. Limited per identifier (1 per
 * minute, 3 per hour) and per IP (10 per hour); the limit counts every
 * request alike, existing account or not.
 */
export async function mintaResetPassword(_previous: LupaPasswordState, formData: FormData): Promise<LupaPasswordState> {
  const started = Date.now();
  const parsed = identifierSchema.safeParse(formData.get("identifier") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Masukkan username atau email.", terkirim: false };
  const identifier = normalisasiIdentifier(parsed.data);
  const key = "email" in identifier ? `email:${identifier.email}` : `username:${identifier.username}`;

  const supabase = await createClient();
  const ip = await getClientIp();
  const wait = await throttle(
    supabase,
    [
      { bucket: "lupa_password_id", subject: throttleSubject("lupa", key) },
      { bucket: "lupa_password_ip", subject: throttleSubject("ip", ip ?? "unknown") },
    ],
    true,
  );
  if (wait > 0) {
    await waitUntil(started, 800);
    return { error: `Terlalu banyak permintaan. Coba lagi dalam ${menit(wait)}.`, terkirim: false };
  }

  after(() => kirimJikaAda(identifier));
  await waitUntil(started, RESPONSE_MS);
  return { error: null, terkirim: true };
}
