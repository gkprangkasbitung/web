import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { JemaatPilihan, WilayahPilihan } from "@/lib/pemilihan/admin-types";
import type { BarisImpor, PratinjauImpor } from "@/lib/pemilihan/impor";

import { ImporPeserta } from "./impor-peserta";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const ID = "00000000-0000-4000-8000-000000000e01";
const J = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const JEMAAT: JemaatPilihan[] = [
  { id: J(1), nama: "Andi Wijaya", alamat: null, wilayah: null, punyaAkun: false },
  { id: J(2), nama: "Budi", alamat: "Jl. Mawar", wilayah: null, punyaAkun: true },
  { id: J(3), nama: "Budi", alamat: "Jl. Melati", wilayah: null, punyaAkun: false },
];
const WILAYAH: WilayahPilihan[] = [{ id: "00000000-0000-4000-8000-0000000000d1", nama: "Wilayah 1" }];

function baris(nama: string, over: Partial<BarisImpor>): BarisImpor {
  return {
    sumber: "uji.xlsx › Wil. 1",
    kelompokWilayah: "Wil. 1",
    baris: 8,
    nomor: null,
    nama,
    domisili: null,
    tandaMemilih: "ya",
    tandaDipilih: "ya",
    tandaTidakDipilih: "kosong",
    usia: null,
    keterangan: null,
    kategori: "cocok",
    calonJemaatIds: [],
    jemaatId: null,
    catatan: [],
    ...over,
  };
}

const PRATINJAU: PratinjauImpor = {
  lembar: [{ sumber: "uji.xlsx › Wil. 1", kelompokWilayah: "Wil. 1", jumlahBaris: 4, dilewati: null }],
  baris: [
    baris("Bpk. Andi Wijaya", { kategori: "cocok", calonJemaatIds: [J(1)], jemaatId: J(1), baris: 8 }),
    baris("Ibu Budi", { kategori: "ambigu", calonJemaatIds: [J(2), J(3)], baris: 9 }),
    baris("Sdr. Citra Baru", { kategori: "tidak_ditemukan", baris: 10 }),
    baris("Bpk. Dodi Baru", { kategori: "tidak_ditemukan", baris: 11 }),
  ],
};

const fetchMock = vi.fn();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(status < 400 ? { data } : { error: data }), { status });

beforeEach(() => {
  fetchMock.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

async function bacaPratinjau(user: ReturnType<typeof userEvent.setup>) {
  fetchMock.mockResolvedValueOnce(json(PRATINJAU));
  const file = new File(["x"], "uji.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  await user.upload(screen.getByLabelText("File peserta"), file);
  await user.click(screen.getByRole("button", { name: /Baca file/ }));
  await screen.findByText("Pratinjau (belum disimpan)");
}

describe("ImporPeserta (stage 14e)", () => {
  it("leaves unmatched rows unticked, refuses to commit while Ambigu is open, and sums the decisions", async () => {
    const user = userEvent.setup();
    const onCommitted = vi.fn();
    render(<ImporPeserta pemilihanId={ID} adaDaftar={false} jemaat={JEMAAT} wilayah={WILAYAH} onCommitted={onCommitted} />);
    await bacaPratinjau(user);

    const baru = screen.getAllByRole("checkbox", { name: /Buat data jemaat baru/ });
    expect(baru).toHaveLength(2);
    for (const box of baru) expect(box).not.toBeChecked();
    // The new record's name: the honorific dropped.
    expect(baru[0]!.closest("label")!.textContent).toBe("Buat data jemaat baru: Citra Baru");
    expect(screen.getByText("1 cocok, 0 jemaat baru, 2 dikeluarkan, 1 akun akan dibuat")).toBeInTheDocument();
    expect(screen.getByText("Masih ada 1 baris yang perlu diputuskan.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Simpan impor/ })).toHaveAttribute("aria-disabled", "true");

    // "Pilih semua" per sheet ticks both; the sheet's wilayah starts mapped by name.
    await user.click(screen.getByRole("checkbox", { name: "Pilih semua di sheet ini" }));
    for (const box of baru) expect(box).toBeChecked();
    expect(screen.getByText("1 cocok, 2 jemaat baru, 0 dikeluarkan, 3 akun akan dibuat")).toBeInTheDocument();
    expect(screen.getByText(/Wilayah untuk jemaat baru/)).toBeInTheDocument();

    // Ambigu: the candidate who already has an account adds no account.
    const ambigu = screen.getByText("Ibu Budi").closest("li")!;
    await user.click(within(ambigu).getAllByRole("radio")[0]!);
    expect(screen.getByText("2 cocok, 2 jemaat baru, 0 dikeluarkan, 3 akun akan dibuat")).toBeInTheDocument();
    expect(screen.queryByText(/perlu diputuskan/)).not.toBeInTheDocument();

    fetchMock.mockResolvedValueOnce(json({ cocok: 2, baru: 2, dikeluarkan: 0, peserta: 4, akun: 3 }));
    await user.click(screen.getByRole("button", { name: /Simpan impor/ }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/2 cocok, 2 jemaat baru, 0 dikeluarkan, 3 akun akan dibuat/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Simpan impor" }));

    await waitFor(() => expect(onCommitted).toHaveBeenCalledWith({ cocok: 2, baru: 2, dikeluarkan: 0, peserta: 4, akun: 3 }));
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe(`/api/admin/pemilihan/${ID}/impor`);
    const body = JSON.parse(init.body as string);
    expect(body.baris.map((b: { pilihan: unknown }) => b.pilihan)).toEqual([
      { jenis: "pakai", jemaatId: J(1) },
      { jenis: "pakai", jemaatId: J(2) },
      { jenis: "baru" },
      { jenis: "baru" },
    ]);
    expect(body.wilayah).toEqual([{ kelompokWilayah: "Wil. 1", wilayahId: WILAYAH[0]!.id }]);
    expect(body.statusKeanggotaan).toBe("sidi");
    expect(body.masaBerlakuHari).toBe(30);
  });

  it("an Ambigu row can be left out but never offers a new record", async () => {
    const user = userEvent.setup();
    render(<ImporPeserta pemilihanId={ID} adaDaftar jemaat={JEMAAT} wilayah={WILAYAH} onCommitted={vi.fn()} />);
    await bacaPratinjau(user);
    const ambigu = screen.getByText("Ibu Budi").closest("li")!;
    expect(within(ambigu).queryByRole("checkbox", { name: /Buat data jemaat baru/ })).not.toBeInTheDocument();
    await user.click(within(ambigu).getByRole("radio", { name: "Keluarkan dari daftar" }));
    expect(screen.getByText("1 cocok, 0 jemaat baru, 3 dikeluarkan, 1 akun akan dibuat")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Simpan impor/ })).not.toHaveAttribute("aria-disabled", "true");
  });
});
