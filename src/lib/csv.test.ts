import { describe, expect, it } from "vitest";
import { csvCell, formatCsv } from "./csv";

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
