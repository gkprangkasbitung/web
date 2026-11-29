import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Kandidat, Kontes } from "@/lib/pemilihan/types";

import { namaKontesSingkat, ringkasanPilihan, SuratSuara } from "./surat-suara";
import { PESAN_PERINGATAN_KELUAR } from "./use-peringatan-keluar";

// Limits come from the props (pemilihan_kontes), never from the component.
const KONTES: Kontes[] = [
  { kode: "penatua", nama: "Penatua (Majelis Jemaat)", minPilih: 2, maxPilih: 3 },
  { kode: "ppj", nama: "PPJ (Pengawas Perbendaharaan Jemaat)", minPilih: 1, maxPilih: 1 },
];
const KANDIDAT: Kandidat[] = [
  { jemaatId: "k1", namaTampilan: "Bpk. Adi" },
  { jemaatId: "k2", namaTampilan: "Ibu Budi" },
  { jemaatId: "k3", namaTampilan: "Sdr. Citra" },
  { jemaatId: "k4", namaTampilan: "Sdri. Dewi" },
];

afterEach(() => vi.restoreAllMocks());

describe("SuratSuara", () => {
  it("enforces each contest's limits from pemilihan_kontes, then reviews and confirms", async () => {
    const user = userEvent.setup();
    const onKirim = vi.fn().mockResolvedValue(undefined);
    render(<SuratSuara kontes={KONTES} kandidat={KANDIDAT} onKirim={onKirim} />);

    expect(screen.getByText("Langkah 1 dari 3")).toBeInTheDocument();
    expect(screen.getByText("Pilih minimal 2 dan maksimal 3 calon.")).toBeInTheDocument();
    const lanjut = screen.getByRole("button", { name: "Lanjut" });
    expect(lanjut).toBeDisabled();
    expect(screen.getByText("Pilih minimal 2 orang (kurang 2)")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Bpk. Adi" }));
    expect(screen.getByText("1 dari maks. 3 dipilih")).toBeInTheDocument();
    expect(screen.getByText("Pilih minimal 2 orang (kurang 1)")).toBeInTheDocument();
    expect(lanjut).toBeDisabled();

    await user.click(screen.getByRole("checkbox", { name: "Ibu Budi" }));
    expect(screen.queryByText(/Pilih minimal 2 orang/)).not.toBeInTheDocument();
    expect(lanjut).toBeEnabled();

    await user.click(screen.getByRole("checkbox", { name: "Sdr. Citra" }));
    expect(screen.getByText("3 dari maks. 3 dipilih")).toBeInTheDocument();
    expect(screen.getByText("Batas maksimal 3 tercapai")).toBeInTheDocument();
    expect(lanjut).toBeEnabled();
    // At the maximum the rest are disabled and a click changes nothing.
    const dewi = screen.getByRole("checkbox", { name: "Sdri. Dewi" });
    expect(dewi).toHaveAttribute("aria-disabled", "true");
    await user.click(dewi);
    expect(dewi).not.toBeChecked();
    expect(screen.getByText("3 dari maks. 3 dipilih")).toBeInTheDocument();
    // Unticking one enables the rest again.
    await user.click(screen.getByRole("checkbox", { name: "Sdr. Citra" }));
    expect(screen.getByRole("checkbox", { name: "Sdri. Dewi" })).not.toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByText(/Batas maksimal/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Sdr. Citra" }));

    // Search narrows the list.
    await user.type(screen.getByRole("searchbox", { name: /Cari calon Penatua/ }), "dew");
    expect(screen.queryByRole("checkbox", { name: "Bpk. Adi" })).not.toBeInTheDocument();
    await user.clear(screen.getByRole("searchbox", { name: /Cari calon Penatua/ }));

    await user.click(screen.getByRole("button", { name: "Lanjut" }));
    expect(screen.getByRole("heading", { name: /^PPJ/ })).toBeInTheDocument();
    expect(screen.getByText("Langkah 2 dari 3")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Bpk. Adi" }));
    await user.click(screen.getByRole("button", { name: "Tinjau" }));

    expect(screen.getByRole("heading", { name: "Tinjau pilihan" })).toBeInTheDocument();
    expect(screen.getByText("Langkah 3 dari 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Kirim Suara" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Penatua: 3 orang, PPJ: 1 orang");
    expect(dialog).toHaveTextContent("Suara tidak dapat diubah setelah dikirim.");
    // Focus starts on the safe choice.
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Periksa Lagi" })).toHaveFocus());
    await user.click(within(dialog).getByRole("button", { name: "Kirim Suara" }));
    await waitFor(() => expect(onKirim).toHaveBeenCalledWith({ penatua: ["k1", "k2", "k3"], ppj: ["k1"] }));
  });

  it("reads the counter and warnings out through one aria-live region", async () => {
    const user = userEvent.setup();
    render(<SuratSuara kontes={KONTES} kandidat={KANDIDAT} onKirim={vi.fn()} />);
    const live = screen.getByText("0 dari maks. 3 dipilih").closest("[aria-live]");
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(live).toHaveTextContent("Pilih minimal 2 orang (kurang 2)");
    for (const nama of ["Bpk. Adi", "Ibu Budi", "Sdr. Citra"]) await user.click(screen.getByRole("checkbox", { name: nama }));
    expect(live).toHaveTextContent("Batas maksimal 3 tercapai");
  });

  it("works with the keyboard alone: Space ticks, focus moves to each step's heading, Ubah returns", async () => {
    const user = userEvent.setup();
    render(<SuratSuara kontes={KONTES} kandidat={KANDIDAT} onKirim={vi.fn()} besar />);

    await user.tab(); // search
    expect(screen.getByRole("searchbox")).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Bpk. Adi" })).toHaveFocus();
    await user.keyboard(" ");
    await user.tab();
    await user.keyboard(" ");
    expect(screen.getByText("2 dari maks. 3 dipilih")).toBeInTheDocument();
    screen.getByRole("button", { name: "Lanjut" }).focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("heading", { name: /^PPJ/ })).toHaveFocus();

    await user.tab();
    await user.tab();
    await user.keyboard(" ");
    screen.getByRole("button", { name: "Tinjau" }).focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("heading", { name: "Tinjau pilihan" })).toHaveFocus();

    screen.getByRole("button", { name: /Ubah pilihan Penatua/ }).focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("heading", { name: /^Penatua/ })).toHaveFocus();
    // The choices are still there.
    expect(screen.getByRole("checkbox", { name: "Bpk. Adi" })).toBeChecked();
  });

  it("can't be sent while a reason blocks it", async () => {
    const user = userEvent.setup();
    render(<SuratSuara kontes={[KONTES[1]!]} kandidat={KANDIDAT} onKirim={vi.fn()} alasanTidakBisaKirim="Pilih pemilih dulu." />);
    await user.click(screen.getByRole("checkbox", { name: "Ibu Budi" }));
    await user.click(screen.getByRole("button", { name: "Tinjau" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Pilih pemilih dulu.");
    expect(screen.getByRole("button", { name: "Kirim Suara" })).toBeDisabled();
  });

  it("warns before leaving only while choices are unsent, and never touches storage", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    const { unmount } = render(
      <>
        <a href="/jemaat/profil">Profil</a>
        <SuratSuara kontes={KONTES} kandidat={KANDIDAT} onKirim={vi.fn()} peringatanKeluar />
      </>,
    );

    // Nothing chosen: no warning.
    const before = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(before);
    expect(before.defaultPrevented).toBe(false);

    await user.click(screen.getByRole("checkbox", { name: "Bpk. Adi" }));
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);

    const link = screen.getByRole("link", { name: "Profil" });
    const click = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(click);
    expect(confirm).toHaveBeenCalledWith(PESAN_PERINGATAN_KELUAR);
    expect(click.defaultPrevented).toBe(true);

    expect(setItem).not.toHaveBeenCalled();
    unmount();
    const after = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  it("summarises the choices per contest with the short contest name", () => {
    expect(namaKontesSingkat("Penatua (Majelis Jemaat)")).toBe("Penatua");
    expect(namaKontesSingkat("PPJ")).toBe("PPJ");
    expect(ringkasanPilihan(KONTES, { penatua: Array(14).fill("x"), ppj: Array(7).fill("y") })).toBe("Penatua: 14 orang, PPJ: 7 orang");
  });
});
