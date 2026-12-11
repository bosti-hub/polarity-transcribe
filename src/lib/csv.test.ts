import { describe, expect, it } from "vitest";
import { csvCell, formatCsv } from "./csv";
import { codedRowsCsv } from "./coding";
import { csvClock } from "./transcript";
import { quotesCsv } from "../export/quotes";
import { toCsv } from "../export/text";
import type { Transcript } from "./types";

describe("csv", () => {
  it("quotes cells containing separators, quotes or line breaks", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a, b")).toBe('"a, b"');
    expect(csvCell("a; b")).toBe('"a; b"');
    expect(csvCell('zei "hoi"')).toBe('"zei ""hoi"""');
    expect(csvCell("regel 1\nregel 2")).toBe('"regel 1\nregel 2"');
  });

  it("neutralizes cells that start with spreadsheet formula characters", () => {
    expect(csvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(csvCell("+31 6 12345678")).toBe("'+31 6 12345678");
    expect(csvCell("- onderbreking")).toBe("'- onderbreking");
    expect(csvCell("@handle")).toBe("'@handle");
    expect(csvCell("=1+1;2")).toBe('"\'=1+1;2"');
    // Plain negative numbers stay numeric.
    expect(csvCell("-42")).toBe("-42");
    expect(csvCell("-3.5")).toBe("-3.5");
  });

  it("uses semicolons in Dutch and commas in English with a UTF-8 BOM", () => {
    expect(formatCsv([["Code", "Tekst"], ["C1", "=test"]], "nl")).toBe("\ufeffCode;Tekst\r\nC1;'=test\r\n");
    expect(formatCsv([["Code", "Text"], ["C1", "a, b"]], "en")).toBe('\ufeffCode,Text\r\nC1,"a, b"\r\n');
  });
});

describe("times in CSV files", () => {
  // Excel reads "25:10" as 25 hours and 10 minutes: a time in a CSV always has hours.
  it("are written as h:mm:ss", () => {
    expect(csvClock(1510)).toBe("0:25:10");
    expect(csvClock(3.9)).toBe("0:00:03");
    expect(csvClock(3723)).toBe("1:02:03");
    expect(csvClock("25:10")).toBe("0:25:10");
    expect(csvClock("1:02:03")).toBe("1:02:03");
    expect(csvClock("")).toBe("");
  });

  it("in the transcript, quotes and coded-passages CSVs", () => {
    const t: Transcript = {
      version: 1,
      language: "nl",
      duration: 2000,
      speakers: [{ id: "S1", name: "Anna" }],
      paragraphs: [{ id: "p", speaker: "S1", start: 1510, end: 1515.5, items: [{ k: "w", t: "Ja.", s: 1510, e: 1515.5, c: 1 }] }],
    };
    const transcript = toCsv(t, { projectName: "x", date: new Date(2026, 0, 1), timestamps: true, numbering: "none", uiLanguage: "nl" });
    expect(transcript).toContain("1;0:25:10;0:25:15;Anna;Ja.");
    expect(quotesCsv([{ text: "Ja.", participant: "R01", interview: "I", time: "25:10", note: "" }], "nl")).toContain("Ja.;R01;I;0:25:10;");
    const row = { projectId: "p", code: "c", participant: "R01", interview: "I", date: "2026-01-01", s: 1510, time: "25:10", speaker: "Anna", text: "Ja.", memo: "" };
    expect(codedRowsCsv([row], [{ id: "c", name: "Code", description: "", color: 0, memo: "" }], "nl")).toContain("Code;R01;I;2026-01-01;0:25:10;Anna;Ja.;");
  });
});
