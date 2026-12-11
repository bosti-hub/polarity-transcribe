// The manual as one file for an AI assistant: everything the Help screen shows, in Markdown, with
// no markup of the help files left over and no interface key where a label belongs.

import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Language } from "@/lib/types";
import { registry } from "./content";
import { CATEGORIES } from "./categories";
import { guideMarkdown, uiLabel } from "./guide";
import { buildRegistry, textOf } from "./registry";
import { MOD, shortcutLabel } from "@/lib/keys";

let lookupKey: (lang: Language, key: string) => string | undefined;
beforeAll(async () => {
  vi.stubGlobal("location", {
    search: "",
    hash: "",
    href: "http://localhost/",
  });
  vi.stubGlobal("window", {
    location: { search: "" },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  });
  vi.stubGlobal("localStorage", {
    getItem: () => null,
    setItem() {},
    removeItem() {},
  });
  lookupKey = (await import("@/lib/i18n")).lookupKey;
});

const guide = (lang: Language) =>
  guideMarkdown(registry, lang, {
    ui: (key) => lookupKey(lang, key),
    version: "1.0.0 (build 110)",
    os: "Windows",
  });

describe("guide for an AI assistant", () => {
  it("holds every section and topic of the manual, with the version on top", () => {
    for (const lang of ["nl", "en"] as Language[]) {
      const text = guide(lang);
      expect(text.split("\n").slice(0, 3).join("\n")).toContain("1.0.0 (build 110), Windows");
      for (const c of CATEGORIES) expect(text).toContain(`\n## ${c.title[lang]}\n`);
      for (const t of registry.topics) expect(text).toContain(`\n### ${textOf(t, lang).title}\n`);
    }
  });

  it("leaves no help markup or interface keys behind", () => {
    for (const lang of ["nl", "en"] as Language[]) {
      const text = guide(lang);
      expect(text).not.toMatch(/\{ui:|\[\[|\{\{|:::|\{Mod/);
      // A label is resolved: "**Kopiëren**", never "**model.copy**".
      expect(text).not.toMatch(/\*\*[a-z]+\.[a-zA-Z.]+\*\*/);
      expect(text).toContain(`**${uiLabel(lookupKey(lang, "model.title"), "model.title")}**`);
    }
  });

  it("tells the assistant facts, not rules, and where the source is", () => {
    const withSource = guideMarkdown(registry, "en", { ui: (key) => lookupKey("en", key), version: "1", os: "Windows", source: "https://example.org/tree/abc1234" });
    expect(withSource).toContain("is at https://example.org/tree/abc1234.");
    expect(guide("en")).not.toContain("source code of this version");
    for (const lang of ["nl", "en"] as Language[]) {
      const head = guide(lang).split("\n## ")[1];
      expect(head).not.toMatch(/\b(verzin|vraag niet|antwoord in|do not|don't|answer in)\b/i);
    }
  });

  it("stays small enough to attach to a chat", () => {
    for (const lang of ["nl", "en"] as Language[]) expect(guide(lang).length).toBeLessThan(400_000);
  });

  it("writes lists, callouts, links and keys as Markdown", () => {
    const fm = (lang: string) => `---\ntitle: T ${lang}\ncategory: start\norder: 1\nsummary: S\n---\n`;
    const body = `## Kop\n\n1. Een\n   - sub\n2. Twee {Mod+U}\n\n::: tip Let op\nZie [[b]].\n:::\n`;
    const files = {
      "./content/a.nl.md": fm("a") + body,
      "./content/a.en.md": fm("a") + body,
      "./content/b.nl.md": fm("b").replace("T b", "Tweede"),
      "./content/b.en.md": fm("b"),
    };
    const text = guideMarkdown(buildRegistry(files), "nl", {
      ui: () => undefined,
      version: "1",
      os: "Windows",
    });
    expect(text).toContain("#### Kop");
    // The keys are this computer's: `Ctrl+U` on Windows, `⌘U` on a Mac.
    expect(text).toContain(`1. Een\n   - sub\n2. Twee \`${shortcutLabel(`${MOD}+U`)}\``);
    expect(text).toContain("> **Tip: Let op**\n>\n> Zie *Tweede*.");
  });
});
