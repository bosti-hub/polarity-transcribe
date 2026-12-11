import { describe, expect, it } from "vitest";
import { applyCodebookPlan, buildCodebookPackage, buildLimit, codebookNumbering, codeNumber, describedExisting, planCodebook, readCodebookAnswer } from "./codebookBuild";
import { codeLabel, codeTree } from "./coding";
import type { Code } from "./types";

const code = (id: string, name: string, parent?: string, extra: Partial<Code> = {}): Code => ({
  id,
  name,
  description: "",
  color: 0,
  memo: "",
  ...(parent ? { parent } : {}),
  ...extra,
});

// A codebook made by open coding of P01, with one code P02 added.
const codes: Code[] = [
  code("moraal", "Moraal"),
  code("afk", "Afkeuring partnergebruik", "moraal", { memo: "Uit P01." }),
  code("onr", "Onrealistisch beeld", "moraal"),
  code("gev", "Gevolgen"),
  code("vert", "Vertekend beeld van seks", "gev", { description: "Porno geeft een verkeerd beeld." }),
  code("pos", "Positieve effecten", "gev"),
  code("sociaal", "Sociaal"),
  code("partner", "Partner open", "sociaal"),
  code("ongebruikt", "Ongebruikt"),
];

const interviews = [
  {
    label: "P01",
    rules: [{ find: "Anna", replace: "[P01]" }],
    codings: [
      { code: "afk", memo: "Twijfel: Anna vindt zijn kijken niet goed" },
      { code: "afk", memo: "Partner kijkt porno" },
      { code: "vert", memo: "Verwachtingen uit porno" },
      { code: "partner", memo: "Bespreken het open" },
    ],
  },
  {
    label: "P02",
    rules: [],
    codings: [
      { code: "afk", memo: "Ziet zijn kijken als oké; hij voelt schuld" },
      { code: "onr", memo: "Gespeeld kreunen" },
      { code: "pos", memo: "Kent eigen lichaam beter" },
      { code: "partner", memo: "Bespreekt twijfels" },
      { code: "partner", memo: "Bespreekt twijfels" },
    ],
  },
];

