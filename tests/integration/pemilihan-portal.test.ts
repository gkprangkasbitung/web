/**
 * Pemilihan in the Portal Jemaat (stage 14c; brief §18.3, §18.5–18.6): the
 * real pages and the Server Action against the local stack, with each
 * jemaat's own session.
 *
 * - Beranda's card: "Belum memilih" + Berikan Suara, then "Sudah memilih pada …".
 * - The ballot page reads its limits from pemilihan_kontes; information
 *   pages (not a voter, not a peserta, closed) instead of errors.
 * - Two sends at once from one voter: one vote, both answered with the receipt.
 * - The receipt (mandiri and dibantu) never shows a choice.
 * - /hasil: empty → "Hasil akan ditampilkan setelah diumumkan."; with the
 *   switch on the ranking; since stage 14e only for the election's voters
 *   (anyone else, and an unknown id, get "Anda tidak terdaftar sebagai
 *   pemilih").
 *
 * Votes are final, so afterAll cleans up through psql in the local container.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { actAs, createTestUser, PASSWORD, serviceClient, signIn, type Session } from "./harness";

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => {} }),
}));

const { kirimSuaraAction } = await import("@/app/jemaat/(portal)/pemilihan/[id]/actions");
const { berikanSuaraDibantu } = await import("@/lib/pemilihan/mutations");
const { getAuthenticatedUser } = await import("@/lib/auth/session");

const RUN = Date.now().toString(36);
const NAMA = `Pemilihan Portal Uji ${RUN}`;
const svc = serviceClient();
const created = { users: [] as string[], jemaat: [] as string[], pemilihan: [] as string[] };

type Account = { id: string; email: string; session: Session; jemaatId: string };

let pemilihanId: string;
const candidates: string[] = [];
let pemilih: Account;
let pemilih2: Account;
let dibantu: Account;
let calonSaja: Account;
let luar: Account;
let panitia: Session;

const beranda = async () => renderText(await (await import("@/app/jemaat/(portal)/page")).default());
const suratSuara = async (id: string) =>
  renderText(await (await import("@/app/jemaat/(portal)/pemilihan/[id]/page")).default({ params: Promise.resolve({ id }) }));
const hasil = async (id: string) =>
  renderText(await (await import("@/app/jemaat/(portal)/pemilihan/[id]/hasil/page")).default({ params: Promise.resolve({ id }) }));

/** The rendered page as plain text (tags removed, the few entities decoded). */
function renderText(element: React.ReactElement): string {
  return renderToStaticMarkup(element)
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;|&ldquo;|&rdquo;|&#x27;|&amp;/g, (e) => ({ "&quot;": '"', "&ldquo;": "“", "&rdquo;": "”", "&#x27;": "'", "&amp;": "&" })[e]!)
    .replace(/\s+/g, " ");
}

function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined) throw new Error(result.error?.message ?? "no data");
  return result.data;
}

async function newJemaat(nama: string): Promise<string> {
  const { id } = must(await svc.from("jemaat").insert({ nama }).select("id").single());
  created.jemaat.push(id);
  return id;
}

async function account(label: string, jemaatId: string): Promise<Account> {
  const email = `pemilihan-portal-${label}-${RUN}@test.local`;
  const id = await createTestUser(email, PASSWORD);
  created.users.push(id);
  const { error } = await svc.from("profiles").update({ jemaat_id: jemaatId }).eq("id", id);
  if (error) throw error;
  return { id, email, session: await signIn(email, PASSWORD), jemaatId };
}

function localPsql(sql: string) {
  const projectId = readFileSync("supabase/config.toml", "utf8").match(/^project_id\s*=\s*"([^"]+)"/m)?.[1];
  if (!projectId || !/^[a-z0-9-]+$/.test(projectId)) throw new Error("No project_id in supabase/config.toml");
  execSync(`docker exec -i supabase_db_${projectId} psql -U postgres -v ON_ERROR_STOP=1 -q`, {
    input: sql,
    stdio: ["pipe", "ignore", "pipe"],
  });
}

function ballot(penatua: number, ppj: number) {
  return { pemilihanId, penatua: candidates.slice(0, penatua), ppj: candidates.slice(0, ppj) };
}

