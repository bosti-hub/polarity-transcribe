import { describe, expect, it } from "vitest";
import { anonymizeText as a, anonymizeTranscript, findDetails, pseudonymSpans, wholeWord } from "@/lib/anonymize";
import { cleanTranscript } from "@/export/clean";
import { passageText } from "@/lib/coding";
import type { Item, Transcript } from "@/lib/types";

const R = (...r: [string, string][]) => r.map(([find, replace]) => ({ find, replace }));
const cases: [string, string, [string, string][], string][] = [
  ["possessive", "Jan's fiets en Jan’s auto", [["Jan", "[X]"]], "[X]'s fiets en [X]’s auto"],
  ["hyphenated", "Sanne-Marie en Marie", [["Sanne-Marie", "[X]"]], "[X] en Marie"],
  ["case", "JAN en jan", [["Jan", "[X]"]], "[X] en [X]"],
  ["overlap", "Jan Jansen en Jan", [["Jan", "[X]"], ["Jan Jansen", "[Y]"]], "[Y] en [X]"],
  ["regex characters", "C++ (Jan) a.b* aXb", [["C++", "[X]"], ["a.b*", "[Y]"], ["(Jan)", "[Z]"]], "[X] [Z] [Y] aXb"],
  ["pseudonym is a name with a rule", "Jan en Piet", [["Jan", "Piet"], ["Piet", "Klaas"]], "Piet en Klaas"],
  ["NFD in the text, NFC in the rule", "Dag José en Renée.".normalize("NFD"), [["José", "[X]"], ["Renée", "[Y]"]], "Dag [X] en [Y]."],
  ["NFC in the text, NFD in the rule", "Dag José", [["José".normalize("NFD"), "[X]"]], "Dag [X]"],
  ["NFD: a longer name is not cut", "Dag Rene\u0301", [["Rene", "[X]"]], "Dag Rene\u0301"],
  ["no-break space", "Jan\u00a0de\u202fVries", [["Jan de Vries", "[X]"]], "[X]"],
  ["line break", "Jan\nde Vries", [["Jan de Vries", "[X]"]], "[X]"],
  ["filler", "Jan [uhm] de Vries", [["Jan de Vries", "[X]"]], "[X] [uhm]"],
  ["filler with a comma", "Jan [uhm], de Vries zei", [["Jan de Vries", "[X]"]], "[X] [uhm], zei"],
  ["filler with dots", "Jan [uhm]... de Vries zei", [["Jan de Vries", "[X]"]], "[X] [uhm]... zei"],
  ["nested brackets", "Jan [[I]: hm-hm] de Vries", [["Jan de Vries", "[X]"]], "[X] [[I]: hm-hm]"],
  ["typographic apostrophe in the name", "Dag O’Brien", [["O'Brien", "[X]"]], "Dag [X]"],
  ["typographic hyphen in the name", "Dag Sanne‑Marie en Sanne–Marie", [["Sanne-Marie", "[X]"]], "Dag [X] en [X]"],
  ["empty replacement", "Dag Jan, hallo", [["Jan", ""]], "Dag , hallo"],
  ["dotted capital I", "Dag İpek", [["İpek", "[X]"]], "Dag [X]"],
  ["capital sharp s", "Dag GROß en Groß", [["Groß", "[X]"]], "Dag [X] en [X]"],
  ["underscore", "interview_Bakker_2.m4a", [["Bakker", "[X]"]], "interview_[X]_2.m4a"],
  ["$ in the pseudonym", "Dag Jan", [["Jan", "$& $1"]], "Dag $& $1"],
];
describe("matching in plain text", () => {
  for (const [name, text, rules, want] of cases) it(name, () => expect(a(text, R(...rules))).toBe(want));
});

const w = (t: string, s: number, f = false): Item => ({ k: "w", t, s, e: s + 0.4, c: 1, ...(f ? { f: true } : {}) });
const tr = (items: Item[]): Transcript => ({ version: 1, language: "nl", duration: 60, speakers: [{ id: "S1", name: "A" }], paragraphs: [{ id: "p", speaker: "S1", start: 0, end: 50, items }] });
describe("matching in the transcript", () => {
  const rules = R(["Jan de Vries", "[X]"]);
  const t = tr([w("Dag", 0), w("Jan", 1), w("[uhm],", 2, true), w("de", 3), w("Vries.", 4), w("ja", 5)]);
  it("the export replaces a name across a filler with a comma", () => expect(passageText(anonymizeTranscript(t, rules).transcript, 0, 50)).not.toContain("Vries"));
  it("so does a coded passage or quote", () => expect(a(passageText(t, 0, 50), rules)).not.toContain("Vries"));
  it("and the bleep", () => expect(pseudonymSpans(t, rules, 0, 50)).toEqual([[1, 4.4]]));
  it("NFD words", () => expect(passageText(anonymizeTranscript(tr([w("José".normalize("NFD"), 0), w("de", 1), w("Vries", 2)]), R(["José de Vries", "[X]"])).transcript, 0, 50)).toBe("[X]"));
  it("NFD: bleep", () => expect(pseudonymSpans(tr([w("José".normalize("NFD"), 1)]), R(["José", "[X]"]), 0, 50)).toEqual([[1, 1.4]]));
  it("NFD: the check", () => expect(findDetails(tr([w("Dag", 0), w("José".normalize("NFD"), 1)]), { glossary: ["José"], rules: [], keep: [] }).map((d) => d.term.normalize("NFC"))).toEqual(["José"]));
  it("a clean version", () => expect(passageText(anonymizeTranscript(cleanTranscript(t), rules).transcript, 0, 50)).not.toContain("Vries"));
  it("wholeWord on NFD", () => expect("Dag José".normalize("NFD").match(wholeWord("José")!)).toBeTruthy());
});