describe("building one codebook for a study", () => {
  it("numbers the codes in codebook order and sizes the limit", () => {
    expect(codeNumber(0, 9)).toBe("C01");
    expect(codeNumber(99, 120)).toBe("C100");
    expect(buildLimit(40)).toBe(24);
    expect(buildLimit(5)).toBe(12);
    expect(buildLimit(80)).toBe(30);
  });

  it("lists each code with its use per interview and a few pseudonymised reasons, never more", () => {
    const p = buildCodebookPackage({ lang: "nl", codes, interviews, context: "Hoe beleven   jongvolwassenen porno?", rules: [] });
    expect(p).toContain("studie met 2 interviews (P01 en P02)");
    expect(p).toContain("Over het onderzoek: Hoe beleven jongvolwassenen porno?");
    expect(p).toContain("Wijs elke bestaande code (C01 tot en met C09)");
    expect(p).toContain("hoogstens 12 codes");
    const line = p.split("\n").find((l) => l.startsWith("C02 "));
    // A reason from each interview in turn, "Doubt:" left out, names replaced, a joined memo cut at "; ".
    expect(line).toBe("C02 Moraal / Afkeuring partnergebruik – (geen beschrijving) – P01: 2, P02: 1 – voorbeelden: [P01] vindt zijn kijken niet goed; Ziet zijn kijken als oké; Partner kijkt porno");
    expect(p.split("\n").find((l) => l.startsWith("C08 "))).toBe("C08 Sociaal / Partner open – (geen beschrijving) – P01: 1, P02: 2 – voorbeelden: Bespreken het open; Bespreekt twijfels");
    expect(p).toContain("C05 Gevolgen / Vertekend beeld van seks – Porno geeft een verkeerd beeld. – P01: 1, P02: 0");
    expect(p).not.toContain("Anna");
  });

  it("skips the prompt's example lines pasted back with the answer", () => {
    const pasted = ["NIEUW | hoofdcode | beschrijving", "NIEUW | hoofdcode / subcode | beschrijving", "C01 | hoofdcode / subcode", "CODE | Partner | Alles over de partner.", "C01 | Partner", "EINDE"].join("\n");
    const r = readCodebookAnswer(pasted, codes);
    expect(r.codes.map((c) => c.main)).toEqual(["Partner"]);
    expect(r.mapping.get(codebookNumbering(codes)[0])).toBe(r.codes[0].key);
    expect(r.problems).toEqual([]);
  });

  it("reads the new codebook and where each code goes, whatever the order of the lines", () => {
    const answer = [
      "```",
      "C02 | Partner / Houding tegenover zijn gebruik",
      "CODE | Partner | Alles over de relatie en de partner.",
      "CODE | Partner / Houding tegenover zijn gebruik | Hoe de deelnemer staat tegenover het pornogebruik van de partner.",
      "CODE | Partner / Gesprekken | Praten met de partner over porno.",
      "CODE | Beeld van seks | Hoe porno seks en lichamen laat zien.",
      "C03, C05 | Beeld van seks",
      "C01 | Beeld van seks",
      "C04-C04 | Gevolgen / Positief",
      "C06 | Gevolgen / Positief",
      "C07 | Partner",
      "C08 | Partner / Gesprekken",
      "C42 | Partner",
      "Dit is uitleg",
      "EINDE",
      "```",
    ].join("\n");
    const r = readCodebookAnswer(answer, codes);
    expect(r.ended).toBe(true);
    expect(r.problems.sort()).toEqual(["C42 | Partner", "Dit is uitleg"]);
    expect(r.codes.map((c) => [c.main, c.sub, !!c.implied])).toEqual([
      ["Partner", "", false],
      ["Partner", "Houding tegenover zijn gebruik", false],
      ["Partner", "Gesprekken", false],
      ["Beeld van seks", "", false],
      ["Gevolgen", "", true],
      ["Gevolgen", "Positief", true],
    ]);
    const tree = codeTree(codes).map(({ code }) => code.id);
    expect(tree).toEqual(["moraal", "afk", "onr", "gev", "vert", "pos", "sociaal", "partner", "ongebruikt"]);
    expect(r.mapping.get("afk")).toBe("partner/houding tegenover zijn gebruik");
    expect(r.mapping.get("onr")).toBe("beeld van seks/");
    expect(r.mapping.get("vert")).toBe("beeld van seks/");
    expect(r.mapping.has("ongebruikt")).toBe(false);
  });

  it("never makes two codes of one name", () => {
    // C01 w, C02 v, C03 x, C04 y, C05 z.
    const own: Code[] = [code("w", "Werkdruk"), code("v", "Steun", "w"), code("x", "Thuis"), code("y", "Steun", "x"), code("z", "Planning")];
    // The answer merges "Thuis" into a new "Werkdruk" and leaves the old "Werkdruk" and both
    // subcodes "Steun" unplaced.
    const answer = ["CODE | Werkdruk | Te veel werk.", "CODE | Planning | Roosters.", "C03 | Werkdruk", "C05 | Planning"].join("\n");
    const plan = planCodebook(readCodebookAnswer(answer, own), own, () => 1);
    // The old "Werkdruk" goes into the new one of its name, not next to it.
    expect(plan.items.map((i) => [i.code.main, i.sources])).toEqual([
      ["Werkdruk", ["x", "w"]],
      ["Planning", ["z"]],
    ]);
    expect(plan.kept.map((c) => c.id)).toEqual(["v", "y"]);
    const { codes: next, merges } = applyCodebookPlan(own, plan, () => "");
    expect(merges).toEqual([{ sources: ["x", "w"], target: "x" }]);
    const label = (id: string) => codeLabel(next.find((c) => c.id === id)!, next);
    // Both subcodes go along with their main code; the second gets its old main code's name.
    expect([label("v"), label("y")]).toEqual(["Werkdruk / Steun", "Werkdruk / Steun (Thuis)"]);
    const labels = next.map((c) => codeLabel(c, next).toLowerCase());
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("plans and carries out the new codebook: the most used code is kept, the rest merged into it", () => {
    const answer = [
      "CODE | Partner | Relatie en partner.",
      "CODE | Partner / Houding tegenover zijn gebruik | Hoe zij staat tegenover zijn gebruik.",
      "CODE | Partner / Gesprekken | Praten over porno.",
      "CODE | Beeld van seks | Hoe porno seks laat zien.",
      "CODE | Gevolgen | Wat porno met de deelnemer doet.",
      "CODE | Gevolgen / Positief | Wat het oplevert.",
      "C01 | Beeld van seks",
      "C02 | Partner / Houding tegenover zijn gebruik",
      "C03 | Beeld van seks",
      "C04 | Gevolgen",
      "C05 | Beeld van seks",
      "C06 | Gevolgen / Positief",
      "C07 | Partner",
      "C08 | Partner / Gesprekken",
    ].join("\n");
    const usage = (id: string) => interviews.reduce((n, iv) => n + iv.codings.filter((c) => c.code === id).length, 0);
    const plan = planCodebook(readCodebookAnswer(answer, codes), codes, usage);
    expect(plan.items.map((i) => [i.code.sub || i.code.main, i.keep, i.sources])).toEqual([
      ["Partner", "sociaal", ["sociaal"]],
      ["Houding tegenover zijn gebruik", "afk", ["afk"]],
      ["Gesprekken", "partner", ["partner"]],
      // Equally used: the first in the codebook is kept.
      ["Beeld van seks", "onr", ["onr", "vert", "moraal"]],
      ["Gevolgen", "gev", ["gev"]],
      ["Positief", "pos", ["pos"]],
    ]);
    expect(plan.kept).toEqual([]);
    expect(plan.dropped.map((c) => c.id)).toEqual(["ongebruikt"]);

    const { codes: next, merges } = applyCodebookPlan(codes, plan, (names) => `Samengesteld uit: ${names.join(", ")}`);
    expect(merges).toEqual([{ sources: ["onr", "vert", "moraal"], target: "onr" }]);
    const byId = new Map(next.map((c) => [c.id, c]));
    expect(next.map((c) => c.id).sort()).toEqual(["afk", "gev", "onr", "partner", "pos", "sociaal"]);
    expect(byId.get("sociaal")).toMatchObject({ name: "Partner", description: "Relatie en partner." });
    expect(byId.get("sociaal")?.parent).toBeUndefined();
    expect(byId.get("afk")).toMatchObject({ name: "Houding tegenover zijn gebruik", parent: "sociaal" });
    // A subcode that becomes a main code.
    expect(byId.get("onr")?.parent).toBeUndefined();
    expect(byId.get("pos")).toMatchObject({ name: "Positief", parent: "gev" });
    // The old description and memo are kept in the memo, with the note.
    expect(byId.get("onr")?.memo).toBe(
      "Vertekend beeld van seks: Porno geeft een verkeerd beeld.\n\nSamengesteld uit: Moraal / Onrealistisch beeld, Gevolgen / Vertekend beeld van seks, Moraal",
    );
    expect(byId.get("afk")?.memo).toBe("Uit P01.\n\nSamengesteld uit: Moraal / Afkeuring partnergebruik");
    // Main codes in different hues, subcodes in their main code's.
    const mains = next.filter((c) => !c.parent);
    expect(new Set(mains.map((c) => c.color % 16)).size).toBe(mains.length);
  });

  it("keeps codes the answer left out when they are in use, under their main code if it stays", () => {
    const answer = "CODE | Gevolgen | x\nC04 | Gevolgen\nC05 | Gevolgen";
    const usage = (id: string) => (id === "pos" || id === "afk" ? 1 : 0);
    const plan = planCodebook(readCodebookAnswer(answer, codes), codes, usage);
    expect(plan.kept.map((c) => c.id)).toEqual(["moraal", "afk", "pos"]);
    const { codes: next } = applyCodebookPlan(codes, plan, () => "");
    expect(next.find((c) => c.id === "pos")?.parent).toBe("gev");
    expect(next.find((c) => c.id === "afk")?.parent).toBe("moraal");
    expect(next.find((c) => c.id === "partner")).toBeUndefined();
  });

  // The codebook of the tests numbered C01-C09: Moraal, Moraal / Afkeuring partnergebruik, Moraal /
  // Onrealistisch beeld, Gevolgen, Gevolgen / Vertekend beeld van seks, Gevolgen / Positieve
  // effecten, Sociaal, Sociaal / Partner open, Ongebruikt.
  const shape = (r: ReturnType<typeof readCodebookAnswer>) => ({
    codes: r.codes.map((c) => `${c.main}${c.sub ? ` / ${c.sub}` : ""}${c.implied ? " (implied)" : ""}: ${c.description}`),
    mapping: Object.fromEntries([...r.mapping].sort()),
    problems: r.problems,
  });
  const expected = {
    codes: ["Partner: Relatie en partner.", "Partner / Gesprekken: Praten over porno.", "Beeld van seks: Hoe porno seks laat zien."],
    mapping: { afk: "partner/gesprekken", moraal: "beeld van seks/", onr: "beeld van seks/", partner: "partner/gesprekken", sociaal: "partner/" },
    problems: [],
  };

  it("reads the new codebook with the model's own numbers in front, as Claude wrote it", () => {
    const answer = [
      "N01 | Partner | Relatie en partner.",
      "N01a | Partner / Gesprekken | Praten over porno.",
      "N02 | Beeld van seks | Hoe porno seks laat zien.",
      "C01 | Beeld van seks",
      "C02 | Partner / Gesprekken",
      "C03 | Beeld van seks",
      "C07 | Partner",
      "C08 | Partner / Gesprekken",
      "EINDE",
    ].join("\n");
    const r = readCodebookAnswer(answer, codes);
    expect(shape(r)).toEqual(expected);
    expect(r.ended).toBe(true);
  });

  it("reads a table, also one copied from a chat as text with tabs, with the subcode in a column of its own", () => {
    const table = [
      "Hier is het voorstel:",
      "```",
      "| Nr | Hoofdcode | Subcode | Beschrijving |",
      "|----|-----------|---------|--------------|",
      "| 1 | **Partner** | | Relatie en partner. |",
      "| 1.1 | Partner | Gesprekken | Praten over porno. |",
      "| 2 | Beeld van seks | | Hoe porno seks laat zien. |",
      "```",
      "```",
      "| Bestaande code | Nieuwe code |",
      "|---|---|",
      "| C01 | Beeld van seks |",
      "| C02 | Partner / Gesprekken |",
      "| C03 | Beeld van seks |",
      "| C07 | Partner |",
      "| C08 | Partner / Gesprekken |",
      "| **EINDE** |",
      "```",
      "Laat maar weten of je iets anders wilt.",
    ].join("\n");
    expect(shape(readCodebookAnswer(table, codes))).toEqual(expected);
    const copied = [
      "Nr\tHoofdcode\tSubcode\tBeschrijving",
      "1\tPartner\t\tRelatie en partner.",
      "1.1\tPartner\tGesprekken\tPraten over porno.",
      "2\tBeeld van seks\t\tHoe porno seks laat zien.",
      "C01\tBeeld van seks",
      "C02\tPartner / Gesprekken",
      "C03\tBeeld van seks",
      "C07\tPartner",
      "C08\tPartner / Gesprekken",
    ].join("\n");
    expect(shape(readCodebookAnswer(copied, codes))).toEqual(expected);
  });

  it("reads a list, a subcode numbered or indented under its main code, and assignments written in other ways", () => {
    const list = [
      "1. Partner: Relatie en partner.",
      "1.1 Gesprekken – Praten over porno.",
      "- Beeld van seks: Hoe porno seks laat zien.",
      "C01 → Beeld van seks",
      "C02: Partner / Gesprekken",
      "C03 Moraal / Onrealistisch beeld | Beeld van seks",
      "C07 | Sociaal | Partner",
      "Partner open → Gesprekken",
    ].join("\n");
    expect(shape(readCodebookAnswer(list, codes))).toEqual(expected);
    const indented = [
      "- Partner | Relatie en partner.",
      "  - Gesprekken | Praten over porno.",
      "- Beeld van seks | Hoe porno seks laat zien.",
      "C01, C03 | Beeld van seks | Allebei over het beeld dat porno geeft",
      "C02 | 1a",
      "C07 | Partner (hoofdcode)",
      "C08 | Gesprekken",
    ].join("\n");
    // "1a" is no number of this answer: not read.
    expect(shape(readCodebookAnswer(indented, codes))).toEqual({ ...expected, mapping: { ...expected.mapping, afk: undefined }, problems: ["C02 | 1a"] });
  });

  it("leaves a code the model lets go unplaced, and reads a new code's number in an assignment", () => {
    const answer = ["T1 | Partner | Relatie en partner.", "T1.1 | Partner / Gesprekken | Praten over porno.", "C07 | T1", "C08 | T1.1", "C09 | vervalt", "C04 | (geen)"].join("\n");
    const r = readCodebookAnswer(answer, codes);
    expect(Object.fromEntries(r.mapping)).toEqual({ sociaal: "partner/", partner: "partner/gesprekken" });
    expect(r.problems).toEqual([]);
  });

  it("knows an answer that was applied already: only its descriptions can be taken", () => {
    const answer = "NIEUW | Partner | Relatie en partner.\nNIEUW | Partner / Gesprekken | Praten over porno.\nC01 | Partner";
    const now: Code[] = [code("p", "Partner"), code("g", "Gesprekken", "p", { description: "Al beschreven." })];
    const d = describedExisting(readCodebookAnswer(answer, now), now);
    expect(d.all).toBe(true);
    expect(d.matches.map((m) => [m.code.id, m.description])).toEqual([
      ["p", "Relatie en partner."],
      ["g", "Praten over porno."],
    ]);
    // A codebook with a code more is not the answer's codebook.
    expect(describedExisting(readCodebookAnswer(answer, [...now, code("x", "Ander")]), [...now, code("x", "Ander")]).all).toBe(false);
  });

  it("writes the package in English too", () => {
    const p = buildCodebookPackage({ lang: "en", codes: codes.slice(0, 2), interviews: [interviews[1]], context: "", rules: [] });
    expect(p).toContain("a study of 1 interviews (P02)");
    expect(p).toContain("Assign every existing code (C01 to C02)");
    expect(p).toContain("C02 Moraal / Afkeuring partnergebruik – (no description) – P02: 1 – examples: Ziet zijn kijken als oké");
  });
});