beforeAll(async () => {
  for (let i = 1; i <= 12; i++) candidates.push(await newJemaat(`Uji Calon Portal ${i} ${RUN}`));
  const [j1, j2, j3, j4, j5] = [
    await newJemaat(`Uji Pemilih Portal Satu ${RUN}`),
    await newJemaat(`Uji Pemilih Portal Dua ${RUN}`),
    await newJemaat(`Uji Pemilih Portal Dibantu ${RUN}`),
    await newJemaat(`Uji Calon Saja ${RUN}`),
    await newJemaat(`Uji Bukan Peserta ${RUN}`),
  ];

  const now = Date.now();
  pemilihanId = must(
    await svc
      .from("pemilihan")
      .insert({ nama: NAMA, periode: "2027–2031", dibuka_pada: new Date(now - 60_000).toISOString(), ditutup_pada: new Date(now + 3_600_000).toISOString() })
      .select("id")
      .single(),
  ).id;
  created.pemilihan.push(pemilihanId);

  must(
    await svc
      .from("pemilihan_peserta")
      .insert([
        ...[j1, j2, j3].map((jemaatId, i) => ({
          pemilihan_id: pemilihanId,
          jemaat_id: jemaatId!,
          nama_tampilan: `Bpk. Pemilih Portal ${i + 1}`,
          dapat_memilih: true,
          dapat_dipilih: false,
        })),
        { pemilihan_id: pemilihanId, jemaat_id: j4!, nama_tampilan: "Ibu Calon Saja", dapat_memilih: false, dapat_dipilih: true },
        ...candidates.map((jemaatId, i) => ({
          pemilihan_id: pemilihanId,
          jemaat_id: jemaatId,
          nama_tampilan: `${i % 2 ? "Ibu" : "Bpk."} Calon Portal ${String(i + 1).padStart(2, "0")}`,
          dapat_memilih: false,
          dapat_dipilih: true,
        })),
      ])
      .select("jemaat_id"),
  );
  must(await svc.from("pemilihan").update({ status: "dibuka" }).eq("id", pemilihanId).select("id"));

  pemilih = await account("satu", j1!);
  pemilih2 = await account("dua", j2!);
  dibantu = await account("dibantu", j3!);
  calonSaja = await account("calon", j4!);
  luar = await account("luar", j5!);
  panitia = await signIn("superadmin@gkp.test");
});

afterAll(async () => {
  actAs(null);
  const ids = created.pemilihan.filter((id) => /^[0-9a-f-]{36}$/.test(id));
  if (ids.length) {
    const list = ids.map((id) => `'${id}'`).join(", ");
    localPsql(`
      begin;
      alter table public.pemilihan_suara disable trigger pemilihan_final;
      alter table public.pemilihan_partisipasi disable trigger pemilihan_final;
      alter table public.pemilihan disable trigger pemilihan_guard;
      delete from public.pemilihan_suara where pemilihan_id in (${list});
      delete from public.pemilihan_partisipasi where pemilihan_id in (${list});
      delete from public.pemilihan where id in (${list});
      alter table public.pemilihan_suara enable trigger pemilihan_final;
      alter table public.pemilihan_partisipasi enable trigger pemilihan_final;
      alter table public.pemilihan enable trigger pemilihan_guard;
      commit;
    `);
  }
  for (const id of created.users) await svc.auth.admin.deleteUser(id);
  if (created.jemaat.length) await svc.from("jemaat").delete().in("id", created.jemaat);
});

