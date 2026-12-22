// The code matrix (codes × interviews or groups) as a file with its colours: Excel (.xlsx, written
// here as a small Office Open XML package, no library), Word (a shaded table) and Markdown (a plain
// table; Markdown has no colours). Each cell gets the shade it has on screen: the code's colour
// mixed with white, stronger the more often the code occurs there. In Word each code has a dot in
// its colour, as on screen: a small picture, because a character such as ■ or ● depends on the
// fonts of the computer that opens the file (elsewhere it showed as an "n").

import { strToU8, zipSync, zlibSync } from "fflate";
import { AlignmentType, Document, ImageRun, Packer, PageOrientation, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { codeColor } from "../lib/coding";
import type { Code } from "../lib/types";

export interface MatrixTable {
  title: string;
  /** In codebook order (main codes with their subcodes). */
  codes: Code[];
  /** Column headings: interviews or groups. */
  labels: string[];
  counts: number[][];
  totals: number[];
  /** The words "Code" and "Total" in the interface language. */
  codeHead: string;
  totalHead: string;
}

/** How much of the code's colour a cell gets, in percent (as on screen). */
export function matrixShare(n: number, max: number): number {
  return n > 0 ? Math.round((n / Math.max(1, max)) * 28) + 6 : 0;
}

/** The code's colour mixed with white, as "RRGGBB". */
export function shade(hex: string, percent: number): string {
  const h = hex.replace("#", "");
  const p = Math.max(0, Math.min(100, percent)) / 100;
  return [0, 2, 4]
    .map((i) => {
      const c = parseInt(h.slice(i, i + 2), 16);
      return Math.round(255 + (c - 255) * p)
        .toString(16)
        .padStart(2, "0");
    })
    .join("")
    .toUpperCase();
}

const maxOf = (m: MatrixTable) => Math.max(1, ...m.counts.flat());
const hexOf = (c: Code) => codeColor(c).replace("#", "").toUpperCase();

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
}

/** Column letters: 0 → A, 25 → Z, 26 → AA. */
function column(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** The matrix as an Excel workbook with one sheet: header row and code column frozen. */
export function matrixXlsx(m: MatrixTable): Uint8Array {
  // Styles: fonts, fills and the cell formats that combine them.
  const fonts = ['<font><sz val="11"/><name val="Calibri"/></font>', '<font><b/><sz val="11"/><name val="Calibri"/></font>'];
  const fontFor = new Map<string, number>();
  const font = (color: string, bold: boolean) => {
    const key = `${color}|${bold}`;
    let id = fontFor.get(key);
    if (id === undefined) {
      id = fonts.length;
      fonts.push(`<font>${bold ? "<b/>" : ""}<sz val="11"/><color rgb="FF${color}"/><name val="Calibri"/></font>`);
      fontFor.set(key, id);
    }
    return id;
  };
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const fillFor = new Map<string, number>();
  const fill = (rgb: string) => {
    let id = fillFor.get(rgb);
    if (id === undefined) {
      id = fills.length;
      fills.push(`<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/><bgColor indexed="64"/></patternFill></fill>`);
      fillFor.set(rgb, id);
    }
    return id;
  };
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const xfFor = new Map<string, number>();
  const style = (o: { font?: number; fill?: number; indent?: number; right?: boolean }) => {
    const key = JSON.stringify(o);
    let id = xfFor.get(key);
    if (id === undefined) {
      id = xfs.length;
      const align = o.indent || o.right ? `<alignment${o.right ? ' horizontal="right"' : ""}${o.indent ? ` indent="${o.indent}"` : ""}/>` : "";
      xfs.push(
        `<xf numFmtId="0" fontId="${o.font ?? 0}" fillId="${o.fill ?? 0}" borderId="0" xfId="0"${o.font ? ' applyFont="1"' : ""}${o.fill ? ' applyFill="1"' : ""}${align ? ' applyAlignment="1"' : ""}>${align}</xf>`,
      );
      xfFor.set(key, id);
    }
    return id;
  };

  const head = style({ font: 1, fill: fill("F3F4F6") });
  const headRight = style({ font: 1, fill: fill("F3F4F6"), right: true });
  const bold = style({ font: 1 });
  const text = (ref: string, s: string, st: number) => `<c r="${ref}" t="inlineStr" s="${st}"><is><t xml:space="preserve">${esc(s)}</t></is></c>`;
  const num = (ref: string, n: number, st: number) => `<c r="${ref}" s="${st}"><v>${n}</v></c>`;

  const max = maxOf(m);
  const last = m.labels.length + 1;
  const rows: string[] = [];
  rows.push(`<row r="1">${[text("A1", m.codeHead, head), ...m.labels.map((l, k) => text(`${column(k + 1)}1`, l, headRight)), text(`${column(last)}1`, m.totalHead, headRight)].join("")}</row>`);
  m.codes.forEach((code, i) => {
    const r = i + 2;
    const sub = !!code.parent && m.codes.some((c) => c.id === code.parent);
    const cells = [text(`A${r}`, code.name, style({ font: font(hexOf(code), !sub), indent: sub ? 2 : undefined }))];
    m.counts[i].forEach((n, k) => {
      const share = matrixShare(n, max);
      cells.push(num(`${column(k + 1)}${r}`, n, share ? style({ fill: fill(shade(codeColor(code), share)) }) : 0));
    });
    cells.push(num(`${column(last)}${r}`, m.totals[i], bold));
    rows.push(`<row r="${r}">${cells.join("")}</row>`);
  });

  const widest = Math.max(m.codeHead.length, ...m.codes.map((c) => c.name.length + (c.parent ? 4 : 0)));
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>
<cols><col min="1" max="1" width="${Math.min(60, Math.max(16, widest + 2))}" customWidth="1"/><col min="2" max="${last + 1}" width="${Math.min(30, Math.max(10, ...m.labels.map((l) => l.length + 2), m.totalHead.length + 2))}" customWidth="1"/></cols>
<sheetData>${rows.join("")}</sheetData>
</worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="${fonts.length}">${fonts.join("")}</fonts>
<fills count="${fills.length}">${fills.join("")}</fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  // A sheet name: at most 31 characters, none of []:*?/\ and no apostrophe at either end (Excel
  // calls the file damaged); not cut in the middle of a character.
  const sheetName =
    m.title
      .replace(/[[\]:*?/\\]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 31)
      .replace(/[\uD800-\uDBFF]$/, "")
      .replace(/^[' ]+|[' ]+$/g, "") || "Matrix";
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    "xl/worksheets/sheet1.xml": strToU8(sheet),
    "xl/styles.xml": strToU8(styles),
  };
  return zipSync(files);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A filled circle in a colour ("RRGGBB") as a PNG, with smooth edges on a transparent ground. */
export function dotPng(hex: string, size = 32): Uint8Array {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const row = 1 + size * 4;
  const raw = new Uint8Array(row * size);
  const mid = size / 2;
  for (let y = 0; y < size; y++) {
    raw[y * row] = 0; // no filter
    for (let x = 0; x < size; x++) {
      // Coverage of the pixel by the circle, from 4 × 4 samples.
      let inside = 0;
      for (let sy = 0; sy < 4; sy++)
        for (let sx = 0; sx < 4; sx++) {
          const dx = x + (sx + 0.5) / 4 - mid;
          const dy = y + (sy + 0.5) / 4 - mid;
          if (dx * dx + dy * dy <= (mid - 0.5) * (mid - 0.5)) inside++;
        }
      raw.set([r, g, b, Math.round((inside / 16) * 255)], y * row + 1 + x * 4);
    }
  }
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    out.set(strToU8(type), 4);
    out.set(data, 8);
    view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const head = new Uint8Array(13);
  const hv = new DataView(head.buffer);
  hv.setUint32(0, size);
  hv.setUint32(4, size);
  head.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA, deflate, adaptive filtering, no interlace
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlibSync(raw)), chunk("IEND", new Uint8Array(0))];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    png.set(p, at);
    at += p.length;
  }
  return png;
}

