import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";

import { kelompokkanAkun, PERINGATAN_EKSPOR, SERAHKAN, type AkunEkspor } from "@/lib/akun-ekspor";
import { formatTimestamp } from "@/lib/dates";

/**
 * "Unduh PDF" (brief §18.8, stage 14f), written in the browser with pdf-lib:
 * the account table per sheet/wilayah (each group on its own page, sorted
 * by name), then cut-out slips (six per A4 page, each group on its own
 * pages) with nama, username, password sementara, berlaku sampai, and
 * "Serahkan langsung kepada yang bersangkutan.". Every page carries the
 * notice to delete the file after the slips are handed out.
 *
 * The standard PDF fonts only cover WinAnsi (Latin-1 plus a few signs): a
 * character outside it is written without its accent, or as "?".
 */

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 40;
const CONTENT_W = A4[0] - 2 * MARGIN;
const HITAM = rgb(0, 0, 0);
const ABU = rgb(0.35, 0.35, 0.35);
const MERAH = rgb(0.71, 0.14, 0.09);

type Fonts = { regular: PDFFont; bold: PDFFont; mono: PDFFont; monoBold: PDFFont };

/** Text the font can encode: accents dropped where needed, anything else "?". */
export function teksAman(font: PDFFont, value: string): string {
  try {
    font.encodeText(value);
    return value;
  } catch {
    let out = "";
    for (const char of value) {
      const candidates = [char, char.normalize("NFKD").replace(/[̀-ͯ]/g, "")];
      const ok = candidates.find((candidate) => {
        if (!candidate) return false;
        try {
          font.encodeText(candidate);
          return true;
        } catch {
          return false;
        }
      });
      out += ok ?? "?";
    }
    return out;
  }
}

function potong(font: PDFFont, value: string, size: number, maxWidth: number): string {
  const text = teksAman(font, value);
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && font.widthOfTextAtSize(`${cut}…`, size) > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Word-wraps into at most `maxLines` lines; the last one is cut with "…" if needed. */
function bungkus(font: PDFFont, value: string, size: number, maxWidth: number, maxLines: number): string[] {
  const words = teksAman(font, value).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const [index, word] of words.entries()) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth || !line) {
      line = next;
      continue;
    }
    lines.push(line);
    line = word;
    if (lines.length === maxLines - 1) {
      line = words.slice(index).join(" ");
      break;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines).map((text, i, all) => (i === all.length - 1 ? potong(font, text, size, maxWidth) : text));
}

function tulis(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, color = HITAM) {
  page.drawText(text, { x, y, font, size, color });
}

// ---------------------------------------------------------------------------
// Table pages
// ---------------------------------------------------------------------------

const KOLOM: { label: string; width: number }[] = [
  { label: "No", width: 24 },
  { label: "Nama", width: 158 },
  { label: "Username", width: 108 },
  { label: "Password Sementara", width: 103 },
  { label: "Berlaku Sampai", width: 122 },
];
const ROW_H = 18;
const TABLE_SIZE = 9;

function kepalaTabel(page: PDFPage, y: number, fonts: Fonts): number {
  let x = MARGIN;
  for (const kolom of KOLOM) {
    tulis(page, kolom.label, x + 3, y - 12, fonts.bold, TABLE_SIZE);
    x += kolom.width;
  }
  page.drawLine({ start: { x: MARGIN, y: y - ROW_H }, end: { x: MARGIN + CONTENT_W, y: y - ROW_H }, thickness: 0.8, color: HITAM });
  return y - ROW_H;
}

