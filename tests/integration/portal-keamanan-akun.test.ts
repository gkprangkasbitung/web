/**
 * Stage 14f (brief §17.5, §18.8): Portal Jemaat account security against the
 * real local GoTrue, Postgres, and Mailpit (the app's SMTP is Mailpit's
 * port 54325, supabase/config.toml).
 *
 * - Ganti Password: a wrong current password refused and throttled; a right
 *   one changes it, signs the other device out, clears the temporary flags.
 * - Email Pemulihan: code by email, stored only as a digest; 5 wrong codes →
 *   a new code is needed; an expired code refused; an address of another
 *   account refused kindly; afterwards username login, email login, and
 *   removing the email all work.
 * - Lupa Password: identical answers (and timing) for a username without
 *   an email, with one, and unknown; only the one with an email gets mail;
 *   the link resets the password and clears the flags.
 * - Export log route; no password or code in any response, log, or the
 *   container logs.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** Work scheduled with next/server `after` (Lupa Password's send), run right away and awaited by the tests. */
const pendingAfter: Promise<unknown>[] = [];
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
  after: (task: () => unknown) => {
    pendingAfter.push(Promise.resolve().then(task));
  },
}));

import { actAs, call, createTestUser, latestMail, serviceClient, setRequestHeaders, signIn, type Session } from "./harness";

// The app's SMTP (stage 14f): Mailpit on the local stack.
process.env.SMTP_HOST = "127.0.0.1";
process.env.SMTP_PORT = "54325";
process.env.SMTP_FROM = "GKP Rangkasbitung <noreply@gkp.test>";

const akunActions = await import("@/app/jemaat/(portal)/akun/actions");
const { portalLogin } = await import("@/app/portal/masuk/actions");
const { mintaResetPassword } = await import("@/app/portal/lupa-password/actions");
const { LUPA_PASSWORD_TERKIRIM } = await import("@/app/portal/lupa-password/copy");
const { resetPassword } = await import("@/app/auth/reset-password/actions");
const { TAUTAN_TIDAK_BERLAKU } = await import("@/app/auth/reset-password/copy");
const callbackRoute = await import("@/app/auth/callback/route");
const eksporRoute = await import("@/app/api/admin/pemilihan/[id]/akun/ekspor/route");
const belumLoginRoute = await import("@/app/api/admin/pemilihan/[id]/akun/belum-login/route");
const resetRoute = await import("@/app/api/admin/users/[id]/reset-password/route");
const { getAuthenticatedUser } = await import("@/lib/auth/session");

const RUN = Date.now().toString(36);
const DOMAIN = "masuk.gkp.test";
const STARTED = new Date();
const svc = serviceClient();

const createdJemaat: string[] = [];
const createdUsers: string[] = [];
const createdPemilihan: string[] = [];
/** Every password and code used in this file: none may reach a log. */
const secrets: string[] = [];
const codes: string[] = [];
const consoleOutput: string[] = [];

let superadmin: Session;
let viewer: Session;

type Akun = { userId: string; username: string; password: string; jemaatId: string; nama: string };

function projectId(): string {
  const id = readFileSync("supabase/config.toml", "utf8").match(/^project_id\s*=\s*"([^"]+)"/m)?.[1];
  if (!id || !/^[a-z0-9-]+$/.test(id)) throw new Error("No project_id in supabase/config.toml");
  return id;
}

