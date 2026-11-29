/**
 * Stage 14e (brief §18.8) against the local stack: the real routes, GoTrue,
 * and Postgres, as a signed-in panitia.
 *
 * - Preview → decide → commit: new jemaat records only for ticked rows,
 *   unticked rows neither created nor peserta, the log line.
 * - The account run: one run per election (lease), batches with passwords
 *   returned once, a failure doesn't stop the others, "Coba lagi" handles
 *   only the failed one, idempotent (no second account), a re-import keeps
 *   existing accounts as sudah_ada.
 * - Expired temporary password: login refused with §18.8's message, the
 *   forced change refused too; the bulk reset lists it and issues a new one.
 * - A peserta without dapat_memilih logs in and sees nothing about the
 *   election; the ballot action refuses them.
 * - Data Jemaat: the new records under "Perlu verifikasi", the badge, and
 *   "Tandai sudah diverifikasi".
 * - No temporary password in any table, the activity log, the console, or
 *   the db/auth/rest container logs.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { actAs, call, callForm, createTestUser, PASSWORD as SEED_PASSWORD, serviceClient, setRequestHeaders, signIn, type Session } from "./harness";

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => {} }),
}));

const routes = await import("@/lib/pemilihan-routes");
const akunRoutes = await import("@/lib/pemilihan-akun-routes");
const { tandaiTerverifikasi, loadJemaatOverview } = await import("@/lib/jemaat-routes");
const { keputusanAwal, jawabanDiperlukan } = await import("@/lib/pemilihan/impor");
const { buatXlsx, GABUNGAN_JUDUL, JUDUL_PANITIA } = await import("@/lib/pemilihan/xlsx-testing");
const { portalLogin } = await import("@/app/portal/masuk/actions");
const { gantiPasswordSementara } = await import("@/app/jemaat/ganti-password/actions");
const { kirimSuaraAction } = await import("@/app/jemaat/(portal)/pemilihan/[id]/actions");
const { getAuthenticatedUser } = await import("@/lib/auth/session");
const { createClient } = await import("@/lib/supabase/server");

type Pratinjau = Awaited<ReturnType<typeof import("@/lib/pemilihan/impor").susunPratinjau>>;
type HasilBatchAkun = import("@/lib/pemilihan/admin-types").HasilBatchAkun;
type HasilResetAkun = import("@/lib/pemilihan/admin-types").HasilResetAkun;
type AkunBelumLogin = import("@/lib/pemilihan/admin-types").AkunBelumLogin;

const RUN = Date.now().toString(36);
const PASSWORD = "rahasia-panitia-14e";
const DOMAIN = "masuk.gkp.test";
const STARTED = new Date();
const svc = serviceClient();
const created = { users: [] as string[], jemaat: [] as string[], pemilihan: [] as string[], wilayah: [] as string[] };
/** Every temporary password handed out in this file: none may be stored or logged anywhere. */
const issued: string[] = [];
const consoleOutput: string[] = [];

let panitia: Session;
let panitiaId: string;
let viewer: Session;
let admin: Session;
let pemilihanId: string;
let wilayahId: string;
const j: Record<string, string> = {};

function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined) throw new Error(result.error?.message ?? "no data");
  return result.data;
}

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

async function newJemaat(nama: string): Promise<string> {
  const { id } = must(await svc.from("jemaat").insert({ nama }).select("id").single());
  created.jemaat.push(id);
  return id;
}

