// A code label must never land on the wrong text: one name per code in each place of the codebook,
// a deleted code gone from every interview, an accepted proposal coded over its whole span, the
// log per round, and a matrix whose totals and files are right.

import { describe, expect, it } from "vitest";
import { anonymizeCodes } from "./anonymize";
import { addByName, acceptProposals, appendLog, codeMatrix, decisionLog, matchCode, matrixCsv, moveCodes, nameTaken, withoutCode, withoutCodings, type CodedRow, mergeCodebook } from "./coding";
import type { Code, Coding, Proposal } from "./types";

const book: Code[] = [
  { id: "werk", name: "Werk", description: "", color: 0, memo: "" },
  { id: "emo", name: "Emoties", description: "", color: 4, memo: "" },
  { id: "druk", name: "Werk", description: "", color: 5, memo: "", parent: "emo" },
  { id: "boos", name: "Boosheid", description: "", color: 6, memo: "", parent: "emo" },
];

describe("one name per code in each place of the codebook", () => {
  it("sees a name taken under the same main code, not elsewhere, and not by the code itself", () => {
    expect(nameTaken(book, "werk", undefined)).toBe(true);
    expect(nameTaken(book, " WERK! ", undefined)).toBe(true);
    expect(nameTaken(book, "Werk", undefined, "werk")).toBe(false);
    expect(nameTaken(book, "Werk", "emo", "druk")).toBe(false);
    expect(nameTaken(book, "Boosheid", "emo")).toBe(true);
    expect(nameTaken(book, "Boosheid", undefined)).toBe(false);
  });

  it("does not move a code to where its name is taken: a model's answer would go to the first", () => {
    // "Emoties / Werk" made a main code would be a second main code "Werk".
    const out = moveCodes(book, ["druk", "boos"], "");
    expect(out.taken).toEqual(["Werk"]);
    expect(out.moved).toBe(1);
    expect(out.codes.find((c) => c.id === "druk")?.parent).toBe("emo");
    expect(out.codes.find((c) => c.id === "boos")?.parent).toBeUndefined();
    expect(out.codes.filter((c) => !c.parent && c.name === "Werk")).toHaveLength(1);
    expect(matchCode("Werk", out.codes)?.id).toBe("werk");
    // Two ticked codes of one name moved to one place: the second stays.
    const two: Code[] = [
      ...book,
      { id: "zorg", name: "Zorg", description: "", color: 2, memo: "" },
      { id: "w2", name: "werk", description: "", color: 3, memo: "", parent: "zorg" },
      { id: "thuis", name: "Thuis", description: "", color: 7, memo: "" },
    ];
    const both = moveCodes(two, ["druk", "w2"], "thuis");
    expect(both.moved).toBe(1);
    expect(both.taken).toEqual(["werk"]);
    expect(both.codes.filter((c) => c.parent === "thuis").map((c) => c.id)).toEqual(["druk"]);
  });
});

describe("deleting a code across the study", () => {
  it("takes the code out of the codebook; its subcodes become main codes, without taking a main code's name", () => {
    const out = withoutCode(book, "emo");
    expect(out.map((c) => c.id)).toEqual(["werk", "druk", "boos"]);
    expect(out.every((c) => !c.parent)).toBe(true);
    expect(out.map((c) => c.name)).toEqual(["Werk", "Werk (Emoties)", "Boosheid"]);
    expect(matchCode("Werk", out)?.id).toBe("werk");
    expect(withoutCode(book, "werk").map((c) => [c.id, c.name, c.parent])).toEqual([
      ["emo", "Emoties", undefined],
      ["druk", "Werk", "emo"],
      ["boos", "Boosheid", "emo"],
    ]);
  });

  it("takes its codings and waiting proposals out of an interview, and leaves the rest", () => {
    const coding = (id: string, code: string): Coding => ({ id, code, s: 1, e: 2, speaker: "S2", memo: "", createdAt: 0 });
    const proposal = (id: string, code: string): Proposal => ({ id, round: "r", n: 1, code, reason: "", s: 1, e: 2, speaker: "S2" });
    const out = withoutCodings({ codings: [coding("a", "emo"), coding("b", "boos"), coding("c", "emo")], proposals: [proposal("p", "emo"), proposal("q", "werk")] }, new Set(["emo"]));
    expect(out.codings.map((c) => c.id)).toEqual(["b"]);
    expect(out.proposals.map((p) => p.id)).toEqual(["q"]);
    expect(out.removed).toBe(2);
  });
});

