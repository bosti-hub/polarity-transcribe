// An answer is only carried out with the numbering of the package it answers: the case where an
// answer to an older package was pasted again after the codebook had changed, and its numbers
// were read with the codebook of now, putting most codings under another code.
import { describe, expect, it } from "vitest";
import {
  appliedBefore,
  buildCodebookPackage,
  codebookNumbering,
  codebookRef,
  describedExisting,
  numberingConflicts,
  planCodebook,
  readCodebookAnswer,
} from "./codebookBuild";
import { bindAnswer, packageRef, refsIn } from "./packageRef";
import type { Code } from "./types";

const code = (id: string, name: string, parent?: string): Code => ({ id, name, description: "", color: 0, memo: "", ...(parent ? { parent } : {}) });

// The codebook after a build: two themes with a subcode each.
const now: Code[] = [code("e", "Eerste contact"), code("ea", "Aanleiding", "e"), code("s", "Stoppen"), code("sb", "Besluit", "s")];

// The answer to the package before the build, which had six codes.
const oldAnswer = [
  "```",
  "N01 | Eerste contact | Hoe iemand er voor het eerst mee in aanraking komt.",
  "N01a | Eerste contact / Aanleiding | Waardoor en wanneer.",
  "N02 | Stoppen | Over stoppen in het algemeen.",
  "N02a | Stoppen / Besluit | Het besluit om te stoppen.",
  "C01 | Eerste contact",
  "C02 | Eerste contact / Aanleiding",
  "C03 | Eerste contact / Aanleiding",
  "C04 | Stoppen",
  "C05 | Stoppen / Besluit",
  "C06 | Stoppen / Besluit",
  "EINDE",
  "```",
].join("\n");

describe("binding an answer to its package", () => {
  it("names the package, and the name changes when the numbering does", () => {
    const text = buildCodebookPackage({ lang: "nl", codes: now, interviews: [], context: "", rules: [] });
    expect(text.split("\n")[0]).toBe(`Kenmerk: ${codebookRef(now)}`);
    expect(refsIn(text, "CB")).toEqual([codebookRef(now)]);
    // Moving a subcode changes the order, and with it the reference; a new description does not.
    const moved = now.map((c) => (c.id === "ea" ? { ...c, parent: "s" } : c));
    expect(codebookRef(moved)).not.toBe(codebookRef(now));
    expect(codebookRef(now.map((c) => ({ ...c, description: "x" })))).toBe(codebookRef(now));
  });

  it("refuses the answer of an older package pasted again", () => {
    const r = readCodebookAnswer(oldAnswer, now);
    // Numbers the package of now does not have.
    expect(r.beyond).toEqual([5, 6]);
    // And numbers that send a code away from the same code in the new codebook.
    const conflicts = numberingConflicts(r, now);
    expect(conflicts.map((c) => c.code.id).sort()).toEqual(["s", "sb"]);
    // It is the codebook as it is: only its descriptions can be taken.
    const existing = describedExisting(r, now);
    expect(existing.all).toBe(true);
    expect(existing.matches).toHaveLength(4);
  });

  it("knows an answer it applied before, whatever the fences and spacing", () => {
    const log = [{ at: 5, kind: "built", text: oldAnswer.replace(/```\n?/g, "").replace(/\n/g, "\n\n") }];
    expect(appliedBefore(oldAnswer, log)).toBe(5);
    expect(appliedBefore(oldAnswer.replace("Waardoor", "Hoe"), log)).toBeNull();
    expect(appliedBefore(oldAnswer, [{ at: 5, kind: "descriptions", text: oldAnswer }])).toBeNull();
  });

  it("still sees the codebook as applied when a code was moved since", () => {
    const moved = now.map((c) => (c.id === "sb" ? { ...c, parent: "e" } : c));
    const existing = describedExisting(readCodebookAnswer(oldAnswer, moved), moved);
    expect(existing.all).toBe(false);
    expect(existing.similar).toBe(true);
    expect(existing.matches.map((m) => m.code.id).sort()).toEqual(["e", "ea", "s", "sb"]);
  });

  it("reads an answer with the numbering of its own package after the codebook changed", () => {
    const before = [code("a", "Alpha"), code("b", "Beta"), code("c", "Gamma")];
    const ref = codebookRef(before);
    const items = codebookNumbering(before);
    // Since the package was copied, a code was added in front: C01 is now another code.
    const after = [code("z", "Zeta"), ...before];
    const answer = `\`\`\`\nKenmerk: ${ref}\nNIEUW | Thema | Alles samen.\nC01 | Thema\nC02 | Thema\nC03 | Thema\nEINDE\n\`\`\``;
    const binding = bindAnswer(answer, "CB", { ref: codebookRef(after), items: codebookNumbering(after) }, [{ ref, at: 1, items }]);
    expect(binding.status).toBe("earlier");
    const r = readCodebookAnswer(answer, after, "items" in binding ? binding.items : []);
    expect(r.problems).toEqual([]);
    expect([...r.mapping.keys()].sort()).toEqual(["a", "b", "c"]);
    // Zeta was not in that package: it stays as it is.
    expect(planCodebook(r, after, () => 1).kept.map((c) => c.id)).toEqual(["z"]);
  });

  it("does not read an answer to a package it does not know, or to several", () => {
    const current = { ref: codebookRef(now), items: codebookNumbering(now) };
    expect(bindAnswer("Kenmerk: CB-ABC123\nC01 | X", "CB", current, []).status).toBe("unknown");
    expect(bindAnswer(`${current.ref} CB-ABC123`, "CB", current, [{ ref: "CB-ABC123", at: 1, items: [] }]).status).toBe("several");
    expect(bindAnswer(`kenmerk: ${current.ref.toLowerCase()}`, "CB", current, []).status).toBe("current");
    expect(bindAnswer("C01 | X", "CB", current, []).status).toBe("none");
  });

  it("marks numbers of codes deleted since the package", () => {
    const before = [code("a", "Alpha"), code("b", "Beta")];
    const after = [code("a", "Alpha")];
    const r = readCodebookAnswer("NIEUW | Thema | Alles.\nC01 | Thema\nC02 | Thema", after, codebookNumbering(before));
    expect(r.gone).toEqual([2]);
    expect(r.beyond).toEqual([]);
    expect([...r.mapping.keys()]).toEqual(["a"]);
  });

  it("is stable and short", () => {
    expect(packageRef("CB", ["a", "b"])).toMatch(/^CB-[0-9A-F]{6}$/);
    expect(packageRef("CB", ["a", "b"])).toBe(packageRef("CB", ["a", "b"]));
    expect(packageRef("CB", ["a", "b"])).not.toBe(packageRef("CB", ["b", "a"]));
  });
});
