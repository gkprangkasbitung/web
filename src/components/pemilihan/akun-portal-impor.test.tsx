import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AkunImporRow, HasilBatchAkun } from "@/lib/pemilihan/admin-types";

import { AkunPortalImpor } from "./akun-portal-impor";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

const ID = "00000000-0000-4000-8000-000000000f01";
const PASSWORD = "00123456";

const ROWS: AkunImporRow[] = [
  { jemaatId: "j1", namaTampilan: "Bpk. Yohanes", kelompokWilayah: "Wilayah 1", status: "menunggu", error: null, diprosesPada: null },
];

const BATCH: HasilBatchAkun = {
  token: "00000000-0000-4000-8000-0000000000aa",
  selesai: true,
  akun: [
    {
      jemaatId: "j1",
      nama: "Bpk. Yohanes",
      kelompok: "Wilayah 1",
      username: "yohanes",
      password: PASSWORD,
      berlakuSampai: "2026-12-29T03:04:00.000Z",
      disesuaikan: false,
    },
  ],
  gagal: [],
  ringkasan: { menunggu: 0, dibuat: 1, sudah_ada: 0, gagal: 0 },
  peringatan: null,
};

const fetchMock = vi.fn();
const createObjectURL = vi.fn((blob: Blob) => (void blob, "blob:ekspor"));

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify({ data }), { status, headers: { "Content-Type": "application/json" } });
}

function beforeUnloadPrevented(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => (String(url).endsWith("/akun/proses") ? json(BATCH) : json({ dicatat: true })));
  vi.stubGlobal("fetch", fetchMock);
  URL.createObjectURL = createObjectURL as unknown as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function buatAkun() {
  const user = userEvent.setup();
  render(
    <AkunPortalImpor
      pemilihanId={ID}
      pemilihanNama="Pemilihan Uji"
      rows={ROWS}
      proses={{ berjalan: false, berlakuSampai: null }}
      masaBerlakuHari={30}
      onBerubah={() => {}}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Buat 1 akun" }));
  await screen.findByText("Password sementara (1 akun)");
  return user;
}

describe("AkunPortalImpor export (brief §18.8, stage 14f)", () => {
  it("builds the Excel in the browser, logs only format and count, and lifts the leave warning", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const user = await buatAkun();
    expect(screen.getByText("1 akun belum diekspor.")).toBeInTheDocument();
    expect(beforeUnloadPrevented()).toBe(true);

    await user.click(screen.getByRole("button", { name: "Unduh Excel" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    const blob = createObjectURL.mock.calls[0]![0];
    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe(`/api/admin/pemilihan/${ID}/akun/ekspor`);
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ format: "xlsx", jumlah: 1 });
    // Neither the password nor the username nor the name leaves the browser with the log request.
    for (const [, request] of fetchMock.mock.calls.slice(1)) {
      const body = String((request as RequestInit).body ?? "");
      expect(body).not.toContain(PASSWORD);
      expect(body).not.toContain("yohanes");
      expect(body).not.toContain("Yohanes");
    }
    expect(await screen.findByText("Semua akun di daftar ini sudah diekspor.")).toBeInTheDocument();
    expect(beforeUnloadPrevented()).toBe(false);
    // Held in React state only.
    expect(setItem).not.toHaveBeenCalled();
  });

  it("the PDF is a PDF, made in the browser", async () => {
    const user = await buatAkun();
    await user.click(screen.getByRole("button", { name: "Unduh PDF" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const blob = createObjectURL.mock.calls.at(-1)![0];
    expect(blob.type).toBe("application/pdf");
    expect(JSON.parse(String((fetchMock.mock.calls[1]![1] as RequestInit).body))).toEqual({ format: "pdf", jumlah: 1 });
  });
});