describe("accepting a proposal the researcher coded part of", () => {
  const codes: Code[] = [{ id: "x", name: "X", description: "", color: 0, memo: "" }];
  const p: Proposal = { id: "p", round: "r", n: 3, code: "x", reason: "past", s: 10, e: 60, speaker: "S2" };

  it("codes the whole proposal: one passage over both, out of the model's layer", () => {
    const own: Coding = { id: "own", code: "x", s: 10, e: 12, speaker: "S2", memo: "eigen", createdAt: 5 };
    const next = acceptProposals(new Set(["p"]), { codes, codings: [own], proposals: [p] });
    expect(next.proposals).toEqual([]);
    expect(next.codings).toHaveLength(1);
    expect([next.codings[0].s, next.codings[0].e]).toEqual([10, 60]);
    expect(next.codings[0].memo).toBe("eigen; past");
    // Partly the researcher's own: not in the layer, so undoing the round cannot take it.
    expect(next.codings[0].round).toBeUndefined();
    expect(next.codings[0].origin).toBeUndefined();
  });

  it("joins a passage of the same round's layer and keeps it in that layer", () => {
    const layer: Coding = { id: "l", code: "x", s: 50, e: 70, speaker: "S2", memo: "", createdAt: 5, origin: "model", round: "r" };
    const next = acceptProposals(new Set(["p"]), { codes, codings: [layer], proposals: [p] });
    expect(next.codings.map((c) => [c.s, c.e, c.round, c.origin])).toEqual([[10, 70, "r", "model"]]);
  });

  it("adds nothing when the coding covers the whole proposal", () => {
    const own: Coding = { id: "own", code: "x", s: 9, e: 61, speaker: "S2", memo: "", createdAt: 5 };
    expect(acceptProposals(new Set(["p"]), { codes, codings: [own], proposals: [p] }).codings).toEqual([own]);
  });
});

describe("the log of proposals decided together", () => {
  it("has one entry per round, with how many of that round", () => {
    const ps = [
      { id: "a", round: "r1" },
      { id: "b", round: "r2" },
      { id: "c", round: "r1" },
      { id: "d", round: "r2" },
    ];
    const entries = decisionLog("accepted", ps, ["a", "b", "c"]);
    expect(entries).toEqual([
      { kind: "accepted", round: "r1", n: 2 },
      { kind: "accepted", round: "r2", n: 1 },
    ]);
    const log = entries.reduce((l, e) => appendLog(l, e, 1), [] as ReturnType<typeof appendLog>);
    expect(log.map((e) => [e.kind, e.round, e.n])).toEqual([
      ["accepted", "r1", 2],
      ["accepted", "r2", 1],
    ]);
    expect(decisionLog("rejected", ps, ["d"])).toEqual([{ kind: "rejected", round: "r2", n: 1 }]);
  });
});

