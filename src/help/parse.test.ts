import { describe, expect, it } from "vitest";
import { collectRefs, parseBlocks, parseInline, plainBlocks, slugify, splitFrontMatter } from "./parse";

describe("front matter", () => {
  it("splits meta and body", () => {
    const { meta, body } = splitFrontMatter("---\ntitle: Hallo: wereld\norder: 3\n---\n## Kop\ntekst");
    expect(meta).toEqual({ title: "Hallo: wereld", order: "3" });
    expect(body).toBe("## Kop\ntekst");
  });
  it("accepts a file without front matter and CRLF", () => {
    expect(splitFrontMatter("alleen tekst").body).toBe("alleen tekst");
    expect(splitFrontMatter("---\r\ntitle: A\r\n---\r\nB").meta.title).toBe("A");
  });
});

describe("inline", () => {
  it("parses emphasis, code, keys, labels and links", () => {
    const n = parseInline("Druk {Mod+U} op **vet** en *schuin* met `code`, kies {ui:home.new} en zie [[coderen|Coderen]].");
    expect(n.map((x) => x.t)).toEqual(["text", "key", "text", "bold", "text", "italic", "text", "code", "text", "ui", "text", "link", "text"]);
    expect(n[1]).toEqual({ t: "key", keys: "Mod+U" });
    expect(n[9]).toEqual({ t: "ui", key: "home.new" });
    expect(n[11]).toMatchObject({ t: "link", topic: "coderen" });
  });
  it("reads link anchors and default text", () => {
    expect(parseInline("[[a#kop|tekst]]")[0]).toMatchObject({ topic: "a", anchor: "kop" });
    expect(parseInline("[[a]]")[0]).toMatchObject({ topic: "a", children: [] });
  });
  it("escapes", () => {
    expect(parseInline("\\*geen\\* \\{x\\}")).toEqual([{ t: "text", text: "*geen* {x}" }]);
  });
  it("nests links in bold", () => {
    const n = parseInline("**zie [[a|dit]]**");
    expect(n[0]).toMatchObject({ t: "bold" });
    expect(collectRefs([{ t: "p", inline: n }]).links).toEqual([{ topic: "a", anchor: undefined }]);
  });
});

describe("blocks", () => {
  it("parses headings with unique anchors", () => {
    const b = parseBlocks("## Wat is coderen?\n\ntekst\n\n## Wat is coderen?");
    expect(b[0]).toMatchObject({ t: "heading", id: "wat-is-coderen" });
    expect(b[2]).toMatchObject({ t: "heading", id: "wat-is-coderen-2" });
    expect(slugify("Café & thee")).toBe("cafe-thee");
  });
  it("joins wrapped paragraph lines", () => {
    const b = parseBlocks("een\ntwee\n\ndrie");
    expect(b).toHaveLength(2);
    expect(plainBlocks(b)).toBe("een twee\ndrie");
  });
  it("names interface labels in plain text when asked", () => {
    const b = parseBlocks("Zet het uit in {ui:common.settings}.");
    expect(plainBlocks(b)).toBe("Zet het uit in .");
    expect(plainBlocks(b, (key) => (key === "common.settings" ? "Instellingen" : key))).toBe("Zet het uit in Instellingen.");
  });
  it("parses ordered and nested lists", () => {
    const b = parseBlocks("1. Eerste\n2. Tweede\n   - sub a\n   - sub b\n3. Derde");
    expect(b).toHaveLength(1);
    const list = b[0] as Extract<(typeof b)[number], { t: "list" }>;
    expect(list.ordered).toBe(true);
    expect(list.items).toHaveLength(3);
    expect(list.items[1].map((x) => x.t)).toEqual(["p", "list"]);
  });
  it("keeps a list going over a blank line and a wrapped line", () => {
    const b = parseBlocks("- een\n  vervolg\n\n- twee\n\nAlinea");
    const list = b[0] as Extract<(typeof b)[number], { t: "list" }>;
    expect(list.items).toHaveLength(2);
    expect(b[1].t).toBe("p");
  });
  it("parses tables", () => {
    const b = parseBlocks("| A | B |\n|---|---|\n| 1 | **2** |\n| x |");
    const table = b[0] as Extract<(typeof b)[number], { t: "table" }>;
    expect(table.head).toHaveLength(2);
    expect(table.rows).toHaveLength(2);
    expect(table.rows[1][1]).toEqual([]);
  });
  it("parses callouts with titles and nesting", () => {
    const b = parseBlocks("::: beginner Wat is dit?\nUitleg\n\n- a\n:::\n\n::: tip\nTip\n:::");
    expect(b[0]).toMatchObject({ t: "callout", kind: "beginner", title: "Wat is dit?" });
    expect((b[0] as { blocks: unknown[] }).blocks).toHaveLength(2);
    expect(b[1]).toMatchObject({ t: "callout", kind: "tip", title: undefined });
  });
  it("does not run away on an unclosed or unknown callout", () => {
    expect(parseBlocks("::: tip\nzonder einde")).toHaveLength(1);
    expect(parseBlocks("::: onbekend\ntekst").map((x) => x.t)).toEqual(["p"]);
  });
  it("parses generated blocks, code and rules", () => {
    expect(parseBlocks("{{shortcuts}}\n\n---\n\n```\nx\n```").map((x) => x.t)).toEqual(["generated", "hr", "code"]);
  });
  it("collects references", () => {
    const refs = collectRefs(parseBlocks("## Kop\n\n- [[a#kop]] en {ui:home.new}\n\n{{shortcuts}}"));
    expect(refs.links).toEqual([{ topic: "a", anchor: "kop" }]);
    expect(refs.ui).toEqual(["home.new"]);
    expect(refs.generated).toEqual(["shortcuts"]);
    expect(refs.headings).toEqual(["kop"]);
  });
});