function barisTabel(page: PDFPage, y: number, no: number, akun: AkunEkspor, fonts: Fonts): number {
  const values: [string, PDFFont][] = [
    [String(no), fonts.regular],
    [akun.nama, fonts.regular],
    [akun.username, fonts.mono],
    [akun.password, fonts.monoBold],
    [akun.berlakuSampai ? formatTimestamp(akun.berlakuSampai) : "-", fonts.regular],
  ];
  let x = MARGIN;
  values.forEach(([value, font], i) => {
    tulis(page, potong(font, value, TABLE_SIZE, KOLOM[i]!.width - 6), x + 3, y - 12, font, TABLE_SIZE);
    x += KOLOM[i]!.width;
  });
  page.drawLine({ start: { x: MARGIN, y: y - ROW_H }, end: { x: MARGIN + CONTENT_W, y: y - ROW_H }, thickness: 0.3, color: ABU });
  return y - ROW_H;
}

function peringatan(page: PDFPage, y: number, fonts: Fonts): number {
  const lines = bungkus(fonts.bold, PERINGATAN_EKSPOR, 9.5, CONTENT_W - 16, 3);
  const h = lines.length * 13 + 12;
  page.drawRectangle({ x: MARGIN, y: y - h, width: CONTENT_W, height: h, borderColor: MERAH, borderWidth: 1 });
  lines.forEach((line, i) => tulis(page, line, MARGIN + 8, y - 16 - i * 13, fonts.bold, 9.5, MERAH));
  return y - h - 14;
}

function halamanTabel(
  doc: PDFDocument,
  fonts: Fonts,
  judul: { pemilihan: string; dibuat: string },
  groups: ReturnType<typeof kelompokkanAkun<AkunEkspor>>,
) {
  const bottom = MARGIN + 30;
  for (const [groupIndex, group] of groups.entries()) {
    let page = doc.addPage(A4);
    let y = A4[1] - MARGIN;
    if (groupIndex === 0) {
      tulis(page, "Daftar Akun Portal Jemaat", MARGIN, y - 16, fonts.bold, 16);
      tulis(page, potong(fonts.regular, judul.pemilihan, 11, CONTENT_W), MARGIN, y - 34, fonts.regular, 11);
      tulis(page, `Dibuat ${judul.dibuat}`, MARGIN, y - 50, fonts.regular, 9, ABU);
      y = peringatan(page, y - 62, fonts);
    }
    tulis(page, potong(fonts.bold, `${group.kelompok} · ${group.accounts.length} akun`, 12, CONTENT_W), MARGIN, y - 14, fonts.bold, 12);
    y = kepalaTabel(page, y - 22, fonts);
    for (const [index, akun] of group.accounts.entries()) {
      if (y - ROW_H < bottom) {
        page = doc.addPage(A4);
        y = A4[1] - MARGIN;
        tulis(page, potong(fonts.bold, `${group.kelompok} (lanjutan)`, 12, CONTENT_W), MARGIN, y - 14, fonts.bold, 12);
        y = kepalaTabel(page, y - 22, fonts);
      }
      y = barisTabel(page, y, index + 1, akun, fonts);
    }
  }
}

// ---------------------------------------------------------------------------
// Slip pages
// ---------------------------------------------------------------------------

const SLIP_COLS = 2;
const SLIP_ROWS = 3;
const SLIP_GAP = 14;
const SLIP_TOP = A4[1] - MARGIN - 22;
const SLIP_W = (CONTENT_W - SLIP_GAP * (SLIP_COLS - 1)) / SLIP_COLS;
const SLIP_H = (SLIP_TOP - (MARGIN + 30) - SLIP_GAP * (SLIP_ROWS - 1)) / SLIP_ROWS;

