// The manual's files are checked like code: a broken link, a missing translation or an interface
// label that no longer exists fails the tests instead of surprising a reader.

import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Language } from "@/lib/types";
import { registry } from "./content";
import { CATEGORIES } from "./categories";
import { blocksOf, textOf } from "./registry";
import { collectRefs, GENERATED_NAMES, type Block, type Inline } from "./parse";

const LANGS: Language[] = ["nl", "en"];

// The interface texts live next to the app's state, which expects a browser; give it just enough.
let lookupKey: (lang: Language, key: string) => string | undefined;
beforeAll(async () => {
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/" });
  vi.stubGlobal("window", { location: { search: "" }, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  lookupKey = (await import("@/lib/i18n")).lookupKey;
});

function strayMarkup(blocks: Block[]): string[] {
  const found: string[] = [];
  const inline = (list: Inline[]) => {
    for (const n of list) {
      if (n.t === "text" && /[{}]|\[\[|\]\]|\*\*|:::/.test(n.text)) found.push(n.text);
      else if (n.t === "bold" || n.t === "italic" || n.t === "link") inline(n.children);
    }
  };
  const walk = (list: Block[]) => {
    for (const b of list) {
      if (b.t === "p") inline(b.inline);
      else if (b.t === "heading") inline(b.inline);
      else if (b.t === "list") b.items.forEach(walk);
      else if (b.t === "callout") walk(b.blocks);
      else if (b.t === "table") [b.head, ...b.rows].forEach((row) => row.forEach(inline));
    }
  };
  walk(blocks);
  return found;
}

describe("manual content", () => {
  it("reads without problems", () => {
    expect(registry.errors).toEqual([]);
  });

  it("has every topic in both languages", () => {
    const missing = registry.topics.flatMap((t) => LANGS.filter((l) => !t.text[l]).map((l) => `${t.id}.${l}`));
    expect(missing).toEqual([]);
  });

  it("has a section for every topic", () => {
    const known = new Set(CATEGORIES.map((c) => c.id));
    expect(registry.topics.filter((t) => !known.has(t.category)).map((t) => t.id)).toEqual([]);
  });

  it("has no empty sections", () => {
    expect(CATEGORIES.filter((c) => !registry.topics.some((t) => t.category === c.id)).map((c) => c.id)).toEqual([]);
  });

  it("links only to topics and headings that exist", () => {
    const bad: string[] = [];
    for (const t of registry.topics) {
      for (const r of t.related) if (!registry.byId.has(r)) bad.push(`${t.id}: related "${r}"`);
      for (const lang of LANGS) {
        const refs = collectRefs(blocksOf(t, lang));
        for (const link of refs.links) {
          const target = registry.byId.get(link.topic);
          if (!target) {
            bad.push(`${t.id}.${lang}: link to "${link.topic}"`);
            continue;
          }
          if (link.anchor && !collectRefs(blocksOf(target, lang)).headings.includes(link.anchor)) bad.push(`${t.id}.${lang}: anchor "${link.topic}#${link.anchor}"`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("uses interface labels and generated blocks that exist", () => {
    const bad: string[] = [];
    for (const t of registry.topics) {
      for (const lang of LANGS) {
        const refs = collectRefs(blocksOf(t, lang));
        for (const key of refs.ui) {
          const val = lookupKey(lang, key);
          if (val === undefined) bad.push(`${t.id}.${lang}: {ui:${key}}`);
          else if (/\{(?!n\})[^}]+\}/.test(val.replace(/\{n:(?:[^{}|]|\{\w+\})*\|((?:[^{}|]|\{\w+\})*)\}/g, "$1"))) bad.push(`${t.id}.${lang}: {ui:${key}} has placeholder "${val}"`);
        }
        for (const g of refs.generated) if (!(GENERATED_NAMES as readonly string[]).includes(g)) bad.push(`${t.id}.${lang}: {{${g}}}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("has no stray markup left in the text", () => {
    const bad: string[] = [];
    for (const t of registry.topics) for (const lang of LANGS) for (const s of strayMarkup(blocksOf(t, lang))) bad.push(`${t.id}.${lang}: ${s.slice(0, 60)}`);
    expect(bad).toEqual([]);
  });

  it("gives both languages the same headings (so anchors work in each)", () => {
    const bad: string[] = [];
    for (const t of registry.topics) {
      const nl = blocksOf(t, "nl").filter((b) => b.t === "heading").length;
      const en = blocksOf(t, "en").filter((b) => b.t === "heading").length;
      if (nl !== en) bad.push(`${t.id}: ${nl} headings in nl, ${en} in en`);
    }
    expect(bad).toEqual([]);
  });

  it("gives every topic a title and a one-line summary in each language", () => {
    const bad = registry.topics.flatMap((t) => LANGS.filter((l) => textOf(t, l).title.length < 2 || textOf(t, l).summary.length < 10).map((l) => `${t.id}.${l}`));
    expect(bad).toEqual([]);
  });

  it("maps every screen route to an existing topic", async () => {
    const { topicForRoute } = await import("./HelpLink");
    const routes = [
      { name: "record" as const, studyId: null },
      { name: "batch" as const },
      { name: "setup" as const, id: "x" },
      { name: "progress" as const, id: "x" },
      { name: "editor" as const, id: "x" },
      { name: "settings" as const },
    ];
    for (const r of routes) {
      const id = topicForRoute(r);
      expect(id && registry.byId.has(id), `route ${r.name} -> ${id}`).toBe(true);
    }
  });
});
