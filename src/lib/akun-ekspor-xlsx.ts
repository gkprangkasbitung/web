import PizZip from "pizzip";

import { escapeFormula, kelompokkanAkun, PERINGATAN_EKSPOR, type AkunEkspor } from "@/lib/akun-ekspor";
import { formatTimestamp } from "@/lib/dates";

/**
 * "Unduh Excel" (brief §18.8, stage 14f): an .xlsx written in the browser,
 * one sheet per sheet/wilayah, with the columns No, Nama, Username, Password
 * Sementara, Berlaku Sampai under a warning line. Every cell is an inline
 * string with the Text number format ("@"), so Excel never turns a password
 * like "00123456" into the number 123456, and nothing is a formula. Names
 * get the formula escape on top (escapeFormula), in case the sheet is later
 * saved as CSV.
 *
 * Written by hand on PizZip (already a dependency) rather than a spreadsheet
 * library: the file is a handful of fixed XML parts.
 */

export const KOLOM = ["No", "Nama", "Username", "Password Sementara", "Berlaku Sampai"] as const;

const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// XML 1.0 allows tab, newline, carriage return, and U+0020 onwards (minus surrogates/U+FFFE/U+FFFF).
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

function xml(value: string): string {
  return value
    .replace(INVALID_XML, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function columnName(index: number): string {
  return String.fromCharCode(65 + index);
}

/** s="1" is the Text format; s="2" the bold header; s="3" the warning line. All of them are "@". */
function cell(ref: string, value: string, style: 1 | 2 | 3 = 1): string {
  return `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
}

/** Excel's sheet-name rules: 1–31 characters, none of []:*?/\, no apostrophe at either end, unique (case-insensitive). */
export function namaSheet(kelompok: string, taken: Set<string>): string {
  const base =
    kelompok
      .replace(/[[\]:*?/\\]/g, " ")
      .replace(INVALID_XML, "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^'+|'+$/g, "")
      .slice(0, 31)
      .trim() || "Sheet";
  let name = base;
  for (let n = 2; taken.has(name.toLowerCase()); n += 1) {
    const suffix = ` (${n})`;
    name = `${base.slice(0, 31 - suffix.length).trim()}${suffix}`;
  }
  taken.add(name.toLowerCase());
  return name;
}

function sheetXml(accounts: readonly AkunEkspor[]): string {
  const rows: string[] = [];
  rows.push(`<row r="1">${cell("A1", PERINGATAN_EKSPOR, 3)}</row>`);
  rows.push(`<row r="3">${KOLOM.map((label, i) => cell(`${columnName(i)}3`, label, 2)).join("")}</row>`);
  accounts.forEach((account, index) => {
    const r = index + 4;
    const values = [
      String(index + 1),
      escapeFormula(account.nama),
      account.username,
      account.password,
      account.berlakuSampai ? formatTimestamp(account.berlakuSampai) : "",
    ];
    rows.push(`<row r="${r}">${values.map((value, i) => cell(`${columnName(i)}${r}`, value)).join("")}</row>`);
  });
  const lastRow = Math.max(3, accounts.length + 3);
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<dimension ref="A1:E${lastRow}"/>` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols><col min="1" max="1" width="6" customWidth="1" style="1"/><col min="2" max="2" width="40" customWidth="1" style="1"/>` +
    `<col min="3" max="3" width="26" customWidth="1" style="1"/><col min="4" max="4" width="22" customWidth="1" style="1"/>` +
    `<col min="5" max="5" width="24" customWidth="1" style="1"/></cols>` +
    `<sheetData>${rows.join("")}</sheetData>` +
    `<mergeCells count="1"><mergeCell ref="A1:E1"/></mergeCells>` +
    `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>` +
    `</worksheet>`
  );
}

const STYLES =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
  `<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font>` +
  `<font><b/><sz val="11"/><color rgb="FFB42318"/><name val="Calibri"/></font></fonts>` +
  `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  `<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `<xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>` +
  `<xf numFmtId="49" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>` +
  `</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** The workbook's files, by path (exported for tests). */
export function xlsxParts(accounts: readonly AkunEkspor[]): Record<string, string> {
  const groups = kelompokkanAkun(accounts);
  const taken = new Set<string>();
  const sheets = (groups.length > 0 ? groups : [{ kelompok: "Akun", accounts: [] }]).map((group, index) => ({
    id: index + 1,
    name: namaSheet(group.kelompok, taken),
    xml: sheetXml(group.accounts),
  }));

  const parts: Record<string, string> = {
    "[Content_Types].xml":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      sheets
        .map(
          (sheet) =>
            `<Override PartName="/xl/worksheets/sheet${sheet.id}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join("") +
      `</Types>`,
    "_rels/.rels":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`,
    "xl/workbook.xml":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>${sheets.map((sheet) => `<sheet name="${xml(sheet.name)}" sheetId="${sheet.id}" r:id="rId${sheet.id}"/>`).join("")}</sheets>` +
      `</workbook>`,
    "xl/_rels/workbook.xml.rels":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      sheets
        .map(
          (sheet) =>
            `<Relationship Id="rId${sheet.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheet.id}.xml"/>`,
        )
        .join("") +
      `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `</Relationships>`,
    "xl/styles.xml": STYLES,
  };
  for (const sheet of sheets) parts[`xl/worksheets/sheet${sheet.id}.xml`] = sheet.xml;
  return parts;
}

/** The .xlsx as bytes (tests) … */
export function xlsxBytes(accounts: readonly AkunEkspor[]): Uint8Array {
  const zip = new PizZip();
  for (const [path, content] of Object.entries(xlsxParts(accounts))) zip.file(path, content);
  return zip.generate({ type: "uint8array", compression: "DEFLATE" });
}

/** … and as a Blob for the download. */
export function buatXlsx(accounts: readonly AkunEkspor[]): Blob {
  const bytes = xlsxBytes(accounts);
  return new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: MIME });
}
