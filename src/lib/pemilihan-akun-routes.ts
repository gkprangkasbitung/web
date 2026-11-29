import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { logActivity, quote } from "@/lib/activity-log";
import { fail, ok, parseBody } from "@/lib/api";
import { requirePermissionApi, type AuthUser } from "@/lib/auth/session";
import { loadAkunImpor } from "@/lib/pemilihan/admin-data";
import {
  AKUN_BATCH,
  eksporAkunInputSchema,
  prosesAkunInputSchema,
  resetAkunInputSchema,
  ringkasAkun,
  type AkunBelumLogin,
  type AkunSlip,
  type HasilBatchAkun,
  type HasilResetAkun,
} from "@/lib/pemilihan/admin-types";
import { PemilihanError } from "@/lib/pemilihan/data";
import { portalLoginDomain } from "@/lib/portal-login-domain";
import { usernameDasar, usernameError } from "@/lib/portal-username";
import { setUserPassword } from "@/lib/supabase/admin";
import type { ServerSupabase } from "@/lib/supabase/server";
import { generateTempPassword } from "@/lib/temp-password";
import { createWithRetry } from "@/lib/username-accounts-routes";
import { idParams } from "@/lib/validation";

/**
 * Portal Jemaat accounts for an election's peserta (brief §18.8, stage 14e).
 *
 * The run is driven by the panitia's page: each POST to …/akun/proses makes
 * at most AKUN_BATCH accounts and answers with their temporary passwords,
 * once, for the slips. The state (menunggu / dibuat / sudah_ada / gagal)
 * lives in pemilihan_impor_akun, so a closed page or a restarted server only
 * pauses the run; the lease in pemilihan_proses_akun lets one run per
 * election go at a time.
 *
 * Passwords exist only in these responses (no-store). They are never
 * stored, logged, or written to the console: error paths log codes only,
 * and the activity log records counts.
 */

const NOT_FOUND = "Pemilihan tidak ditemukan.";
const GENERIC_ERROR = "Terjadi kesalahan di server. Coba lagi.";
/** A pause between two accounts, so a run of hundreds doesn't hammer Auth. */
const JEDA_MS = 100;

type RouteContext = { params: Promise<Record<string, string | string[] | undefined>> };

function noStore(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "no-store");
  return response;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The database's own words for its refusals; a code only in the server log otherwise. */
function failFromDb(error: Pick<PostgrestError, "code" | "message">, fn: string): NextResponse {
  switch (error.code) {
    case "42501":
      return fail("Kamu tidak punya akses untuk tindakan ini.", 403);
    case "P0002":
      return fail(error.message || NOT_FOUND, 404);
    case "55P03":
      return fail(error.message, 409);
    case "22023":
      return fail(error.message, 400);
    default:
      console.error(`[pemilihan-akun] ${fn} failed with code ${error.code}`);
      return fail(GENERIC_ERROR, 500);
  }
}

async function namaPemilihan(
  supabase: ServerSupabase,
  id: string,
): Promise<{ nama: string; masaBerlakuHari: number } | NextResponse> {
  const { data, error } = await supabase.from("pemilihan").select("nama, masa_berlaku_password_hari").eq("id", id).maybeSingle();
  if (error) return failFromDb(error, "pemilihan");
  if (!data) return fail(NOT_FOUND, 404);
  return { nama: data.nama, masaBerlakuHari: data.masa_berlaku_password_hari };
}

async function sudahPunyaAkun(supabase: ServerSupabase, jemaatId: string): Promise<boolean | null> {
  const { data, error } = await supabase.rpc("pemilihan_jemaat_akun", { p_jemaat_ids: [jemaatId] });
  if (error) {
    console.error("[pemilihan-akun] pemilihan_jemaat_akun failed:", error.code);
    return null;
  }
  return data?.[0]?.punya_akun === true;
}

async function log(supabase: ServerSupabase, user: AuthUser, activity: string) {
  await logActivity({ supabase, user, module: "pemilihan", activity });
}

/**
 * POST /api/admin/pemilihan/[id]/akun/proses (pemilihan:update), body
 * `{ token?, mode? }`: without a token, starts a run ("menunggu": the
 * accounts still to make; "gagal": only the ones that failed); with one,
 * continues it. 409 while another run holds the lease. Draft or dibuka only.
 */