function localPsql(sql: string): string {
  return execSync(`docker exec -i supabase_db_${projectId()} psql -U postgres -v ON_ERROR_STOP=1 -qAt`, {
    input: sql,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function freshIp() {
  setRequestHeaders({ "x-forwarded-for": `198.18.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

async function redirectOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    const digest = (error as { digest?: string }).digest ?? "";
    const match = digest.match(/^NEXT_REDIRECT;[a-z]+;([^;]+);/);
    if (match) return match[1]!;
    throw error;
  }
  throw new Error("Expected a redirect");
}

/** A username account (like Pengguna's "Buat Akun Username"), already past its forced change. */
async function akunUsername(label: string): Promise<Akun> {
  const nama = `Uji ${label} Keamanan ${RUN}`;
  const { data: jemaat, error } = await svc.from("jemaat").insert({ nama }).select("id").single();
  if (error) throw error;
  createdJemaat.push(jemaat.id);
  const username = `uji.${label.toLowerCase()}${RUN}`;
  const password = `sandi-${label.toLowerCase()}-${RUN}`;
  secrets.push(password);
  const created = await svc.auth.admin.createUser({
    email: `${username}@${DOMAIN}`,
    password,
    email_confirm: true,
    app_metadata: {
      portal_username: username,
      portal_jemaat_id: jemaat.id,
      portal_password_berlaku_sampai: new Date(Date.now() + 86_400_000).toISOString(),
    },
  });
  if (created.error || !created.data.user) throw new Error(`createUser: ${created.error?.message}`);
  createdUsers.push(created.data.user.id);
  // Past the forced change, but with an expiry still set, to see it cleared.
  localPsql(`update public.profiles set wajib_ganti_password = false where id = '${created.data.user.id}';`);
  return { userId: created.data.user.id, username, password, jemaatId: jemaat.id, nama };
}

async function masukUsername(username: string, password: string): Promise<string | { error: string | null }> {
  freshIp();
  actAs(null);
  try {
    return await portalLogin({ error: null, cara: "username", username: "", email: "" }, form({ cara: "username", username, password }));
  } catch (error) {
    const match = ((error as { digest?: string }).digest ?? "").match(/^NEXT_REDIRECT;[a-z]+;([^;]+);/);
    if (match) return match[1]!;
    throw error;
  }
}

async function sesiUsername(akun: Akun, password = akun.password): Promise<Session> {
  const { email } = await profil(akun.userId);
  if (!email) throw new Error("profile without email");
  return signIn(email, password);
}

async function profil(userId: string) {
  const { data, error } = await svc
    .from("profiles")
    .select("email, wajib_ganti_password, password_sementara_berlaku_sampai")
    .eq("id", userId)
    .single();
  if (error) throw error;
  return data;
}

async function logCount(activity: string, userId: string): Promise<number> {
  const { data, error } = await svc.from("activity_logs").select("id").eq("activity", activity).eq("user_id", userId);
  if (error) throw error;
  return data.length;
}

function clearThrottle(bucket: string) {
  localPsql(`delete from private.auth_throttle_events where bucket = '${bucket}';`);
}

const KOSONG_EMAIL = { error: null, sukses: null, menungguKode: null };
const KOSONG_PW = { error: null, sukses: null };

/** The 6-digit code of the newest Email Pemulihan message to `to`. */
async function kodeDari(to: string): Promise<string> {
  const mail = await latestMail(to);
  expect(mail?.subject).toBe("Kode verifikasi email Portal Jemaat GKP Rangkasbitung");
  const kode = mail!.html.match(/>(\d{6})</)?.[1];
  if (!kode) throw new Error("No code in the mail");
  codes.push(kode);
  return kode;
}

async function kirimKode(akun: Akun, email: string, password = akun.password) {
  return akunActions.emailPemulihan(KOSONG_EMAIL, form({ intent: "kirim", email, current: password }));
}

async function verifikasi(state: { menungguKode: { email: string; kedaluwarsa: string } | null }, kode: string) {
  return akunActions.emailPemulihan(
    { ...KOSONG_EMAIL, menungguKode: state.menungguKode },
    form({ intent: "verifikasi", kode, email: state.menungguKode?.email ?? "", kedaluwarsa: state.menungguKode?.kedaluwarsa ?? "" }),
  );
}

function salahKode(kode: string): string {
  return String((Number(kode) + 1) % 1_000_000).padStart(6, "0");
}

beforeAll(async () => {
  for (const method of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      consoleOutput.push(args.map((arg) => (arg instanceof Error ? `${arg.name}: ${arg.message}` : String(arg))).join(" "));
    });
  }
  superadmin = await signIn("superadmin@gkp.test");
  const viewerEmail = `ka-viewer-${RUN}@test.local`;
  createdUsers.push(await createTestUser(viewerEmail, "password123", ["viewer"]));
  viewer = await signIn(viewerEmail, "password123");
  clearThrottle("email_verif_kirim");
  clearThrottle("lupa_password_id");
  clearThrottle("lupa_password_ip");
  clearThrottle("password_fail_akun");
});

afterAll(async () => {
  actAs(null);
  setRequestHeaders({});
  for (const id of createdUsers) await svc.auth.admin.deleteUser(id);
  for (const id of createdPemilihan) await svc.from("pemilihan").delete().eq("id", id);
  if (createdJemaat.length > 0) await svc.from("jemaat").delete().in("id", createdJemaat);
  vi.restoreAllMocks();
});

describe("Ganti Password (§17.5)", () => {
  it("a wrong current password is refused, then throttled after 5, even with the right one", async () => {
    const akun = await akunUsername("Lock");
    actAs(await sesiUsername(akun));
    const baru = { password: "kopi-tubruk-pagi-1", confirm: "kopi-tubruk-pagi-1" };
    for (let i = 0; i < 5; i += 1) {
      const started = Date.now();
      expect(await akunActions.gantiPasswordAkun(KOSONG_PW, form({ current: "bukan-ini", ...baru }))).toEqual({
        error: "Password saat ini salah.",
        sukses: null,
      });
      expect(Date.now() - started).toBeGreaterThanOrEqual(790);
    }
    const locked = await akunActions.gantiPasswordAkun(KOSONG_PW, form({ current: akun.password, ...baru }));
    expect(locked.error).toMatch(/^Terlalu banyak percobaan password yang salah\. Coba lagi dalam 1[45] menit\.$/);
    // Unchanged: the old password still signs in.
    expect(await masukUsername(akun.username, akun.password)).toBe("/jemaat");
  });

  it("refuses a new password that breaks the rules, before checking the current one", async () => {
    const akun = await akunUsername("Aturan");
    actAs(await sesiUsername(akun));
    const coba = (password: string, confirm = password, current = akun.password) =>
      akunActions.gantiPasswordAkun(KOSONG_PW, form({ current, password, confirm }));
    expect((await coba("pendek")).error).toBe("Password minimal 8 karakter.");
    expect((await coba(akun.username)).error).toBe("Password tidak boleh sama dengan username.");
    expect((await coba("Password123")).error).toMatch(/terlalu umum/);
    expect((await coba("kopi-tubruk-pagi-1", "kopi-tubruk-pagi-2")).error).toBe("Konfirmasi password tidak sama.");
    expect((await coba(akun.password)).error).toBe("Password baru harus berbeda dari password saat ini.");
    expect((await coba("kopi-tubruk-pagi-1", "kopi-tubruk-pagi-1", "")).error).toBe("Masukkan password saat ini.");
  });

  it("the right current password: changed, other sessions signed out, flags cleared, logged", async () => {
    const akun = await akunUsername("Ganti");
    expect((await profil(akun.userId)).password_sementara_berlaku_sampai).not.toBeNull();
    const ini = await sesiUsername(akun);
    const lain = await sesiUsername(akun);
    expect((await lain.supabase.auth.getUser()).data.user?.id).toBe(akun.userId);

    actAs(ini);
    const baru = `kopi-tubruk-${RUN}`;
    secrets.push(baru);
    const result = await akunActions.gantiPasswordAkun(KOSONG_PW, form({ current: akun.password, password: baru, confirm: baru }));
    expect(result).toEqual({ error: null, sukses: "Password berhasil diganti. Perangkat lain sudah dikeluarkan." });

    // This device stays signed in; the other one is out (its session is gone, its refresh token too).
    expect((await getAuthenticatedUser())?.id).toBe(akun.userId);
    expect((await lain.supabase.auth.getUser()).error).not.toBeNull();
    const refreshed = await lain.supabase.auth.refreshSession();
    expect(refreshed.error).not.toBeNull();

    expect(await profil(akun.userId)).toMatchObject({ wajib_ganti_password: false, password_sementara_berlaku_sampai: null });
    expect(await logCount("Mengganti password", akun.userId)).toBe(1);
    expect(await masukUsername(akun.username, akun.password)).toEqual(expect.objectContaining({ error: "Username atau password salah." }));
    expect(await masukUsername(akun.username, baru)).toBe("/jemaat");
  });
});

describe("Email Pemulihan (§17.5)", () => {
  let akun: Akun;
  let lain: Akun;
  const email = `pemulihan-${RUN}@contoh.test`;

  beforeAll(async () => {
    akun = await akunUsername("Email");
    lain = await akunUsername("Lain");
  });

  it("refuses without the right current password, and never with the internal domain", async () => {
    actAs(await sesiUsername(akun));
    expect((await kirimKode(akun, email, "bukan-ini")).error).toBe("Password saat ini salah.");
    expect((await kirimKode(akun, `siapa@${DOMAIN}`)).error).toBe("Pakai alamat email pribadi Anda.");
    expect((await kirimKode(akun, "bukan-email")).error).toBe("Format email tidak valid.");
    expect(await latestMail(email)).toBeNull();
  });

  it("sends a 6-digit code stored only as a digest; 5 wrong codes need a new code", async () => {
    clearThrottle("email_verif_kirim");
    clearThrottle("password_fail_akun");
    actAs(await sesiUsername(akun));
    const sent = await kirimKode(akun, email.toUpperCase());
    expect(sent.error).toBeNull();
    expect(sent.menungguKode?.email).toBe(email);
    const kode = await kodeDari(email);
    expect(kode).toMatch(/^\d{6}$/);

    const row = localPsql(`select row_to_json(e)::text from public.email_verifikasi e where user_id = '${akun.userId}';`);
    expect(row).toContain(email);
    expect(row).not.toContain(`"${kode}"`);
    expect(row).toMatch(/"kode_hash":"[0-9a-f]{64}"/);
    expect(row).not.toMatch(new RegExp(`(?<![0-9a-f])${kode}(?![0-9a-f])`));

    // Resending at once is limited.
    expect((await kirimKode(akun, email)).error).toBe("Kode baru bisa dikirim lagi dalam 1 menit.");

    for (let i = 1; i <= 4; i += 1) {
      expect((await verifikasi(sent, salahKode(kode))).error).toBe(`Kode salah. Sisa ${5 - i} percobaan.`);
    }
    const habis = await verifikasi(sent, salahKode(kode));
    expect(habis).toEqual({ ...KOSONG_EMAIL, error: "Kode salah 5 kali. Minta kode baru." });
    expect((await verifikasi(sent, kode)).error).toBe("Kode salah 5 kali. Minta kode baru.");
    expect((await profil(akun.userId)).email).toBe(`${akun.username}@${DOMAIN}`);
  });

  it("an expired code is refused", async () => {
    clearThrottle("email_verif_kirim");
    actAs(await sesiUsername(akun));
    const sent = await kirimKode(akun, email);
    const kode = await kodeDari(email);
    localPsql(`update public.email_verifikasi set kedaluwarsa = now() - interval '1 second' where user_id = '${akun.userId}';`);
    expect(await verifikasi(sent, kode)).toEqual({ ...KOSONG_EMAIL, error: "Kode sudah kedaluwarsa. Minta kode baru." });
    expect((await profil(akun.userId)).email).toBe(`${akun.username}@${DOMAIN}`);
  });

  it("the right code sets the confirmed auth email; profiles.email follows; logged without the code", async () => {
    clearThrottle("email_verif_kirim");
    actAs(await sesiUsername(akun));
    const sent = await kirimKode(akun, email);
    const kode = await kodeDari(email);
    const done = await verifikasi(sent, kode);
    expect(done).toEqual({
      ...KOSONG_EMAIL,
      sukses: `Email pemulihan ${email} terpasang. Anda juga bisa masuk dengan email ini.`,
    });
    const user = (await svc.auth.admin.getUserById(akun.userId)).data.user!;
    expect(user.email).toBe(email);
    expect(user.email_confirmed_at).not.toBeNull();
    expect((await profil(akun.userId)).email).toBe(email);
    expect(localPsql(`select count(*) from public.email_verifikasi where user_id = '${akun.userId}';`).trim()).toBe("0");
    expect(await logCount(`Memasang email pemulihan "${email}"`, akun.userId)).toBe(1);
    expect(await logCount(`Mengirim kode verifikasi email pemulihan ke "${email}"`, akun.userId)).toBe(3);
  });

  it("username login still works, and the email login too; the internal address no longer does", async () => {
    expect(await masukUsername(akun.username, akun.password)).toBe("/jemaat");
    expect(await masukUsername(akun.username.toUpperCase(), akun.password)).toBe("/jemaat");
    freshIp();
    actAs(null);
    expect(
      await redirectOf(() =>
        portalLogin({ error: null, cara: "email", username: "", email: "" }, form({ cara: "email", email, password: akun.password })),
      ),
    ).toBe("/jemaat");
    freshIp();
    const internal = await portalLogin(
      { error: null, cara: "email", username: "", email: "" },
      form({ cara: "email", email: `${akun.username}@${DOMAIN}`, password: akun.password }),
    );
    expect(internal.error).toBe("Email atau password salah.");
  });

  it("an address another account uses: a kind message after the code, nothing changed", async () => {
    clearThrottle("email_verif_kirim");
    actAs(await sesiUsername(lain));
    const sent = await kirimKode(lain, email);
    expect(sent.error).toBeNull();
    const kode = await kodeDari(email);
    expect(await verifikasi(sent, kode)).toEqual({ ...KOSONG_EMAIL, error: "Email sudah dipakai akun lain." });
    expect((await profil(lain.userId)).email).toBe(`${lain.username}@${DOMAIN}`);
    expect((await profil(akun.userId)).email).toBe(email);
  });

  it("removing it (current password) puts the internal address back; username login works", async () => {
    actAs(await sesiUsername(akun));
    expect((await akunActions.emailPemulihan(KOSONG_EMAIL, form({ intent: "hapus", current: "bukan-ini" }))).error).toBe(
      "Password saat ini salah.",
    );
    const removed = await akunActions.emailPemulihan(KOSONG_EMAIL, form({ intent: "hapus", current: akun.password }));
    expect(removed.sukses).toBe("Email pemulihan dihapus. Masuk dengan username seperti biasa.");
    expect((await profil(akun.userId)).email).toBe(`${akun.username}@${DOMAIN}`);
    expect(await logCount(`Menghapus email pemulihan "${email}"`, akun.userId)).toBe(1);
    expect(await masukUsername(akun.username, akun.password)).toBe("/jemaat");
  });

  it("a staff account that is also a jemaat can't change its email here", async () => {
    const staffEmail = `ka-staff-${RUN}@test.local`;
    const staffId = await createTestUser(staffEmail, "password123", ["viewer"]);
    createdUsers.push(staffId);
    const jemaat = await svc.from("jemaat").insert({ nama: `Uji Staff Jemaat ${RUN}` }).select("id").single();
    createdJemaat.push(jemaat.data!.id);
    await svc.from("profiles").update({ jemaat_id: jemaat.data!.id }).eq("id", staffId);
    actAs(await signIn(staffEmail, "password123"));
    expect((await akunActions.emailPemulihan(KOSONG_EMAIL, form({ intent: "kirim", email, current: "password123" }))).error).toMatch(
      /^Email akun pengurus diatur oleh super admin/,
    );
  });
});

describe("Lupa Password (§17.5)", () => {
  let tanpaEmail: Akun;
  let denganEmail: Akun;
  const email = `lupa-${RUN}@contoh.test`;

  beforeAll(async () => {
    tanpaEmail = await akunUsername("Tanpa");
    denganEmail = await akunUsername("Dengan");
    await svc.auth.admin.updateUserById(denganEmail.userId, { email, email_confirm: true });
    // A temporary password on, to see the link clear it.
    localPsql(
      `update public.profiles set wajib_ganti_password = true, password_sementara_berlaku_sampai = now() - interval '1 day' where id = '${denganEmail.userId}';`,
    );
    clearThrottle("lupa_password_id");
    clearThrottle("lupa_password_ip");
  });

  async function minta(identifier: string) {
    freshIp();
    actAs(null);
    const started = Date.now();
    const state = await mintaResetPassword({ error: null, terkirim: false }, form({ identifier }));
    return { state, ms: Date.now() - started };
  }

  it("answers identically for no email, an email, and an unknown username; only the one with an email gets mail", async () => {
    const answers = [
      await minta(tanpaEmail.username),
      await minta(denganEmail.username),
      await minta(`tidak.ada${RUN}`),
      await minta(`tidak-ada-${RUN}@contoh.test`),
    ];
    for (const { state, ms } of answers) {
      expect(state).toEqual({ error: null, terkirim: true });
      expect(ms).toBeGreaterThanOrEqual(1190);
      expect(ms).toBeLessThan(1700);
    }
    expect(LUPA_PASSWORD_TERKIRIM).toBe(
      "Jika akun Anda memiliki email pemulihan, tautan reset telah dikirim. Jika belum, hubungi panitia.",
    );
    await Promise.all(pendingAfter.splice(0));

    const mail = await latestMail(email);
    expect(mail?.subject).toBe("Atur ulang password Portal Jemaat GKP Rangkasbitung");
    expect(await latestMail(`${tanpaEmail.username}@${DOMAIN}`)).toBeNull();
    expect(await latestMail(`tidak-ada-${RUN}@contoh.test`)).toBeNull();
  });

  it("is limited per identifier", async () => {
    const again = await minta(tanpaEmail.username);
    expect(again.state.error).toBe("Terlalu banyak permintaan. Coba lagi dalam 1 menit.");
    await Promise.all(pendingAfter.splice(0));
  });

  it("the link lands on /auth/reset-password; the new password is set, flags cleared, other sessions out", async () => {
    const lama = await sesiUsername(denganEmail);
    const mail = await latestMail(email);
    const href = mail!.html.match(/href="([^"]+)"/)![1]!.replaceAll("&amp;", "&");
    expect(href).toMatch(
      /^http:\/\/127\.0\.0\.1:3000\/auth\/callback\?next=\/auth\/reset-password&portal=jemaat&token_hash=[^&]+&type=recovery$/,
    );

    actAs(null);
    const callback = await callbackRoute.GET(new NextRequest(href));
    expect(new URL(callback.headers.get("location")!).pathname).toBe("/auth/reset-password");
    expect((await getAuthenticatedUser())?.id).toBe(denganEmail.userId);

    expect((await resetPassword({ error: null }, form({ password: "12345678", confirm: "12345678" }))).error).toMatch(/terlalu umum/);
    const baru = `teh-manis-${RUN}`;
    secrets.push(baru);
    expect(await redirectOf(() => resetPassword({ error: null }, form({ password: baru, confirm: baru })))).toBe("/jemaat");
    expect(await profil(denganEmail.userId)).toMatchObject({ wajib_ganti_password: false, password_sementara_berlaku_sampai: null });
    expect(await logCount("Mengatur ulang password lewat email", denganEmail.userId)).toBe(1);
    expect((await lama.supabase.auth.refreshSession()).error).not.toBeNull();
    expect(await masukUsername(denganEmail.username, baru)).toBe("/jemaat");

    // The link works once.
    actAs(null);
    const reused = await callbackRoute.GET(new NextRequest(href));
    expect(new URL(reused.headers.get("location")!).pathname + new URL(reused.headers.get("location")!).search).toBe(
      "/portal/masuk?error=tautan",
    );
  });

  it("a normal password session can't use /auth/reset-password", async () => {
    actAs(await sesiUsername(tanpaEmail));
    expect(await resetPassword({ error: null }, form({ password: "teh-tawar-pagi", confirm: "teh-tawar-pagi" }))).toEqual({
      error: TAUTAN_TIDAK_BERLAKU,
    });
    expect(await masukUsername(tanpaEmail.username, tanpaEmail.password)).toBe("/jemaat");
  });
});

describe("Account export (§18.8)", () => {
  it("logs format and count only; no route returns a password again", async () => {
    const { data: pemilihan, error } = await svc.from("pemilihan").insert({ nama: `Pemilihan Ekspor Uji ${RUN}` }).select("id").single();
    if (error) throw error;
    createdPemilihan.push(pemilihan.id);

    actAs(viewer);
    expect((await call(eksporRoute.POST, { method: "POST", params: { id: pemilihan.id }, body: { format: "xlsx", jumlah: 3 } })).status).toBe(403);

    actAs(superadmin);
    expect(
      (await call(eksporRoute.POST, { method: "POST", params: { id: pemilihan.id }, body: { format: "xlsx", jumlah: 3, akun: [] } })).status,
    ).toBe(400);
    const ok = await call(eksporRoute.POST, { method: "POST", params: { id: pemilihan.id }, body: { format: "pdf", jumlah: 3 } });
    expect(ok).toEqual({ status: 200, body: { data: { dicatat: true } } });
    const superId = (await getAuthenticatedUser())!.id;
    expect(await logCount(`Mengekspor daftar akun pemilihan "Pemilihan Ekspor Uji ${RUN}" (3 akun, format PDF)`, superId)).toBe(1);

    // A reset hands out a password once; nothing afterwards returns it.
    const akun = await akunUsername("Ekspor");
    const reset = await call(resetRoute.POST, { method: "POST", params: { id: akun.userId } });
    const password = (reset.body.data as unknown as { password: string }).password;
    expect(password).toMatch(/^[a-z2-9]{12}$/);
    secrets.push(password);
    const later = [
      await call(belumLoginRoute.GET, { method: "GET", params: { id: pemilihan.id } }),
      await call(eksporRoute.POST, { method: "POST", params: { id: pemilihan.id }, body: { format: "xlsx", jumlah: 1 } }),
    ];
    for (const response of later) expect(JSON.stringify(response.body)).not.toContain(password);
    const dump = execSync(`docker exec supabase_db_${projectId()} pg_dump -U postgres --data-only postgres`, {
      encoding: "utf8",
      maxBuffer: 512 * 1024 * 1024,
    });
    expect(dump.length).toBeGreaterThan(10_000);
    expect(dump).not.toContain(password);
  });
});

describe("Logs", () => {
  it("no password or verification code in the activity log, the console, or the db/auth/rest logs", async () => {
    expect(secrets.length).toBeGreaterThanOrEqual(8);
    expect(codes.length).toBeGreaterThanOrEqual(4);
    const { data: logs, error } = await svc.from("activity_logs").select("activity, user_email").gte("created_at", STARTED.toISOString());
    if (error) throw error;
    const logText = JSON.stringify(logs);
    const consoleText = consoleOutput.join("\n");
    const since = Math.floor(STARTED.getTime() / 1000) - 5;
    const dockerLogs = ["db", "auth", "rest"]
      .map((service) =>
        execSync(`docker logs --since ${since} supabase_${service}_${projectId()} 2>&1`, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }),
      )
      .join("\n");
    for (const secret of secrets) {
      expect(logText).not.toContain(secret);
      expect(consoleText).not.toContain(secret);
      expect(dockerLogs).not.toContain(secret);
    }
    for (const kode of codes) {
      const standalone = new RegExp(`(?<![0-9])${kode}(?![0-9])`);
      expect(logText).not.toMatch(standalone);
      expect(consoleText).not.toMatch(standalone);
      expect(dockerLogs).not.toMatch(new RegExp(`(kode|code|token)[^\\n]{0,20}(?<![0-9])${kode}(?![0-9])`, "i"));
    }
  });
});
