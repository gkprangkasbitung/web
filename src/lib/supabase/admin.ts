import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

import { supabaseEnv } from "./env";

/**
 * The service-role key bypasses RLS, so it is used only for what brief §3,
 * §17.5, and §18.7 allow: inviting and deleting auth users, creating Portal
 * Jemaat username accounts, setting a temporary password on a reset, and
 * (stage 14f) the Email Pemulihan steps (the verification table's functions
 * and setting the confirmed email) plus the server-side lookup of an
 * account's current auth email (username login, Lupa Password). The client
 * itself is never exported; callers get these operations and nothing else.
 * Permission checks happen in the route handlers and actions before any is
 * called.
 */
function adminClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("SUPABASE_SERVICE_ROLE_KEY must be set.");
  const { url } = supabaseEnv();
  return createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export type InviteResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "exists" | "rate_limited" | "failed"; message: string };

/**
 * auth.admin.inviteUserByEmail with `full_name` metadata (brief §6).
 * `portalJemaat` sets the `portal_jemaat` flag the invite template reads to
 * word the email for the Portal Jemaat (stage 11f); it grants nothing.
 */
export async function inviteUser({
  email,
  fullName,
  redirectTo,
  portalJemaat = false,
}: {
  email: string;
  fullName: string | null;
  redirectTo: string;
  portalJemaat?: boolean;
}): Promise<InviteResult> {
  const { data, error } = await adminClient().auth.admin.inviteUserByEmail(email, {
    data: { ...(fullName ? { full_name: fullName } : {}), ...(portalJemaat ? { portal_jemaat: true } : {}) },
    redirectTo,
  });
  if (error || !data.user) {
    const message = error?.message ?? "no user returned";
    const exists = error?.code === "email_exists" || /already (been )?registered/i.test(message);
    const rateLimited = error?.code === "over_email_send_rate_limit" || error?.status === 429;
    return { ok: false, reason: exists ? "exists" : rateLimited ? "rate_limited" : "failed", message };
  }
  return { ok: true, userId: data.user.id };
}

/** Deletes the auth user; profiles and user_roles cascade (brief §9.11). */
export async function deleteAuthUser(userId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const { error } = await adminClient().auth.admin.deleteUser(userId);
  return error ? { ok: false, message: error.message } : { ok: true };
}

export type CreateUsernameAccountResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "taken" | "failed"; message: string };

/**
 * A Portal Jemaat username account (brief §18.7): auth email
 * `{username}@{PORTAL_LOGIN_DOMAIN}`, already confirmed, with the temporary
 * password. The app_metadata keys make 0039's trigger link the jemaat, set
 * the username and the jemaat's name, and turn wajib_ganti_password on, in
 * the same transaction: if any of that fails, no auth user is left behind.
 * "taken" means the email (so the username) already exists; any database
 * refusal (jemaat already linked, a reserved word) comes back as "failed",
 * because GoTrue doesn't pass the Postgres error on.
 */
export async function createUsernameAccount({
  email,
  username,
  jemaatId,
  password,
  berlakuSampai,
}: {
  email: string;
  username: string;
  jemaatId: string;
  password: string;
  /** When the temporary password expires (stage 14e, §18.8); the trigger stores it on the profile. */
  berlakuSampai: string;
}): Promise<CreateUsernameAccountResult> {
  const { data, error } = await adminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { portal_username: username, portal_jemaat_id: jemaatId, portal_password_berlaku_sampai: berlakuSampai },
  });
  if (error || !data.user) {
    // Never the password: only GoTrue's own code and message.
    const message = error?.message ?? "no user returned";
    const taken = error?.code === "email_exists" || /already (been )?registered/i.test(message);
    return { ok: false, reason: taken ? "taken" : "failed", message };
  }
  return { ok: true, userId: data.user.id };
}

/** Sets a new (temporary) password on a password reset (§18.7). */
export async function setUserPassword(
  userId: string,
  password: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { error } = await adminClient().auth.admin.updateUserById(userId, { password });
  return error ? { ok: false, message: error.message } : { ok: true };
}

