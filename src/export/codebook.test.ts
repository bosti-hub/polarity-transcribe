import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import type { CodedRow } from "../lib/coding";
import type { Code } from "../lib/types";
import { codebookDocx, codebookMarkdown, codebookOutline } from "./codebook";

const code = (id: string, name: string, parent?: string, extra: Partial<Code> = {}): Code => ({ id, name, description: "", color: 0, memo: "", ...(parent ? { parent } : {}), ...extra });
const codes = [
  code("m1", "Werkdruk", undefined, { description: "Te veel werk\nin te weinig tijd", memo: "Kernthema" }),
  code("s1", "Tijdgebrek", "m1"),
  code("s2", "Overuren", "m1"),
  code("m2", "Steun"),
];
const row = (codeId: string, projectId: string, participant: string, text: string, s = 0): CodedRow => ({
  projectId,
  code: codeId,
  participant,
  interview: `Interview ${participant}`,
  date: "2026-12-01",
  s,
  time: "01:00",
  speaker: "R",
  text,
  memo: "",
});
const rows = [
  row("m1", "a", "P01", "Het is gewoon te veel."),
  row("m1", "a", "P01", "Ik kom niet toe aan pauze.", 10),
  row("m1", "b", "P02", "Altijd achter de feiten aan."),
  row("m1", "c", "P03", "Nooit klaar."),
  row("m1", "c", "P03", "Het houdt niet op.", 20),
  row("s1", "b", "P02", "Geen tijd voor patiënten."),
];

describe("codebook export", () => {
  it("counts per code and with subcodes, and picks examples from different participants", () => {
    const outline = codebookOutline(codes, rows, "examples");
    expect(outline.map((e) => [e.code.name, e.sub])).toEqual([
      ["Werkdruk", false],
      ["Tijdgebrek", true],
      ["Overuren", true],
      ["Steun", false],
    ]);
    const main = outline[0];
    expect([main.passages, main.interviews]).toEqual([5, 3]);
    expect(main.withSubcodes).toEqual({ passages: 6, interviews: 3 });
    expect(main.quotes.map((r) => r.participant)).toEqual(["P01", "P02", "P03"]);
    expect(outline[3]).toMatchObject({ passages: 0, interviews: 0, quotes: [] });
    expect(codebookOutline(codes, rows, "all")[0].quotes).toHaveLength(5);
    expect(codebookOutline(codes, rows, "none")[0].quotes).toHaveLength(0);
  });

  it("writes Markdown with the tree as headings and the passages as quotes", () => {
    const md = codebookMarkdown({ title: "Codeboek: Studie", subtitle: "3 van 3 interviews gecodeerd", lang: "nl", codes, rows, passages: "examples" });
    expect(md).toContain("## Overzicht");
    expect(md).toContain("- **Werkdruk** (5 fragmenten in 3 interviews; met subcodes: 6 fragmenten in 3 interviews)");
    expect(md).toContain("  - Tijdgebrek (1 fragment in 1 interview)");
    expect(md).toContain("  - Overuren (nog niet gebruikt)");
    expect(md).toContain("\n## Werkdruk\n\nTe veel werk in te weinig tijd\n");
    expect(md).toContain("*Memo:* Kernthema");
    expect(md).toContain("\n### Tijdgebrek\n");
    expect(md).toContain("> “Het is gewoon te veel.” (P01, 01:00)");
  });

  it("writes a Word document with headings and a bullet list", async () => {
    const bytes = await codebookDocx({ title: "Codebook: Study", subtitle: "", lang: "en", codes, rows, passages: "all" });
    const files = unzipSync(bytes);
    const xml = strFromU8(files["word/document.xml"]);
    expect(xml).toContain("Heading1");
    expect(xml).toContain("Heading2");
    expect(xml).toContain("<w:numPr>");
    expect(xml).toContain("not used yet");
    expect(xml).toContain("“Altijd achter de feiten aan.”");
    expect(files["word/numbering.xml"]).toBeDefined();
  });
});