export async function prosesAkunRoute(request: Request, context: RouteContext): Promise<NextResponse> {
  const auth = await requirePermissionApi("pemilihan", "update");
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const params = idParams.safeParse(await context.params);
  if (!params.success) return fail(NOT_FOUND, 404);
  const id = params.data.id;
  const body = await parseBody(request, prosesAkunInputSchema);
  if (!body.ok) return body.response;

  try {
    portalLoginDomain();
  } catch (error) {
    console.error("[pemilihan-akun]", error instanceof Error ? error.message : error);
    return fail(GENERIC_ERROR, 500);
  }

  const pemilihan = await namaPemilihan(supabase, id);
  if (pemilihan instanceof NextResponse) return pemilihan;

  let token = body.data.token;
  if (!token) {
    const started = await supabase.rpc("pemilihan_akun_mulai", { p_pemilihan_id: id, p_mode: body.data.mode });
    if (started.error) return failFromDb(started.error, "pemilihan_akun_mulai");
    token = started.data;
  }

  const claimed = await supabase.rpc("pemilihan_akun_klaim", { p_pemilihan_id: id, p_token: token, p_batas: AKUN_BATCH });
  if (claimed.error) return failFromDb(claimed.error, "pemilihan_akun_klaim");
  const rows = claimed.data ?? [];

  const akun: AkunSlip[] = [];
  const gagal: HasilBatchAkun["gagal"] = [];
  const hasil: { jemaat_id: string; status: "dibuat" | "sudah_ada" | "gagal"; error: string | null }[] = [];

  for (const [index, row] of rows.entries()) {
    if (index > 0) await sleep(JEDA_MS);
    const base = usernameDasar(row.nama);
    if (!base || usernameError(base) !== null) {
      const error = "Username tidak bisa dibuat otomatis dari nama ini. Buat akunnya lewat \"Buat akun username\".";
      gagal.push({ jemaatId: row.jemaat_id, nama: row.nama_tampilan, error });
      hasil.push({ jemaat_id: row.jemaat_id, status: "gagal", error });
      continue;
    }
    const password = generateTempPassword();
    const outcome = await createWithRetry({
      base,
      jemaatId: row.jemaat_id,
      password,
      berlakuSampai: row.berlaku_sampai,
      linkedNow: () => sudahPunyaAkun(supabase, row.jemaat_id),
    });
    if (outcome.ok) {
      akun.push({
        jemaatId: row.jemaat_id,
        nama: row.nama_tampilan,
        kelompok: row.kelompok_wilayah,
        username: outcome.username,
        password,
        berlakuSampai: row.berlaku_sampai,
        disesuaikan: outcome.username !== base,
      });
      hasil.push({ jemaat_id: row.jemaat_id, status: "dibuat", error: null });
    } else if (outcome.linked) {
      // Made elsewhere meanwhile: idempotent, nothing new here.
      hasil.push({ jemaat_id: row.jemaat_id, status: "sudah_ada", error: null });
    } else {
      gagal.push({ jemaatId: row.jemaat_id, nama: row.nama_tampilan, error: outcome.error });
      hasil.push({ jemaat_id: row.jemaat_id, status: "gagal", error: outcome.error });
    }
  }

  // The accounts exist now; a failure from here on never hides their passwords.
  let peringatan: string | null = null;
  if (hasil.length > 0) {
    const recorded = await supabase.rpc("pemilihan_akun_catat", { p_pemilihan_id: id, p_hasil: hasil });
    if (recorded.error) {
      console.error("[pemilihan-akun] pemilihan_akun_catat failed:", recorded.error.code);
      peringatan = "Akun sudah dibuat, tetapi statusnya gagal dicatat. Cetak slip ini sekarang, lalu muat ulang halaman.";
    }
  }
  const selesai = rows.length < AKUN_BATCH;
  if (selesai) {
    const released = await supabase.rpc("pemilihan_akun_selesai", { p_pemilihan_id: id, p_token: token });
    if (released.error) console.error("[pemilihan-akun] pemilihan_akun_selesai failed:", released.error.code);
  }

  if (akun.length > 0 || gagal.length > 0) {
    await log(
      supabase,
      user,
      `Membuat ${akun.length} akun portal dari impor pemilihan ${quote(pemilihan.nama)} (${gagal.length} gagal)`,
    );
  }

  let ringkasan = { menunggu: 0, dibuat: 0, sudah_ada: 0, gagal: 0 };
  try {
    ringkasan = ringkasAkun(await loadAkunImpor(supabase, id));
  } catch (error) {
    console.error("[pemilihan-akun] status failed:", error instanceof PemilihanError ? error.reason : typeof error);
    peringatan ??= "Status akun gagal dimuat. Muat ulang halaman setelah mencetak slip.";
  }

  return noStore(ok({ token, selesai, akun, gagal, ringkasan, peringatan } satisfies HasilBatchAkun));
}

/**
 * GET /api/admin/pemilihan/[id]/akun/belum-login (pemilihan:update): the
 * election's username accounts that never signed in, for the bulk reset's
 * confirmation. No password, no email.
 */