/** The account an identifier belongs to, as the server needs it (§17.5). The email never goes to the browser. */
export type AkunPortal = { userId: string; email: string; username: string | null; terhubungJemaat: boolean };

/**
 * Looks an account up by username, or else by email (case-insensitive),
 * through cari_akun_portal (0042, service_role only). null when there is no
 * such account; throws when the lookup itself failed, so callers fail
 * closed instead of guessing.
 */
export async function cariAkunPortal(by: { username: string } | { email: string }): Promise<AkunPortal | null> {
  const { data, error } = await adminClient().rpc(
    "cari_akun_portal",
    "username" in by ? { p_username: by.username } : { p_email: by.email },
  );
  if (error) throw new Error(`cari_akun_portal failed: ${error.code}`);
  const row = data?.[0];
  if (!row?.user_id || !row.email) return null;
  return { userId: row.user_id, email: row.email, username: row.username, terhubungJemaat: row.terhubung_jemaat === true };
}

/**
 * Sets the account's auth email, already confirmed (Email Pemulihan, §17.5).
 * profiles.email follows through 0001's trigger. "taken" when GoTrue says
 * so by code; it may also answer a bare 500 for a taken address, so the
 * caller checks with cariAkunPortal too.
 */
export async function setUserEmail(
  userId: string,
  email: string,
): Promise<{ ok: true } | { ok: false; reason: "taken" | "failed"; message: string }> {
  const { error } = await adminClient().auth.admin.updateUserById(userId, { email, email_confirm: true });
  if (!error) return { ok: true };
  const taken = error.code === "email_exists" || /already (been )?registered/i.test(error.message);
  return { ok: false, reason: taken ? "taken" : "failed", message: error.code ?? error.message };
}

export type CekKodeEmail =
  | { status: "cocok"; email: string }
  | { status: "salah"; sisa: number }
  | { status: "habis" | "kedaluwarsa" | "tidak_ada" };

/** The Email Pemulihan code table (0042): only a digest of the code ever reaches it. */
export const emailVerifikasi = {
  /** Stores a new code digest (replacing any older one); returns when it expires. */
  async simpan(userId: string, email: string, kodeHash: string): Promise<string> {
    const { data, error } = await adminClient().rpc("email_verifikasi_simpan", {
      p_user_id: userId,
      p_email: email,
      p_kode_hash: kodeHash,
    });
    if (error || !data) throw new Error(`email_verifikasi_simpan failed: ${error?.code ?? "no data"}`);
    return data;
  },
  /** One attempt, counted atomically in the database. */
  async cek(userId: string, kodeHash: string): Promise<CekKodeEmail> {
    const { data, error } = await adminClient().rpc("email_verifikasi_cek", { p_user_id: userId, p_kode_hash: kodeHash });
    const row = data?.[0];
    if (error || !row) throw new Error(`email_verifikasi_cek failed: ${error?.code ?? "no data"}`);
    if (row.status === "cocok" && row.email) return { status: "cocok", email: row.email };
    if (row.status === "salah") return { status: "salah", sisa: row.sisa };
    if (row.status === "habis" || row.status === "kedaluwarsa") return { status: row.status };
    return { status: "tidak_ada" };
  },
  async hapus(userId: string): Promise<void> {
    const { error } = await adminClient().rpc("email_verifikasi_hapus", { p_user_id: userId });
    if (error) throw new Error(`email_verifikasi_hapus failed: ${error.code}`);
  },
  /** The pending code's email and expiry (never the digest), or null. */
  async status(userId: string): Promise<{ email: string; kedaluwarsa: string; sisa: number } | null> {
    const { data, error } = await adminClient().rpc("email_verifikasi_status", { p_user_id: userId });
    if (error) throw new Error(`email_verifikasi_status failed: ${error.code}`);
    const row = data?.[0];
    return row ? { email: row.email, kedaluwarsa: row.kedaluwarsa, sisa: row.sisa } : null;
  },
};