describe("the code matrix", () => {
  const codes: Code[] = [{ id: "x", name: "Contact met Erasmus MC", description: "", color: 0, memo: "" }];
  const row = (projectId: string, s: number): CodedRow => ({ projectId, code: "x", participant: "", interview: "", date: "", s, time: "", speaker: "", text: "", memo: "" });

  it("counts a group interview in each of its participants' columns, and each passage once in the total", () => {
    // A focus group with a woman and a man: in both gender columns.
    const rows = [row("fg", 1), row("fg", 2), row("fg", 3)];
    const m = codeMatrix(rows, codes, [["fg"], ["fg"]]);
    expect(m.counts).toEqual([[3, 3]]);
    expect(m.totals).toEqual([3]);
    // The files carry the same total.
    expect(matrixCsv(codes, ["vrouw", "man"], m, "Totaal", "en").trim().split(/\r?\n/)[1]).toBe("Contact met Erasmus MC,3,3,3");
    // Per interview nothing changes.
    expect(codeMatrix([row("a", 1), row("b", 2), row("b", 3)], codes, [["a"], ["b"]]).totals).toEqual([3]);
  });

  it("pseudonymises the codes' names in the matrix file", () => {
    const m = codeMatrix([row("a", 1)], codes, [["a"]]);
    const csv = matrixCsv(anonymizeCodes(codes, [{ find: "Erasmus MC", replace: "[ziekenhuis]" }]), ["P01"], m, "Total", "en");
    expect(csv).toContain("Contact met [ziekenhuis]");
    expect(csv).not.toContain("Erasmus");
    expect(anonymizeCodes(codes, [])).toBe(codes);
  });
});

describe("merging codes with subcodes of one name", () => {
  const code = (id: string, name: string, parent?: string): Code => ({ id, name, description: "", color: 0, memo: "", ...(parent ? { parent } : {}) });
  it("gives a moved subcode its old main code's name when the kept code has one of that name", () => {
    const codes = [code("a", "Werk"), code("ax", "Stress", "a"), code("b", "Thuis"), code("bx", "Stress", "b"), code("by", "Rust", "b")];
    const out = mergeCodebook(codes, ["a", "b"], "a", { note: "" });
    const under = out.filter((c) => c.parent === "a").map((c) => c.name).sort();
    expect(under).toEqual(["Rust", "Stress", "Stress (Thuis)"]);
    // The codings stay with their own code: only the name changed.
    expect(out.find((c) => c.id === "bx")?.parent).toBe("a");
  });
});

describe("one label per code", () => {
  const code = (id: string, name: string, parent?: string): Code => ({ id, name, description: "", color: 0, memo: "", ...(parent ? { parent } : {}) });

  it("refuses a main code named like another code's label, and the other way round", () => {
    const codes = [code("w", "Werk"), code("s", "Stress", "w")];
    expect(nameTaken(codes, "Werk / Stress")).toBe(true);
    expect(nameTaken(codes, "werk/stress")).toBe(true);
    expect(nameTaken(codes, "Werk / Rust")).toBe(false);
    const flat = [code("w", "Werk"), code("f", "Werk / Stress")];
    expect(nameTaken(flat, "Stress", "w")).toBe(true);
    expect(nameTaken(flat, "Rust", "w")).toBe(false);
  });

  it("adds Main / Sub typed by hand as a subcode, with its main code when there is none", () => {
    const made = addByName([], "Werk / Stress");
    expect(made && made.existing).toBe(false);
    const main = made!.codes.find((c) => !c.parent);
    expect(main?.name).toBe("Werk");
    expect(made!.code).toMatchObject({ name: "Stress", parent: main?.id });
    // Under a main code that exists.
    const again = addByName(made!.codes, "Werk / Rust");
    expect(again!.codes.filter((c) => c.name === "Werk")).toHaveLength(1);
    expect(again!.code).toMatchObject({ name: "Rust", parent: main?.id });
    // The same label again: the code that has it.
    const same = addByName(again!.codes, "werk / stress");
    expect(same).toMatchObject({ existing: true, code: { id: made!.code.id } });
    // A slash without spaces, and no such main code: one name.
    expect(addByName([], "Werk/privé")!.code).toMatchObject({ name: "Werk/privé" });
    expect(addByName([], "  ")).toBeNull();
  });

  it("gives no match for a label two codes share, instead of the first of them", () => {
    const codes = [code("f", "Werk / Stress"), code("w", "Werk"), code("s", "Stress", "w")];
    expect(matchCode("Werk / Stress", codes)).toBeNull();
    expect(matchCode("Werk / Stress (W1)", codes)).toBeNull();
    expect(matchCode("Werk", codes)?.id).toBe("w");
    expect(matchCode("Werk / Stress", codes.slice(1))?.id).toBe("s");
  });
});
