import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { KirimSuaraResult } from "@/app/jemaat/(portal)/pemilihan/[id]/actions";
import type { Kandidat, Kontes } from "@/lib/pemilihan/types";

import { SuratSuaraPortal } from "./surat-suara-portal";

vi.mock("@/app/jemaat/(portal)/pemilihan/[id]/actions", () => ({ kirimSuaraAction: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const ID = "00000000-0000-4000-8000-000000000e01";
const KONTES: Kontes[] = [
  { kode: "penatua", nama: "Penatua (Majelis Jemaat)", minPilih: 1, maxPilih: 2 },
  { kode: "ppj", nama: "PPJ (Pengawas Perbendaharaan Jemaat)", minPilih: 1, maxPilih: 1 },
];
const KANDIDAT: Kandidat[] = [
  { jemaatId: "00000000-0000-4000-8000-0000000000a1", namaTampilan: "Bpk. Adi" },
  { jemaatId: "00000000-0000-4000-8000-0000000000a2", namaTampilan: "Ibu Budi" },
];
const TAUTAN = [{ href: "/jemaat", label: "Kembali ke Beranda" }];
const WAKTU = "2026-12-06T03:42:00Z"; // Minggu, 6 Desember 2026, 10.42 WIB

beforeEach(() => {
  toast.error.mockReset();
});
afterEach(() => vi.restoreAllMocks());

async function isiDanBukaKonfirmasi(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("checkbox", { name: "Bpk. Adi" }));
  await user.click(screen.getByRole("button", { name: "Lanjut" }));
  await user.click(screen.getByRole("checkbox", { name: "Ibu Budi" }));
  await user.click(screen.getByRole("button", { name: "Tinjau" }));
  await user.click(screen.getByRole("button", { name: "Kirim Suara" }));
  return screen.findByRole("alertdialog");
}

describe("SuratSuaraPortal", () => {
  it("sends once even when Kirim Suara is pressed twice quickly, then shows the receipt without the choices", async () => {
    let resolve!: (value: KirimSuaraResult) => void;
    const kirim = vi.fn(() => new Promise<KirimSuaraResult>((r) => (resolve = r)));
    const user = userEvent.setup();
    render(<SuratSuaraPortal pemilihanId={ID} kontes={KONTES} kandidat={KANDIDAT} tautanSelesai={TAUTAN} kirim={kirim} />);

    const dialog = await isiDanBukaKonfirmasi(user);
    expect(dialog).toHaveTextContent("Penatua: 1 orang, PPJ: 1 orang");
    const kirimButton = within(dialog).getByRole("button", { name: "Kirim Suara" });
    await user.click(kirimButton);
    await user.click(kirimButton);
    await user.dblClick(kirimButton);
    expect(kirim).toHaveBeenCalledTimes(1);
    expect(kirim).toHaveBeenCalledWith({ pemilihanId: ID, penatua: [KANDIDAT[0]!.jemaatId], ppj: [KANDIDAT[1]!.jemaatId] });

    resolve({ status: "tercatat", waktu: WAKTU, metode: "mandiri" });
    const heading = await screen.findByRole("heading", { name: /suara Anda sudah diterima/ });
    expect(screen.getByText("Suara Anda tercatat pada Minggu, 6 Desember 2026, 10.42 WIB.")).toBeInTheDocument();
    await waitFor(() => expect(heading).toHaveFocus());
    // No choice is shown anywhere on the receipt.
    expect(document.body).not.toHaveTextContent("Bpk. Adi");
    expect(document.body).not.toHaveTextContent("Ibu Budi");
    expect(screen.getByRole("link", { name: "Kembali ke Beranda" })).toHaveAttribute("href", "/jemaat");
  });

  it("answers 'already voted' with the receipt, worded for an assisted vote", async () => {
    const kirim = vi.fn().mockResolvedValue({ status: "tercatat", waktu: WAKTU, metode: "dibantu" } satisfies KirimSuaraResult);
    const user = userEvent.setup();
    render(<SuratSuaraPortal pemilihanId={ID} kontes={KONTES} kandidat={KANDIDAT} tautanSelesai={TAUTAN} kirim={kirim} />);
    await user.click(within(await isiDanBukaKonfirmasi(user)).getByRole("button", { name: "Kirim Suara" }));
    expect(await screen.findByText("Suara Anda dicatat oleh panitia pada Minggu, 6 Desember 2026, 10.42 WIB.")).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("keeps the confirmation and the choices after a recoverable error, and allows another try", async () => {
    const kirim = vi
      .fn()
      .mockResolvedValueOnce({ status: "gagal", reason: "gagal", message: "Suara Anda belum terkirim karena ada gangguan di server." })
      .mockResolvedValueOnce({ status: "tercatat", waktu: WAKTU, metode: "mandiri" });
    const user = userEvent.setup();
    render(<SuratSuaraPortal pemilihanId={ID} kontes={KONTES} kandidat={KANDIDAT} tautanSelesai={TAUTAN} kirim={kirim} />);
    const dialog = await isiDanBukaKonfirmasi(user);
    await user.click(within(dialog).getByRole("button", { name: "Kirim Suara" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Suara Anda belum terkirim karena ada gangguan di server."));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Kirim Suara" }));
    expect(await screen.findByText(/Suara Anda tercatat pada/)).toBeInTheDocument();
    expect(kirim).toHaveBeenCalledTimes(2);
  });

  it("explains a lost connection and keeps the ballot", async () => {
    const kirim = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    const user = userEvent.setup();
    render(<SuratSuaraPortal pemilihanId={ID} kontes={KONTES} kandidat={KANDIDAT} tautanSelesai={TAUTAN} kirim={kirim} />);
    await user.click(within(await isiDanBukaKonfirmasi(user)).getByRole("button", { name: "Kirim Suara" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("koneksi terputus")));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Periksa Lagi" }));
    expect(screen.getByRole("heading", { name: "Tinjau pilihan" })).toBeInTheDocument();
    expect(screen.getByText("Bpk. Adi")).toBeInTheDocument();
  });

  it("switches to an information view when voting is no longer possible", async () => {
    const kirim = vi.fn().mockResolvedValue({
      status: "gagal",
      reason: "di_luar_jadwal",
      message: "Pemungutan suara tidak sedang berlangsung, jadi suara Anda belum terkirim.",
    } satisfies KirimSuaraResult);
    const user = userEvent.setup();
    render(<SuratSuaraPortal pemilihanId={ID} kontes={KONTES} kandidat={KANDIDAT} tautanSelesai={TAUTAN} kirim={kirim} />);
    await user.click(within(await isiDanBukaKonfirmasi(user)).getByRole("button", { name: "Kirim Suara" }));
    expect(await screen.findByRole("heading", { name: "Suara belum terkirim" })).toBeInTheDocument();
    expect(screen.getByText(/tidak sedang berlangsung/)).toBeInTheDocument();
  });
});