function slip(page: PDFPage, x: number, top: number, akun: AkunEkspor, fonts: Fonts, origin: string) {
  page.drawRectangle({
    x,
    y: top - SLIP_H,
    width: SLIP_W,
    height: SLIP_H,
    borderColor: HITAM,
    borderWidth: 0.8,
    borderDashArray: [5, 3],
  });
  const left = x + 14;
  const width = SLIP_W - 28;
  let y = top - 22;
  tulis(page, "PORTAL JEMAAT", left, y, fonts.regular, 7.5, ABU);
  y -= 15;
  tulis(page, "GKP Rangkasbitung", left, y, fonts.bold, 12);
  y -= 22;

  const label = (text: string) => {
    tulis(page, text, left, y, fonts.regular, 7.5, ABU);
    y -= 13;
  };
  label("Nama");
  for (const line of bungkus(fonts.bold, akun.nama, 10.5, width, 2)) {
    tulis(page, line, left, y, fonts.bold, 10.5);
    y -= 13;
  }
  y -= 4;
  label("Username");
  tulis(page, potong(fonts.monoBold, akun.username, 12.5, width), left, y, fonts.monoBold, 12.5);
  y -= 19;
  label("Password sementara");
  tulis(page, potong(fonts.monoBold, akun.password, 12.5, width), left, y, fonts.monoBold, 12.5);
  y -= 19;
  if (akun.berlakuSampai) {
    label("Berlaku sampai");
    tulis(page, formatTimestamp(akun.berlakuSampai), left, y, fonts.regular, 10);
    y -= 18;
  }
  for (const line of bungkus(fonts.regular, `Masuk di ${origin}/portal/masuk. Saat pertama masuk, buat password baru.`, 7.5, width, 2)) {
    tulis(page, line, left, y, fonts.regular, 7.5);
    y -= 10;
  }
  tulis(page, SERAHKAN, left, Math.max(y - 4, top - SLIP_H + 10), fonts.bold, 8);
}

function halamanSlip(doc: PDFDocument, fonts: Fonts, groups: ReturnType<typeof kelompokkanAkun<AkunEkspor>>, origin: string) {
  const perPage = SLIP_COLS * SLIP_ROWS;
  for (const group of groups) {
    for (let start = 0; start < group.accounts.length; start += perPage) {
      const page = doc.addPage(A4);
      tulis(
        page,
        potong(fonts.bold, `Slip potong · ${group.kelompok}`, 10, CONTENT_W),
        MARGIN,
        A4[1] - MARGIN - 10,
        fonts.bold,
        10,
      );
      group.accounts.slice(start, start + perPage).forEach((akun, i) => {
        const col = i % SLIP_COLS;
        const row = Math.floor(i / SLIP_COLS);
        slip(page, MARGIN + col * (SLIP_W + SLIP_GAP), SLIP_TOP - row * (SLIP_H + SLIP_GAP), akun, fonts, origin);
      });
    }
  }
}

function kakiHalaman(doc: PDFDocument, fonts: Fonts) {
  const pages = doc.getPages();
  pages.forEach((page, index) => {
    const text = `Halaman ${index + 1} dari ${pages.length} · Rahasia: hapus file ini setelah slip diserahkan.`;
    tulis(page, text, MARGIN, MARGIN - 8, fonts.regular, 7.5, ABU);
  });
}

/** The PDF as bytes (tests) … */
export async function pdfBytes(
  accounts: readonly AkunEkspor[],
  { pemilihanNama, origin, now = new Date() }: { pemilihanNama: string; origin: string; now?: Date },
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Daftar Akun Portal Jemaat - ${pemilihanNama}`);
  doc.setCreator("GKP Rangkasbitung");
  doc.setProducer("GKP Rangkasbitung");
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.Courier),
    monoBold: await doc.embedFont(StandardFonts.CourierBold),
  };
  const groups = kelompokkanAkun(accounts);
  halamanTabel(doc, fonts, { pemilihan: pemilihanNama, dibuat: formatTimestamp(now) }, groups);
  halamanSlip(doc, fonts, groups, origin);
  kakiHalaman(doc, fonts);
  return doc.save();
}

/** … and as a Blob for the download. */
export async function buatPdf(
  accounts: readonly AkunEkspor[],
  options: { pemilihanNama: string; origin: string; now?: Date },
): Promise<Blob> {
  const bytes = await pdfBytes(accounts, options);
  return new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: "application/pdf",
  });
}