describe("before voting", () => {
  it("Beranda shows the card with 'Belum memilih' and the button", async () => {
    actAs(pemilih.session);
    const text = await beranda();
    expect(text).toContain("Pemilihan Majelis");
    expect(text).toContain(NAMA);
    expect(text).toContain("Belum memilih");
    expect(text).toContain("Berikan Suara");
    const html = renderToStaticMarkup(await (await import("@/app/jemaat/(portal)/page")).default());
    expect(html).toContain(`href="/jemaat/pemilihan/${pemilihanId}"`);
  });

  it("the ballot page reads the limits from pemilihan_kontes and lists the candidates by name", async () => {
    actAs(pemilih.session);
    const kontes = must(await svc.from("pemilihan_kontes").select("kode, min_pilih, max_pilih").eq("kode", "penatua").single());
    const text = await suratSuara(pemilihanId);
    expect(text).toContain("Langkah 1 dari 3");
    expect(text).toContain(`Pilih minimal ${kontes.min_pilih} dan maksimal ${kontes.max_pilih} calon.`);
    expect(text).toContain(`0 dari maks. ${kontes.max_pilih} dipilih`);
    expect(text).toContain(`Pilih minimal ${kontes.min_pilih} orang (kurang ${kontes.min_pilih})`);
    // Sorted ignoring the honorific: 01 (Bpk.) before 02 (Ibu).
    expect(text.indexOf("Bpk. Calon Portal 01")).toBeLessThan(text.indexOf("Ibu Calon Portal 02"));
    expect(text.indexOf("Ibu Calon Portal 02")).toBeLessThan(text.indexOf("Bpk. Calon Portal 03"));
  });

  it("a peserta who may not vote, a jemaat outside the list, and a bad id get information pages", async () => {
    actAs(calonSaja.session);
    expect(await suratSuara(pemilihanId)).toContain("Anda tidak terdaftar sebagai pemilih");
    expect(await beranda()).not.toContain("Pemilihan Majelis");

    // Stage 14e (§18.8): anyone who isn't a voter, and an unknown id, get the same page, without the election's name.
    actAs(luar.session);
    expect(await suratSuara(pemilihanId)).toContain("Anda tidak terdaftar sebagai pemilih pada pemilihan ini.");
    expect(await suratSuara(pemilihanId)).not.toContain(NAMA);
    expect(await suratSuara("bukan-uuid")).toContain("Anda tidak terdaftar sebagai pemilih pada pemilihan ini.");
    const refused = await kirimSuaraAction(ballot(10, 5));
    expect(refused).toMatchObject({ status: "gagal", reason: "bukan_pemilih", message: "Anda tidak terdaftar sebagai pemilih pada pemilihan ini." });
  });

  it("a ballot outside the limits is refused with a friendly message and nothing is recorded", async () => {
    actAs(pemilih2.session);
    const result = await kirimSuaraAction(ballot(9, 5));
    expect(result).toMatchObject({ status: "gagal", reason: "jumlah_pilihan" });
    expect(result.status === "gagal" && result.message).toMatch(/^Pilih minimal 10 calon Penatua .*Periksa lagi pilihan Anda\.$/);
    expect(await suratSuara(pemilihanId)).toContain("Langkah 1 dari 3");
  });
});

