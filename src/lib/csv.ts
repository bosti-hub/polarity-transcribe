// Shared CSV formatting for Excel and SPSS: semicolons in Dutch, commas in English, UTF-8 BOM,
// and leading-character protection so spreadsheet apps do not evaluate transcript text as formulas.

import type { Language } from "./types";

const FORMULA_START = /^[=+\-@\t\r]/;
const NEGATIVE_NUMBER = /^-\d+(?:[.,]\d+)?$/;

/** Format one CSV cell, neutralizing spreadsheet formula prefixes and quoting special characters. */
export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) && !NEGATIVE_NUMBER.test(value) ? `'${value}` : value;
  return /[",;\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Format rows as CSV with a UTF-8 BOM and CRLF endings (semicolons in Dutch, commas in English). */
export function formatCsv(rows: string[][], lang: Language): string {
  const sep = lang === "nl" ? ";" : ",";
  return "\ufeff" + rows.map((r) => r.map(csvCell).join(sep)).join("\r\n") + "\r\n";
}