async function logs(): Promise<string[]> {
  const { data } = await svc.from("activity_logs").select("activity").eq("user_id", panitiaId).order("created_at");
  return (data ?? []).map((row) => row.activity);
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

function renderText(element: React.ReactElement): string {
  return renderToStaticMarkup(element)
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;|&#x27;|&amp;/g, (e) => ({ "&quot;": '"', "&#x27;": "'", "&amp;": "&" })[e]!)
    .replace(/\s+/g, " ");
}

async function proses(body: Record<string, unknown> = {}) {
  actAs(panitia);
  const result = await call(akunRoutes.prosesAkunRoute, { method: "POST", body, params: { id: pemilihanId } });
  const data = result.body.data as HasilBatchAkun | undefined;
  for (const akun of data?.akun ?? []) issued.push(akun.password);
  return { ...result, data };
}

/** Runs the account run to its end, like the page does. */
async function prosesSampaiSelesai(mode: "menunggu" | "gagal" = "menunggu") {
  const akun: HasilBatchAkun["akun"] = [];
  const gagal: HasilBatchAkun["gagal"] = [];
  let token: string | undefined;
  for (let i = 0; i < 20; i += 1) {
    const result = await proses(token ? { token, mode } : { mode });
    expect(result.status, result.body.error).toBe(200);
    akun.push(...result.data!.akun);
    gagal.push(...result.data!.gagal);
    token = result.data!.token;
    if (result.data!.selesai) return { akun, gagal, ringkasan: result.data!.ringkasan };
  }
  throw new Error("the run didn't finish");
}

async function profileOfJemaat(jemaatId: string) {
  const rows = must(
    await svc.from("profiles").select("id, username, wajib_ganti_password, password_sementara_berlaku_sampai").eq("jemaat_id", jemaatId),
  );
  for (const row of rows) if (!created.users.includes(row.id)) created.users.push(row.id);
  return rows;
}

beforeAll(async () => {
  for (const method of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      consoleOutput.push(args.map((arg) => (arg instanceof Error ? `${arg.name}: ${arg.message}` : String(arg))).join(" "));
    });
  }
  setRequestHeaders({ "x-forwarded-for": `198.18.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });

  const email = `panitia14e-${RUN}@test.local`;
  panitiaId = await createTestUser(email, PASSWORD, ["panitia_pemilihan"]);
  created.users.push(panitiaId);
  panitia = await signIn(email, PASSWORD);
  viewer = await signIn("viewer@gkp.test", SEED_PASSWORD);
  admin = await signIn("admin@gkp.test", SEED_PASSWORD);

  wilayahId = must(await svc.from("wilayah").insert({ nama: `Wilayah Uji ${RUN}` }).select("id").single()).id;
  created.wilayah.push(wilayahId);

  j.ada = await newJemaat(`Uji Ada Satu ${RUN}`);
  j.bukan = await newJemaat(`Uji Bukan Pemilih ${RUN}`);
  j.al = await newJemaat("Bpk. Al");
  j.berakun = await newJemaat(`Uji Berakun ${RUN}`);
  const berakunId = await createTestUser(`berakun14e-${RUN}@test.local`, PASSWORD);
  created.users.push(berakunId);
  must(await svc.from("profiles").update({ jemaat_id: j.berakun }).eq("id", berakunId).select("id"));

  const now = Date.now();
  pemilihanId = must(
    await svc
      .from("pemilihan")
      .insert({
        nama: `Pemilihan Uji Akun ${RUN}`,
        dibuka_pada: new Date(now - 60_000).toISOString(),
        ditutup_pada: new Date(now + 3_600_000).toISOString(),
      })
      .select("id")
      .single(),
  ).id;
  created.pemilihan.push(pemilihanId);
});

afterAll(async () => {
  actAs(null);
  vi.restoreAllMocks();
  const ids = created.pemilihan.map((id) => `'${id}'`).join(", ");
  if (ids) {
    localPsql(`
      begin;
      alter table public.pemilihan_suara disable trigger pemilihan_final;
      alter table public.pemilihan_partisipasi disable trigger pemilihan_final;
      alter table public.pemilihan disable trigger pemilihan_guard;
      alter table public.pemilihan_peserta disable trigger pemilihan_peserta_guard;
      alter table public.pemilihan_impor_baris disable trigger pemilihan_impor_baris_guard;
      delete from public.pemilihan_suara where pemilihan_id in (${ids});
      delete from public.pemilihan_partisipasi where pemilihan_id in (${ids});
      delete from public.pemilihan where id in (${ids});
      alter table public.pemilihan_suara enable trigger pemilihan_final;
      alter table public.pemilihan_partisipasi enable trigger pemilihan_final;
      alter table public.pemilihan enable trigger pemilihan_guard;
      alter table public.pemilihan_peserta enable trigger pemilihan_peserta_guard;
      alter table public.pemilihan_impor_baris enable trigger pemilihan_impor_baris_guard;
      commit;
    `);
  }
  // Records the import made, and the accounts made for any of them.
  const baru = must(await svc.from("jemaat").select("id").eq("sumber", "impor_pemilihan").like("nama_impor", `%${RUN}%`));
  created.jemaat.push(...baru.map((row) => row.id));
  if (created.jemaat.length) {
    const { data } = await svc.from("profiles").select("id").in("jemaat_id", created.jemaat);
    for (const row of data ?? []) if (!created.users.includes(row.id)) created.users.push(row.id);
  }
  for (const id of created.users) await svc.auth.admin.deleteUser(id);
  if (created.jemaat.length) await svc.from("jemaat").delete().in("id", created.jemaat);
  if (created.wilayah.length) await svc.from("wilayah").delete().in("id", created.wilayah);
  if (panitiaId) await svc.from("activity_logs").delete().eq("user_id", panitiaId);
});

// ---------------------------------------------------------------------------

function fileRows() {
  return [
    ...JUDUL_PANITIA,
    [1, `Uji Ada Satu ${RUN}`, "√", "√", null, null, null, null, null],
    [2, `Bpk. Uji Baru Satu ${RUN}`, "√", "√", null, null, null, null, null],
    [3, `Ibu Uji Baru Dua ${RUN}`, "√", null, "√", null, ">65", null, null],
    [4, `Sdr. Uji Tidak Dicentang ${RUN}`, "√", "√", null, null, null, null, null],
    [5, `Uji Bukan Pemilih ${RUN}`, "Tidak", "√", null, null, null, null, null],
    [6, `Uji Berakun ${RUN}`, "√", "√", null, null, null, null, null],
    [7, "Bpk. Al", "√", "√", null, null, null, null, null],
  ];
}

async function pratinjau(): Promise<Pratinjau> {
  actAs(panitia);
  const data = new FormData();
  data.append("file", new File([buatXlsx([{ name: "Wil. Uji", rows: fileRows(), merges: GABUNGAN_JUDUL }]) as BlobPart], "peserta.xlsx"));
  const result = await callForm(routes.pratinjauImporRoute, { method: "POST", form: data, params: { id: pemilihanId } });
  expect(result.status, result.body.error).toBe(200);
  return result.body.data as unknown as Pratinjau;
}

function keputusan(p: Pratinjau, baru: (nama: string) => boolean) {
  return p.baris.map((row) => {
    const awal = keputusanAwal(row);
    const perlu = jawabanDiperlukan(row);
    return {
      ...row,
      pilihan: awal.pilihan?.jenis === "keluarkan" && baru(row.nama) ? { jenis: "baru" } : awal.pilihan,
      dapatMemilih: perlu.memilih ? false : null,
      dapatDipilih: perlu.dipilih ? false : null,
    };
  });
}

describe("import with new jemaat, then the account run", () => {
  let p: Pratinjau;
  const firstSlips: HasilBatchAkun["akun"] = [];

  it("previews: unmatched rows are Tidak ditemukan and start unticked", async () => {
    p = await pratinjau();
    const kategori = Object.fromEntries(p.baris.map((row) => [row.nama, row.kategori]));
    expect(kategori).toMatchObject({
      [`Uji Ada Satu ${RUN}`]: "cocok",
      [`Bpk. Uji Baru Satu ${RUN}`]: "tidak_ditemukan",
      [`Ibu Uji Baru Dua ${RUN}`]: "tidak_ditemukan",
      [`Sdr. Uji Tidak Dicentang ${RUN}`]: "tidak_ditemukan",
      [`Uji Bukan Pemilih ${RUN}`]: "cocok",
      [`Uji Berakun ${RUN}`]: "cocok",
      "Bpk. Al": "cocok",
    });
    for (const row of p.baris.filter((r) => r.kategori === "tidak_ditemukan")) expect(keputusanAwal(row).pilihan).toEqual({ jenis: "keluarkan" });
  });

  it("commits: only ticked rows become jemaat records; logged", async () => {
    actAs(panitia);
    const result = await call(routes.commitImpor, {
      method: "POST",
      body: {
        baris: keputusan(p, (nama) => nama.includes("Uji Baru")),
        wilayah: [{ kelompokWilayah: "Wil. Uji", wilayahId }],
        statusKeanggotaan: "sidi",
        masaBerlakuHari: 10,
      },
      params: { id: pemilihanId },
    });
    expect(result.status, result.body.error).toBe(200);
    expect(result.body.data).toEqual({ cocok: 4, baru: 2, dikeluarkan: 1, peserta: 6, akun: 5 });

    const baru = must(
      await svc.from("jemaat").select("id, nama, nama_impor, wilayah_id, status_keanggotaan, sumber, perlu_verifikasi").like("nama_impor", `%${RUN}%`).order("nama"),
    );
    expect(baru.map((row) => ({ ...row, id: undefined }))).toEqual([
      { id: undefined, nama: `Uji Baru Dua ${RUN}`, nama_impor: `Ibu Uji Baru Dua ${RUN}`, wilayah_id: wilayahId, status_keanggotaan: "sidi", sumber: "impor_pemilihan", perlu_verifikasi: true },
      { id: undefined, nama: `Uji Baru Satu ${RUN}`, nama_impor: `Bpk. Uji Baru Satu ${RUN}`, wilayah_id: wilayahId, status_keanggotaan: "sidi", sumber: "impor_pemilihan", perlu_verifikasi: true },
    ]);
    j.baru1 = baru[1]!.id;
    j.baru2 = baru[0]!.id;
    expect(must(await svc.from("jemaat").select("id").ilike("nama", `%Tidak Dicentang ${RUN}%`))).toEqual([]);
    const peserta = must(await svc.from("pemilihan_peserta").select("nama_tampilan").eq("pemilihan_id", pemilihanId));
    expect(peserta.map((row) => row.nama_tampilan)).not.toContain(`Sdr. Uji Tidak Dicentang ${RUN}`);
    expect((await logs()).at(-1)).toBe(`Mengimpor peserta pemilihan "Pemilihan Uji Akun ${RUN}": 4 cocok, 2 jemaat baru, 1 dikeluarkan`);
  });

  it("only one run per election at a time", async () => {
    // Another tab holds the lease: this one is refused.
    const lease = must(await panitia.supabase.rpc("pemilihan_akun_mulai", { p_pemilihan_id: pemilihanId }));
    const refused = await proses();
    expect(refused.status).toBe(409);
    expect(refused.body.error).toMatch(/sedang berjalan di tempat lain/);
    expect((await panitia.supabase.rpc("pemilihan_akun_selesai", { p_pemilihan_id: pemilihanId, p_token: lease })).error).toBeNull();

    // Two starts at the same moment: never two runs making accounts.
    const [a, b] = await Promise.all([proses(), proses()]);
    const statuses = [a.status, b.status].sort();
    expect(statuses[0]).toBe(200);
    const made = [...(a.data?.akun ?? []), ...(b.data?.akun ?? [])];
    firstSlips.push(...made);
    if (statuses[1] === 200) {
      // The second started after the first had finished: it found nothing to do.
      expect(Math.min(a.data!.akun.length + a.data!.gagal.length, b.data!.akun.length + b.data!.gagal.length)).toBe(0);
    } else {
      expect(statuses[1]).toBe(409);
    }
    // Five to make (Ada, Bukan Pemilih, Al, two new records): four made, Al failed.
    expect(made.map((s) => s.nama).sort()).toEqual(
      [`Bpk. Uji Baru Satu ${RUN}`, `Ibu Uji Baru Dua ${RUN}`, `Uji Ada Satu ${RUN}`, `Uji Bukan Pemilih ${RUN}`].sort(),
    );
    for (const id of [j.ada!, j.bukan!, j.baru1!, j.baru2!]) expect(await profileOfJemaat(id)).toHaveLength(1);
  });

  it("one failure doesn't stop the others; slips carry the sheet, the username, and the expiry", async () => {
    const status = must(await panitia.supabase.rpc("pemilihan_akun_status", { p_pemilihan_id: pemilihanId }));
    const by = Object.fromEntries(status.map((row) => [row.nama_tampilan, row]));
    expect(by["Bpk. Al"]).toMatchObject({ status: "gagal" });
    expect(by["Bpk. Al"]!.error).toMatch(/Username tidak bisa dibuat otomatis/);
    expect(by[`Uji Berakun ${RUN}`]).toMatchObject({ status: "sudah_ada" });
    expect(status.filter((row) => row.status === "dibuat")).toHaveLength(4);

    for (const slip of firstSlips) {
      expect(slip.kelompok).toBe("Wil. Uji");
      expect(slip.username).toMatch(/^uji\.[a-z0-9]+$/);
      expect(slip.password).toMatch(/^[a-z2-9]{12}$/);
      const days = (new Date(slip.berlakuSampai).getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(9.9);
      expect(days).toBeLessThan(10.1);
    }
    // All four share "uji.<run>": the clashes were adjusted (2, 3, 4).
    expect(new Set(firstSlips.map((s) => s.username)).size).toBe(4);
    expect(firstSlips.filter((s) => s.disesuaikan)).toHaveLength(3);
    const profile = (await profileOfJemaat(j.ada!))[0]!;
    expect(profile.wajib_ganti_password).toBe(true);
    expect(Math.abs(new Date(profile.password_sementara_berlaku_sampai!).getTime() - new Date(firstSlips.find((s) => s.jemaatId === j.ada)!.berlakuSampai).getTime())).toBeLessThan(1000);

    expect((await logs()).filter((line) => line.startsWith("Membuat ") && line.includes("akun portal dari impor"))).toEqual([
      `Membuat 4 akun portal dari impor pemilihan "Pemilihan Uji Akun ${RUN}" (1 gagal)`,
    ]);
  });

  it("a slip's account signs in with its temporary password and is sent to change it", async () => {
    actAs(null);
    const slip = firstSlips.find((s) => s.jemaatId === j.ada)!;
    expect(
      await redirectOf(() => portalLogin({ error: null, cara: "username", username: "", email: "" }, form({ cara: "username", username: slip.username, password: slip.password }))),
    ).toBe("/jemaat/ganti-password");
  });

  it("idempotent: running again makes nothing", async () => {
    const again = await prosesSampaiSelesai();
    expect(again.akun).toEqual([]);
    expect(again.gagal).toEqual([]);
    for (const id of [j.ada!, j.bukan!, j.baru1!, j.baru2!, j.berakun!]) expect(await profileOfJemaat(id)).toHaveLength(1);
  });

  it("\"Coba lagi yang gagal\" processes only the failed row", async () => {
    // The cause is fixed (the secretariat completes the name).
    must(await svc.from("jemaat").update({ nama: `Bpk. Al Faruq ${RUN}` }).eq("id", j.al!).select("id"));
    const before = must(await svc.from("profiles").select("id").not("jemaat_id", "is", null)).length;
    const retry = await prosesSampaiSelesai("gagal");
    expect(retry.akun.map((s) => s.jemaatId)).toEqual([j.al]);
    expect(retry.gagal).toEqual([]);
    expect(must(await svc.from("profiles").select("id").not("jemaat_id", "is", null)).length).toBe(before + 1);
    expect(retry.ringkasan).toEqual({ menunggu: 0, dibuat: 5, sudah_ada: 1, gagal: 0 });
  });

  it("re-import while draft: no second account, existing ones are sudah_ada", async () => {
    const p2 = await pratinjau();
    expect(p2.baris.find((row) => row.nama === `Bpk. Uji Baru Satu ${RUN}`)!.kategori).toBe("cocok");
    actAs(panitia);
    const result = await call(routes.commitImpor, {
      method: "POST",
      body: { baris: keputusan(p2, () => false), wilayah: [], statusKeanggotaan: "sidi", masaBerlakuHari: 10 },
      params: { id: pemilihanId },
    });
    expect(result.status, result.body.error).toBe(200);
    expect(result.body.data).toMatchObject({ baru: 0, akun: 0 });
    const status = must(await panitia.supabase.rpc("pemilihan_akun_status", { p_pemilihan_id: pemilihanId }));
    expect(status.every((row) => row.status === "sudah_ada")).toBe(true);
    const run = await prosesSampaiSelesai();
    expect(run.akun).toEqual([]);
    for (const id of Object.values(j)) expect((await profileOfJemaat(id)).length).toBeLessThanOrEqual(1);
  });

  it("an expired temporary password is refused at login and can't be changed; the bulk reset issues a new one", async () => {
    const slip = firstSlips.find((s) => s.jemaatId === j.baru1)!;
    const userId = (await profileOfJemaat(j.baru1!))[0]!.id;
    // As postgres: profiles_username_check calls a private function that service_role can't reach.
    localPsql(`update public.profiles set password_sementara_berlaku_sampai = now() - interval '1 minute' where id = '${userId}';`);

    actAs(null);
    const refused = await portalLogin(
      { error: null, cara: "username", username: "", email: "" },
      form({ cara: "username", username: slip.username, password: slip.password }),
    );
    expect(refused.error).toBe("Password sementara sudah tidak berlaku. Hubungi panitia.");
    expect(await getAuthenticatedUser()).toBeNull();

    // Even with a session straight from GoTrue, the change is refused.
    const direct = await signIn(`${slip.username}@${DOMAIN}`, slip.password);
    actAs(direct);
    expect(await gantiPasswordSementara({ error: null }, form({ password: "sandi-baru-14e-1", confirm: "sandi-baru-14e-1" }))).toEqual({
      error: "Password sementara sudah tidak berlaku. Hubungi panitia.",
    });
    const blocked = await (await createClient()).rpc("selesai_ganti_password_sementara");
    expect(blocked.error?.code).toBe("PT410");
    expect((await profileOfJemaat(j.baru1!))[0]!.wajib_ganti_password).toBe(true);

    // The bulk reset lists the accounts still on their temporary password.
    actAs(panitia);
    const list = await call(akunRoutes.belumLoginRoute, { method: "GET", params: { id: pemilihanId } });
    expect(list.status).toBe(200);
    const daftar = list.body.data as unknown as AkunBelumLogin[];
    expect(daftar.map((a) => a.userId)).toContain(userId);
    const reset = await call(akunRoutes.resetAkunRoute, { method: "POST", body: { userIds: [userId] }, params: { id: pemilihanId } });
    expect(reset.status, reset.body.error).toBe(200);
    const akun = (reset.body.data as unknown as HasilResetAkun).akun[0]!;
    issued.push(akun.password);
    expect(akun).toMatchObject({ username: slip.username, kelompok: "Wil. Uji" });
    expect(akun.password).not.toBe(slip.password);
    expect((await logs()).at(-1)).toBe(`Mereset password 1 akun yang belum pernah login pada pemilihan "Pemilihan Uji Akun ${RUN}"`);

    actAs(null);
    expect(
      await redirectOf(() => portalLogin({ error: null, cara: "username", username: "", email: "" }, form({ cara: "username", username: slip.username, password: akun.password }))),
    ).toBe("/jemaat/ganti-password");

    // An id that isn't on the list is refused.
    actAs(panitia);
    const other = await call(akunRoutes.resetAkunRoute, { method: "POST", body: { userIds: [panitiaId] }, params: { id: pemilihanId } });
    expect(other.status).toBe(400);
    actAs(viewer);
    expect((await call(akunRoutes.belumLoginRoute, { method: "GET", params: { id: pemilihanId } })).status).toBe(403);
    expect((await call(akunRoutes.prosesAkunRoute, { method: "POST", body: {}, params: { id: pemilihanId } })).status).toBe(403);
  });
});

describe("a peserta without dapat_memilih in the portal", () => {
  let openId: string;
  let bukan: Session;

  beforeAll(async () => {
    const calon: string[] = [];
    for (let i = 1; i <= 10; i++) calon.push(await newJemaat(`Uji Calon Akun ${i} ${RUN}`));
    const now = Date.now();
    openId = must(
      await svc
        .from("pemilihan")
        .insert({ nama: `Pemilihan Terbuka Uji ${RUN}`, dibuka_pada: new Date(now - 60_000).toISOString(), ditutup_pada: new Date(now + 3_600_000).toISOString() })
        .select("id")
        .single(),
    ).id;
    created.pemilihan.push(openId);
    localPsql(`
      insert into public.pemilihan_peserta (pemilihan_id, jemaat_id, nama_tampilan, dapat_memilih, dapat_dipilih)
      values ${[...calon.map((id, i) => `('${openId}', '${id}', 'Uji Calon Akun ${i + 1} ${RUN}', true, true)`), `('${openId}', '${j.bukan}', 'Uji Bukan Pemilih ${RUN}', false, true)`].join(", ")};
      update public.pemilihan set status = 'dibuka' where id = '${openId}';
    `);
    const email = `bukan14e-${RUN}@test.local`;
    const id = await createTestUser(email, PASSWORD);
    created.users.push(id);
    // Swap the username account made above for an email account we can sign into.
    for (const row of await profileOfJemaat(j.bukan!)) await svc.auth.admin.deleteUser(row.id);
    must(await svc.from("profiles").update({ jemaat_id: j.bukan }).eq("id", id).select("id"));
    bukan = await signIn(email, PASSWORD);
  });

  it("logs in and uses the portal, but sees nothing about the election", async () => {
    actAs(bukan);
    const beranda = renderText(await (await import("@/app/jemaat/(portal)/page")).default());
    expect(beranda).not.toContain("Pemilihan Majelis");
    expect(beranda).not.toContain(`Pemilihan Terbuka Uji ${RUN}`);

    const ballot = renderText(
      await (await import("@/app/jemaat/(portal)/pemilihan/[id]/page")).default({ params: Promise.resolve({ id: openId }) }),
    );
    expect(ballot).toContain("Anda tidak terdaftar sebagai pemilih pada pemilihan ini.");
    expect(ballot).not.toContain(`Pemilihan Terbuka Uji ${RUN}`);
    const hasil = renderText(
      await (await import("@/app/jemaat/(portal)/pemilihan/[id]/hasil/page")).default({ params: Promise.resolve({ id: openId }) }),
    );
    expect(hasil).toContain("Anda tidak terdaftar sebagai pemilih pada pemilihan ini.");
    expect(hasil).not.toContain(`Pemilihan Terbuka Uji ${RUN}`);
  });

  it("portal.berikan_suara refuses them", async () => {
    actAs(bukan);
    const calon = must(await svc.from("pemilihan_peserta").select("jemaat_id").eq("pemilihan_id", openId).eq("dapat_dipilih", true));
    const ids = calon.map((row) => row.jemaat_id).filter((id) => id !== j.bukan);
    const result = await kirimSuaraAction({ pemilihanId: openId, penatua: ids.slice(0, 10), ppj: ids.slice(0, 5) });
    expect(result).toMatchObject({ status: "gagal", reason: "bukan_pemilih", message: "Anda tidak terdaftar sebagai pemilih pada pemilihan ini." });
  });
});

describe("Data Jemaat", () => {
  it("lists the new records with the badge and under \"Perlu verifikasi\"; marking one verified is logged", async () => {
    actAs(admin);
    const { data } = await loadJemaatOverview(await createClient());
    const rows = data!.rows.filter((row) => row.id === j.baru1 || row.id === j.baru2);
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row).toMatchObject({ dariImpor: true, perluVerifikasi: true });
    expect(data!.rows.find((row) => row.id === j.ada)).toMatchObject({ dariImpor: false, perluVerifikasi: false });

    actAs(viewer);
    expect((await call(tandaiTerverifikasi, { method: "POST", params: { id: j.baru1! } })).status).toBe(403);
    actAs(panitia);
    expect((await call(tandaiTerverifikasi, { method: "POST", params: { id: j.baru1! } })).status).toBe(403);
    actAs(admin);
    const ok = await call(tandaiTerverifikasi, { method: "POST", params: { id: j.baru1! } });
    expect(ok.status).toBe(200);
    expect(must(await svc.from("jemaat").select("perlu_verifikasi, sumber").eq("id", j.baru1!).single())).toEqual({
      perlu_verifikasi: false,
      sumber: "impor_pemilihan",
    });
    const adminId = must(await svc.from("profiles").select("id").eq("email", "admin@gkp.test").single()).id;
    const last = must(await svc.from("activity_logs").select("activity, module").eq("user_id", adminId).order("created_at", { ascending: false }).limit(1));
    expect(last[0]).toEqual({ activity: `Menandai data jemaat "Uji Baru Satu ${RUN}" sudah diverifikasi`, module: "jemaat" });
    await svc.from("activity_logs").delete().eq("user_id", adminId).gte("created_at", STARTED.toISOString());
  });
});

describe("temporary passwords stay out of storage and logs", () => {
  it("no issued password is in any table, the activity log, the console, or the container logs", async () => {
    expect(issued.length).toBeGreaterThanOrEqual(6);
    const dump = execSync(`docker exec supabase_db_${projectId()} pg_dump -U postgres --data-only --no-owner postgres`, {
      encoding: "utf8",
      maxBuffer: 512 * 1024 * 1024,
    });
    expect(dump).toContain(`Uji Ada Satu ${RUN}`);
    const since = Math.floor(STARTED.getTime() / 1000) - 5;
    const dockerLogs = ["db", "auth", "rest"]
      .map((service) => execSync(`docker logs --since ${since} supabase_${service}_${projectId()} 2>&1`, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }))
      .join("\n");
    const { data: activity } = await svc.from("activity_logs").select("activity, user_email").gte("created_at", STARTED.toISOString());
    const logText = JSON.stringify(activity ?? []);
    const consoleText = consoleOutput.join("\n");
    for (const password of issued) {
      expect(dump).not.toContain(password);
      expect(logText).not.toContain(password);
      expect(consoleText).not.toContain(password);
      expect(dockerLogs).not.toContain(password);
    }
    expect(logText + consoleText + dockerLogs).not.toContain("sandi-baru-14e-1");
  });
});