describe("voting", () => {
  it("two sends at once count once, and both answer with the receipt", async () => {
    actAs(pemilih.session);
    const [a, b] = await Promise.all([kirimSuaraAction(ballot(10, 5)), kirimSuaraAction(ballot(12, 6))]);
    expect(a.status).toBe("tercatat");
    expect(b.status).toBe("tercatat");
    if (a.status !== "tercatat" || b.status !== "tercatat") return;
    expect(new Date(a.waktu).getTime()).toBe(new Date(b.waktu).getTime());
    expect(a.metode).toBe("mandiri");

    // Exactly one partisipasi row and one ballot's worth of suara rows.
    actAs(panitia);
    const turnout = must(await panitia.supabase.rpc("hasil_partisipasi", { p_pemilihan_id: pemilihanId }))[0]!;
    expect(turnout.sudah_memilih).toBe(1);
    const tally = must(await panitia.supabase.rpc("hasil_suara", { p_pemilihan_id: pemilihanId }));
    const perKontes = (kode: string) => tally.filter((r) => r.kontes === kode).reduce((sum, r) => sum + r.jumlah_suara, 0);
    expect([perKontes("penatua"), perKontes("ppj")]).toSatisfy(
      ([penatua, ppj]: number[]) => (penatua === 10 && ppj === 5) || (penatua === 12 && ppj === 6),
    );

    // One log line, naming the election only.
    const logs = must(await svc.from("activity_logs").select("activity").eq("user_id", pemilih.id).eq("module", "pemilihan"));
    expect(logs.map((l) => l.activity)).toEqual([`Memberikan suara pada pemilihan "${NAMA}"`]);
  });

  it("the page and Beranda then show when, never what", async () => {
    actAs(pemilih.session);
    const page = await suratSuara(pemilihanId);
    expect(page).toMatch(/Suara Anda tercatat pada \S+, \d{1,2} \S+ \d{4}, \d{2}\.\d{2} WIB/);
    expect(page).not.toContain("Calon Portal");
    expect(page).not.toContain("Langkah 1");

    const home = await beranda();
    expect(home).toMatch(/Sudah memilih pada \S+, \d{1,2} \S+ \d{4}, \d{2}\.\d{2} WIB/);
    expect(home).not.toContain("Berikan Suara");

    // A third try (another tab) answers with the receipt too.
    const again = await kirimSuaraAction(ballot(10, 5));
    expect(again.status).toBe("tercatat");
  });

  it("an assisted vote's receipt says the panitia recorded it", async () => {
    actAs(panitia);
    const user = await getAuthenticatedUser();
    const assisted = await berikanSuaraDibantu(
      { supabase: panitia.supabase, user: user! },
      { ...ballot(10, 5), jemaatId: dibantu.jemaatId, nomorFormulir: `F-${RUN}` },
    );
    expect(assisted.ok).toBe(true);

    actAs(dibantu.session);
    expect(await suratSuara(pemilihanId)).toMatch(/Suara Anda dicatat oleh panitia pada \S+, \d{1,2} \S+ \d{4}, \d{2}\.\d{2} WIB/);
    expect(await beranda()).toContain("Suara Anda dicatat oleh panitia pada");
    const refused = await kirimSuaraAction(ballot(10, 5));
    expect(refused).toMatchObject({ status: "tercatat", metode: "dibantu" });
  });
});

describe("results", () => {
  it("are empty while the portal may not show them, ranked once the switch is on, and only for the election's voters", async () => {
    actAs(pemilih.session);
    const hidden = await hasil(pemilihanId);
    expect(hidden).toContain("Hasil akan ditampilkan setelah diumumkan.");
    expect(hidden).not.toContain("Calon Portal");

    must(await svc.from("pemilihan").update({ tampilkan_hasil_saat_berjalan: true }).eq("id", pemilihanId).select("id"));
    const shown = await hasil(pemilihanId);
    expect(shown).toContain("Penatua");
    expect(shown).toContain("Bpk. Calon Portal 01");
    expect(shown).toContain("Jumlah Suara");
    expect(shown).toContain("Hasil sementara");
    expect(await beranda()).toContain("Lihat hasil");

    // Stage 14e (§18.8): not a voter → nothing about the election, the switch notwithstanding; an unknown id the same.
    for (const session of [luar.session, calonSaja.session]) {
      actAs(session);
      const text = await hasil(pemilihanId);
      expect(text).toContain("Anda tidak terdaftar sebagai pemilih pada pemilihan ini.");
      expect(text).not.toContain("Calon Portal");
      expect(await beranda()).not.toContain("Lihat hasil");
    }
    expect(await hasil("00000000-0000-4000-8000-000000000000")).toContain("Anda tidak terdaftar sebagai pemilih pada pemilihan ini.");
    must(await svc.from("pemilihan").update({ tampilkan_hasil_saat_berjalan: false }).eq("id", pemilihanId).select("id"));
  });
});

describe("after closing", () => {
  it("a voter who didn't vote gets an information page, and a late send is refused kindly", async () => {
    must(await svc.from("pemilihan").update({ status: "ditutup" }).eq("id", pemilihanId).select("id"));
    actAs(pemilih2.session);
    const text = await suratSuara(pemilihanId);
    expect(text).toContain("Pemungutan suara sudah ditutup");
    expect(text).toContain("Hasil akan ditampilkan setelah diumumkan.");
    expect(await beranda()).not.toContain("Pemilihan Majelis");

    const late = await kirimSuaraAction(ballot(10, 5));
    expect(late).toMatchObject({ status: "gagal", reason: "di_luar_jadwal" });
  });
});