/** The matrix as a Word table, the cells shaded as on screen; landscape when it is wide. */
export async function matrixDocx(m: MatrixTable): Promise<Uint8Array> {
  const max = maxOf(m);
  const dots = new Map<string, Uint8Array>();
  const dot = (code: Code) => {
    const hex = hexOf(code);
    if (!dots.has(hex)) dots.set(hex, dotPng(hex));
    return new ImageRun({ type: "png", data: dots.get(hex)!, transformation: { width: 8, height: 8 }, altText: { name: code.name, description: code.name, title: code.name } });
  };
  const cell = (children: (TextRun | ImageRun)[], o: { fill?: string; right?: boolean; indent?: boolean } = {}) =>
    new TableCell({
      ...(o.fill ? { shading: { type: ShadingType.CLEAR, color: "auto", fill: o.fill } } : {}),
      margins: { top: 40, bottom: 40, left: 80, right: 80 },
      children: [new Paragraph({ alignment: o.right ? AlignmentType.RIGHT : AlignmentType.LEFT, indent: o.indent ? { left: 240 } : undefined, children })],
    });
  const header = new TableRow({
    tableHeader: true,
    children: [m.codeHead, ...m.labels, m.totalHead].map((h, k) => cell([new TextRun({ text: h, bold: true, size: 18 })], { fill: "F3F4F6", right: k > 0 })),
  });
  const body = m.codes.map((code, i) => {
    const sub = !!code.parent && m.codes.some((c) => c.id === code.parent);
    return new TableRow({
      children: [
        cell([dot(code), new TextRun({ text: ` ${code.name}`, bold: !sub, size: 18 })], { indent: sub }),
        ...m.counts[i].map((n) => {
          const share = matrixShare(n, max);
          return cell([new TextRun({ text: n > 0 ? String(n) : "", size: 18 })], { right: true, fill: share ? shade(codeColor(code), share) : undefined });
        }),
        cell([new TextRun({ text: String(m.totals[i]), bold: true, size: 18 })], { right: true }),
      ],
    });
  });
  const wide = m.labels.length > 6;
  const doc = new Document({
    title: m.title,
    creator: "Polarity Transcribe",
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [
      {
        properties: wide ? { page: { size: { orientation: PageOrientation.LANDSCAPE } } } : {},
        children: [
          new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: m.title, bold: true, size: 28 })] }),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [header, ...body] }),
        ],
      },
    ],
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}

/** The matrix as a Markdown table (no colours: Markdown has none). */
export function matrixMarkdown(m: MatrixTable): string {
  const cellText = (s: string) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
  const lines = [`# ${cellText(m.title)}`, "", `| ${[m.codeHead, ...m.labels, m.totalHead].map(cellText).join(" | ")} |`, `| --- |${" ---: |".repeat(m.labels.length + 1)}`];
  m.codes.forEach((code, i) => {
    const sub = !!code.parent && m.codes.some((c) => c.id === code.parent);
    const name = sub ? `&nbsp;&nbsp;${cellText(code.name)}` : `**${cellText(code.name)}**`;
    lines.push(`| ${[name, ...m.counts[i].map((n) => (n > 0 ? String(n) : "")), `**${m.totals[i]}**`].join(" | ")} |`);
  });
  return lines.join("\n") + "\n";
}
