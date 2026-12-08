import { describe, expect, it } from "vitest";
import { buildRegistry, neighbours, textOf } from "./registry";
import { searchTopics, fold } from "./search";

const fm = (extra: Record<string, string> = {}) =>
  "---\n" +
  Object.entries({ title: "T", category: "start", order: "1", summary: "S", ...extra })
    .filter(([, v]) => v !== "")
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n") +
  "\n---\n";

describe("registry", () => {
  it("pairs the two languages of a topic", () => {
    const r = buildRegistry({
      "./content/eerste.nl.md": fm({ title: "Eerste", keywords: "a, b", related: "tweede" }) + "tekst",
      "./content/eerste.en.md": fm({ title: "First" }) + "text",
      "./content/tweede.nl.md": fm({ order: "2" }) + "x",
    });
    expect(r.errors).toEqual([]);
    expect(r.topics.map((t) => t.id)).toEqual(["eerste", "tweede"]);
    expect(textOf(r.byId.get("eerste")!, "en").title).toBe("First");
    expect(r.byId.get("eerste")!.related).toEqual(["tweede"]);
    // A missing language falls back to the other.
    expect(textOf(r.byId.get("tweede")!, "en").title).toBe("T");
  });

  it("reports mistakes instead of throwing", () => {
    const r = buildRegistry({
      "./content/Slecht.nl.md": fm(),
      "./content/a.nl.md": fm({ category: "bestaat-niet", summary: "" }),
      "./content/b.nl.md": fm({ order: "1" }),
      "./content/b.en.md": fm({ order: "2" }),
    });
    expect(r.errors.some((e) => e.includes("file name"))).toBe(true);
    expect(r.errors.some((e) => e.includes("unknown category"))).toBe(true);
    expect(r.errors.some((e) => e.includes('missing "summary"'))).toBe(true);
    expect(r.errors.some((e) => e.includes("order differs"))).toBe(true);
  });

  it("orders topics for previous and next", () => {
    const r = buildRegistry({
      "./content/a.nl.md": fm({ order: "2" }),
      "./content/b.nl.md": fm({ order: "1" }),
      "./content/c.nl.md": fm({ category: "record", order: "1" }),
    });
    expect(neighbours(r, "a").prev?.id).toBe("b");
    expect(neighbours(r, "a").next?.id).toBe("c");
    expect(neighbours(r, "b").prev).toBeUndefined();
  });
});

describe("search", () => {
  const r = buildRegistry({
    "./content/pseudo.nl.md": fm({ title: "Pseudoniemen maken", keywords: "anonimiseren, namen", summary: "Namen vervangen" }) + "Vervang Jan door [collega 1]",
    "./content/coderen.nl.md": fm({ title: "Wat is coderen?", order: "2", summary: "Labels aan tekst" }) + "Een code is een label voor een passage.",
  });
  it("ignores accents and case", () => {
    expect(fold("Café")).toBe("cafe");
    expect(searchTopics(r, "nl", "PSEUDONIEM")[0].topic.id).toBe("pseudo");
  });
  it("matches keywords and body, and requires every word", () => {
    expect(searchTopics(r, "nl", "anonimiseren").map((h) => h.topic.id)).toEqual(["pseudo"]);
    const hit = searchTopics(r, "nl", "passage")[0];
    expect(hit.topic.id).toBe("coderen");
    expect(hit.snippet).toContain("passage");
    expect(searchTopics(r, "nl", "passage namen")).toEqual([]);
  });
  it("finds nothing for an empty query", () => {
    expect(searchTopics(r, "nl", "  ")).toEqual([]);
  });
});
