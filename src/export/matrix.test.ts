import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { parseXml, child, children } from "../lib/xml";
import { codeColor } from "../lib/coding";
import type { Code } from "../lib/types";
import { dotPng, matrixDocx, matrixMarkdown, matrixShare, matrixXlsx, shade, type MatrixTable } from "./matrix";

const codes: Code[] = [
  { id: "m", name: "Werkdruk & tijd", description: "", color: 2, memo: "" },
  { id: "s", name: "Overuren", description: "", color: 2, memo: "", parent: "m" },
  { id: "o", name: "Steun", description: "", color: 0, memo: "" },
];
const table: MatrixTable = {
  title: "Codematrix: Studie",
  codes,
  labels: ["P01", "P02 | nacht"],
  counts: [
    [4, 0],
    [1, 2],
    [0, 0],
  ],
  totals: [4, 3, 0],
  codeHead: "Code",
  totalHead: "Totaal",
};

describe("code matrix export", () => {
  it("mixes the code colour with white as on screen", () => {
    expect(shade("#000000", 0)).toBe("FFFFFF");
    expect(shade("#000000", 100)).toBe("000000");
    expect(shade("#FF0000", 50)).toBe("FF8080");
    expect(matrixShare(0, 4)).toBe(0);
    expect(matrixShare(4, 4)).toBe(34);
    expect(matrixShare(1, 4)).toBe(13);
  });

  it("writes an Excel workbook with numbers, shaded cells and a frozen header", async () => {
    const files = unzipSync(matrixXlsx(table));
    for (const part of ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/worksheets/sheet1.xml", "xl/styles.xml"]) {
      expect(files[part], part).toBeDefined();
      expect(() => parseXml(strFromU8(files[part]))).not.toThrow();
    }
    const sheet = parseXml(strFromU8(files["xl/worksheets/sheet1.xml"]));
    const rows = children(child(sheet, "sheetData"), "row");
    expect(rows).toHaveLength(4);
    const cells = (r: number) => children(rows[r], "c");
    expect(cells(0).map((c) => c.attrs.r)).toEqual(["A1", "B1", "C1", "D1"]);
    expect(child(child(cells(0)[2], "is"), "t")?.text).toBe("P02 | nacht");
    expect(child(child(cells(1)[0], "is"), "t")?.text).toBe("Werkdruk & tijd");
    expect(child(cells(1)[1], "v")?.text).toBe("4");
    expect(child(cells(3)[3], "v")?.text).toBe("0");
    const pane = child(child(child(sheet, "sheetViews"), "sheetView"), "pane");
    expect(pane?.attrs.state).toBe("frozen");

    // The cell with the most codings has the strongest shade of its code's colour, an empty one none.
    const styles = parseXml(strFromU8(files["xl/styles.xml"]));
    const xfs = children(child(styles, "cellXfs"), "xf");
    const fills = children(child(styles, "fills"), "fill");
    const fillOf = (c: ReturnType<typeof cells>[number]) => {
      const xf = xfs[Number(c.attrs.s ?? 0)];
      return child(child(fills[Number(xf.attrs.fillId)], "patternFill"), "fgColor")?.attrs.rgb;
    };
    expect(fillOf(cells(1)[1])).toBe(`FF${shade(codeColor(codes[0]), 34)}`);
    expect(fillOf(cells(1)[2])).toBeUndefined();
    expect(fills.length).toBe(Number(child(styles, "fills")?.attrs.count));
    expect(xfs.length).toBe(Number(child(styles, "cellXfs")?.attrs.count));

    // To open it in Excel or check it with another reader: MATRIX_SAMPLE=<path.xlsx> npx vitest run
    const sample = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.MATRIX_SAMPLE;
    if (sample) {
      const fs = await import("node:fs");
      fs.writeFileSync(sample, matrixXlsx(table));
    }
  });

  it("draws a colour dot as a valid PNG", () => {
    const png = dotPng("2171CC", 8);
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const view = new DataView(png.buffer, png.byteOffset);
    expect(view.getUint32(16)).toBe(8);
    expect(strFromU8(png.subarray(png.length - 8, png.length - 4))).toBe("IEND");
    // The CRC of IEND is fixed by the format.
    expect(view.getUint32(png.length - 4)).toBe(0xae426082);
  });

  it("writes a shaded Word table and a plain Markdown table", async () => {
    const xml = strFromU8(unzipSync(await matrixDocx(table))["word/document.xml"]);
    expect(xml).toContain("<w:tbl>");
    expect(xml).toContain(`w:fill="${shade(codeColor(codes[0]), 34)}"`);
    expect(xml).toContain("Werkdruk &amp; tijd");
    // The colour dot is a picture, not a character that depends on the reader's fonts.
    expect(xml).not.toContain("■");
    expect(xml).toContain("<w:drawing>");
    const md = matrixMarkdown(table);
    expect(md).toContain("| Code | P01 | P02 \\| nacht | Totaal |");
    expect(md).toContain("| --- | ---: | ---: | ---: |");
    expect(md).toContain("| **Werkdruk & tijd** | 4 |  | **4** |");
    expect(md).toContain("| &nbsp;&nbsp;Overuren | 1 | 2 | **3** |");
  });

  it("names the sheet as Excel allows: no apostrophe at the end, no half character", () => {
    const sheet = (title: string) => {
      const xml = strFromU8(unzipSync(matrixXlsx({ title, codes: [], labels: [], counts: [], totals: [], codeHead: "Code", totalHead: "Totaal" }))["xl/workbook.xml"]);
      return xml.match(/<sheet name="([^"]*)"/)![1];
    };
    expect(sheet("Codematrix: 'thuiszorg'")).toBe("Codematrix 'thuiszorg");
    expect(sheet("Codematrix: de zorg in foto's")).toBe("Codematrix de zorg in foto's");
    expect(sheet(`Codematrix: ${"a".repeat(19)}😀`)).toBe(`Codematrix ${"a".repeat(19)}`);
    expect(sheet("''")).toBe("Matrix");
  });
});