export async function belumLoginRoute(_request: Request, context: RouteContext): Promise<NextResponse> {
  const auth = await requirePermissionApi("pemilihan", "update");
  if (!auth.ok) return auth.response;
  const params = idParams.safeParse(await context.params);
  if (!params.success) return fail(NOT_FOUND, 404);
  const { data, error } = await auth.supabase.rpc("pemilihan_akun_belum_login", { p_pemilihan_id: params.data.id });
  if (error) return failFromDb(error, "pemilihan_akun_belum_login");
  return noStore(
    ok(
      (data ?? []).map(
        (row): AkunBelumLogin => ({ userId: row.user_id, nama: row.nama_tampilan, kelompok: row.kelompok_wilayah }),
      ),
    ),
  );
}

/**
 * POST /api/admin/pemilihan/[id]/akun/reset (pemilihan:update), body
 * `{ userIds }` (at most AKUN_BATCH): resets the password of those accounts
 * that are still the election's never-signed-in username accounts. Each
 * gets a temporary password valid for the election's masa berlaku, through
 * siapkan_reset_password (sessions revoked, flag on) and then GoTrue.
 */
export async function resetAkunRoute(request: Request, context: RouteContext): Promise<NextResponse> {
  const auth = await requirePermissionApi("pemilihan", "update");
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const params = idParams.safeParse(await context.params);
  if (!params.success) return fail(NOT_FOUND, 404);
  const id = params.data.id;
  const body = await parseBody(request, resetAkunInputSchema);
  if (!body.ok) return body.response;

  const pemilihan = await namaPemilihan(supabase, id);
  if (pemilihan instanceof NextResponse) return pemilihan;

  const daftar = await supabase.rpc("pemilihan_akun_belum_login", { p_pemilihan_id: id });
  if (daftar.error) return failFromDb(daftar.error, "pemilihan_akun_belum_login");
  const byUser = new Map((daftar.data ?? []).map((row) => [row.user_id, row]));
  if (body.data.userIds.some((userId) => !byUser.has(userId))) {
    return fail("Ada akun yang sudah pernah masuk atau bukan peserta pemilihan ini. Muat ulang halaman.", 400);
  }

  const berlakuSampai = new Date(Date.now() + pemilihan.masaBerlakuHari * 24 * 60 * 60 * 1000).toISOString();
  const result: HasilResetAkun = { akun: [], gagal: [] };
  for (const userId of body.data.userIds) {
    const row = byUser.get(userId)!;
    const prepared = await supabase.rpc("siapkan_reset_password", { p_user_id: userId, p_berlaku_sampai: berlakuSampai });
    const target = prepared.data?.[0];
    if (prepared.error || !target) {
      if (prepared.error) console.error("[pemilihan-akun] siapkan_reset_password failed:", prepared.error.code);
      result.gagal.push({ nama: row.nama_tampilan, error: prepared.error?.code === "22023" ? prepared.error.message : GENERIC_ERROR });
      continue;
    }
    const password = generateTempPassword();
    const set = await setUserPassword(userId, password);
    if (!set.ok) {
      // The flag stays on: the account must still change its (old) password.
      console.error("[pemilihan-akun] updateUserById failed");
      result.gagal.push({ nama: row.nama_tampilan, error: GENERIC_ERROR });
      continue;
    }
    result.akun.push({
      jemaatId: row.jemaat_id,
      nama: row.nama_tampilan,
      kelompok: row.kelompok_wilayah,
      username: target.username ?? row.username,
      password,
      berlakuSampai: target.berlaku_sampai,
      disesuaikan: false,
    });
  }

  if (result.akun.length > 0) {
    await log(
      supabase,
      user,
      `Mereset password ${result.akun.length} akun yang belum pernah login pada pemilihan ${quote(pemilihan.nama)}` +
        (result.gagal.length > 0 ? ` (${result.gagal.length} gagal)` : ""),
    );
  }
  if (result.akun.length === 0) return noStore(fail(result.gagal[0]?.error ?? GENERIC_ERROR, 400));
  return noStore(ok(result));
}

/**
 * POST /api/admin/pemilihan/[id]/akun/ekspor (pemilihan:update), body
 * `{ format, jumlah }`: logs that the page exported its account list
 * (brief §18.8). The file itself is made in the browser from the batch
 * responses; this request carries no name, username, or password, and
 * the server has none to send back.
 */
export async function eksporAkunRoute(request: Request, context: RouteContext): Promise<NextResponse> {
  const auth = await requirePermissionApi("pemilihan", "update");
  if (!auth.ok) return auth.response;
  const params = idParams.safeParse(await context.params);
  if (!params.success) return fail(NOT_FOUND, 404);
  const body = await parseBody(request, eksporAkunInputSchema);
  if (!body.ok) return body.response;
  const pemilihan = await namaPemilihan(auth.supabase, params.data.id);
  if (pemilihan instanceof NextResponse) return pemilihan;
  await log(
    auth.supabase,
    auth.user,
    `Mengekspor daftar akun pemilihan ${quote(pemilihan.nama)} (${body.data.jumlah} akun, format ${body.data.format === "xlsx" ? "Excel" : "PDF"})`,
  );
  return noStore(ok({ dicatat: true }));
}
