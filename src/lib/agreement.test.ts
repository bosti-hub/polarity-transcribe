import { describe, expect, it } from "vitest";
import { codersIn, compare, cooccurrence, covers, measures, mergeCoders, parseOpinions, settle, together } from "./agreement";
import { undoRound } from "./coding";
import type { Code, Coding, Item, Paragraph, Transcript } from "./types";

const words = (text: string, start: number): Item[] => text.split(" ").map((t, i) => ({ k: "w" as const, t, s: start + i, e: start + i + 0.8, c: 1 }));
function turn(id: string, speaker: string, text: string, start: number): Paragraph {
  const items = words(text, start);
  return { id, speaker, start, end: start + items.length, items };
}
// Four turns of four words: fragments 0-4, 10-14, 20-24, 30-34 seconds.
const transcript: Transcript = {
  version: 1,
  language: "nl",
  duration: 40,
  speakers: [
    { id: "S1", name: "I" },
    { id: "S2", name: "R" },
  ],
  paragraphs: [turn("a", "S2", "een twee drie vier", 0), turn("b", "S2", "vijf zes zeven acht", 10), turn("c", "S2", "negen tien elf twaalf", 20), turn("d", "S2", "dertien veertien vijftien zestien", 30)],
};
const codes: Code[] = [
  { id: "x", name: "X", description: "", color: 0, memo: "" },
  { id: "y", name: "Y", description: "", color: 1, memo: "" },
];
let n = 0;
const coding = (code: string, s: number, e: number, coder?: string): Coding => ({ id: `c${n++}`, code, s, e, speaker: "S2", memo: "", createdAt: 0, ...(coder ? { coder } : {}) });

describe("comparing two coders", () => {
  it("counts a coding for a fragment it covers well", () => {
    expect(covers({ s: 0, e: 4 }, { s: 0, e: 4 })).toBe(true);
    expect(covers({ s: 1, e: 2 }, { s: 0, e: 4 })).toBe(true);
    expect(covers({ s: 3.5, e: 12 }, { s: 0, e: 4 })).toBe(false);
    expect(covers({ s: 4.5, e: 6 }, { s: 0, e: 4 })).toBe(false);
  });

  it("computes agreement, Cohen's kappa and positive agreement", () => {
    // 10 fragments: both 4, only A 1, only B 1, neither 4.
    const m = measures({ both: 4, onlyA: 1, onlyB: 1, neither: 4 });
    expect(m.agreement).toBeCloseTo(0.8);
    expect(m.kappa).toBeCloseTo(0.6);
    expect(m.positive).toBeCloseTo(0.8);
    expect(measures({ both: 0, onlyA: 0, onlyB: 0, neither: 5 }).kappa).toBeNull();
    expect(measures({ both: 0, onlyA: 0, onlyB: 0, neither: 5 }).positive).toBeNull();
  });

  it("compares per fragment and lists the differences", () => {
    const codings = [
      // Anna (the researcher, no name stored) and Bram both code X in the first turn, selecting differently.
      coding("x", 0, 4),
      coding("x", 1, 3, "Bram"),
      // Only Anna: Y in the second turn. Only Bram: X in the fourth.
      coding("y", 10, 14),
      coding("x", 30, 34, "Bram"),
    ];
    const c = compare([{ projectId: "p", transcript, codings }], codes, "Anna", "Bram", "Anna");
    expect(c.interviews).toEqual(["p"]);
    expect(c.fragments).toBe(4);
    const x = c.perCode.find((p) => p.code === "x")!.m;
    expect([x.both, x.onlyA, x.onlyB, x.neither]).toEqual([1, 0, 1, 2]);
    const y = c.perCode.find((p) => p.code === "y")!.m;
    expect([y.both, y.onlyA, y.onlyB, y.neither]).toEqual([0, 1, 0, 3]);
    expect([c.total.both, c.total.onlyA, c.total.onlyB, c.total.neither]).toEqual([1, 1, 1, 5]);
    expect(c.differences.map((d) => [d.code, d.coder, d.fragment.n])).toEqual([
      ["y", "Anna", 2],
      ["x", "Bram", 4],
    ]);
  });

  it("leaves out interviews only one coder coded", () => {
    const c = compare([{ projectId: "p", transcript, codings: [coding("x", 0, 4)] }], codes, "Anna", "Bram", "Anna");
    expect(c.interviews).toEqual([]);
    expect(c.total.agreement).toBe(1);
  });

  it("settles a difference by keeping or dropping the code", () => {
    const codings = [coding("y", 10, 14), coding("x", 30, 34, "Bram")];
    const c = compare([{ projectId: "p", transcript, codings: [...codings, coding("x", 0, 4), coding("x", 0, 4, "Bram")] }], codes, "Anna", "Bram", "Anna");
    // Keep Anna's Y: Bram gets it too.
    const kept = settle(codings, c.differences[0], true, "Bram", "Anna");
    expect(kept.filter((k) => k.code === "y").map((k) => k.coder)).toEqual([undefined, "Bram"]);
    // Drop Bram's X in the fourth turn.
    const dropped = settle(codings, c.differences[1], false, "Anna", "Anna");
    expect(dropped.map((k) => k.code)).toEqual(["y"]);
  });

  it("settles only the differing fragment when a coding spans multiple fragments", () => {
    // Anna coded turns 1–3 as one passage; Bram coded turns 1 and 3. Only turn 2 (10–14) differs.
    const codings = [coding("x", 0, 24), coding("x", 0, 4, "Bram"), coding("x", 20, 24, "Bram")];
    const before = compare([{ projectId: "p", transcript, codings }], codes, "Anna", "Bram", "Anna");
    expect(before.differences.map((d) => d.fragment.n)).toEqual([2]);

    // Dropping turn 2 splits Anna's coding around it, preserving agreement on turns 1 and 3.
    const dropped = settle(codings, before.differences[0], false, "Bram", "Anna");
    const afterDrop = compare([{ projectId: "p", transcript, codings: dropped }], codes, "Anna", "Bram", "Anna");
    expect(afterDrop.differences).toEqual([]);
    const xDrop = afterDrop.perCode.find((p) => p.code === "x")!.m;
    expect([xDrop.both, xDrop.onlyA, xDrop.onlyB, xDrop.neither]).toEqual([2, 0, 0, 2]);

    // Keeping turn 2 copies only turn 2 to Bram, without duplicating turns 1 or 3.
    const kept = settle(codings, before.differences[0], true, "Bram", "Anna");
    const added = kept.filter((c) => c.coder === "Bram" && c.s >= 10 && c.e <= 14);
    expect(added).toHaveLength(1);
    const afterKeep = compare([{ projectId: "p", transcript, codings: kept }], codes, "Anna", "Bram", "Anna");
    expect(afterKeep.differences).toEqual([]);
    const xKeep = afterKeep.perCode.find((p) => p.code === "x")!.m;
    expect([xKeep.both, xKeep.onlyA, xKeep.onlyB, xKeep.neither]).toEqual([3, 0, 0, 1]);

    // A slight overlap into turn 1 (not enough to count for turn 1) is dropped cleanly without inventing a coding there.
    const slight = [coding("y", 3.5, 14), coding("x", 0, 4), coding("x", 0, 4, "Bram")];
    const diff = compare([{ projectId: "p", transcript, codings: slight }], codes, "Anna", "Bram", "Anna").differences[0];
    expect(diff.code).toBe("y");
    const afterSlight = settle(slight, diff, false, "Bram", "Anna");
    expect(afterSlight.filter((c) => c.code === "y")).toEqual([]);
  });

  it("merges two coders into one, joining overlapping passages of the same code", () => {
    const codings = [coding("x", 0, 4), coding("x", 2, 6, "Bram"), coding("y", 10, 14, "Bram"), coding("x", 30, 34, "Carla")];
    const merged = mergeCoders(codings, "Anna", "Bram", "Anna + Bram", "Anna");
    expect(merged.map((c) => [c.code, c.s, c.e, c.coder])).toEqual([
      ["x", 0, 6, "Anna + Bram"],
      ["y", 10, 14, "Anna + Bram"],
      ["x", 30, 34, "Carla"],
    ]);
    expect(codersIn(merged, "Anna")).toEqual(["Anna + Bram", "Carla"]);
    expect(codersIn(codings, "Anna")).toEqual(["Anna", "Bram", "Carla"]);
  });

  it("counts two coders' overlapping passages once in analysis and preserves distinct memos", () => {
    const a = { ...coding("x", 0, 4), memo: "eerste noot" };
    const b = { ...coding("x", 2, 6, "Bram"), memo: "tweede noot" };
    const out = together([a, b, coding("y", 2, 3)]);
    expect(out.map((c) => [c.code, c.s, c.e])).toEqual([
      ["x", 0, 6],
      ["y", 2, 3],
    ]);
    expect(out[0].memo).toBe("eerste noot\ntweede noot");
  });

  it("counts codes that occur on the same passages", () => {
    const m = cooccurrence([{ codings: [coding("x", 0, 4), coding("y", 2, 3), coding("x", 10, 14), coding("y", 20, 24)] }], codes);
    expect(m).toEqual([
      [2, 1],
      [1, 2],
    ]);
  });

  it("reads a language model's third opinions with or without the code name and counts skipped lines", () => {
    const answer = [
      "F01 | X | JA | duidelijke match",
      "F02 | NEE | ja maar past niet bij de beschrijving",
      "F03 | Y | YES: fits well",
      "F99 | X | JA | out of range",
      "F04 | X | misschien",
      "Losse opmerking",
      "EINDE",
    ].join("\n");
    const r = parseOpinions(answer, 4);
    expect(r.ended).toBe(true);
    expect(r.skipped).toBe(3);
    expect(r.opinions.get(1)).toEqual({ fits: true, reason: "duidelijke match" });
    expect(r.opinions.get(2)).toEqual({ fits: false, reason: "ja maar past niet bij de beschrijving" });
    expect(r.opinions.get(3)).toEqual({ fits: true, reason: "fits well" });
    expect(r.opinions.has(4)).toBe(false);
    // The code each line names, to check it against the difference with that number.
    expect([...r.named]).toEqual([
      [1, "X"],
      [3, "Y"],
    ]);
  });

  it("skips the reference line of a third-opinion package", () => {
    const r = parseOpinions("```\nKenmerk: TO-7F3A2C\nF01 | X | JA | past\nEINDE\n```", 1);
    expect(r.skipped).toBe(0);
    expect(r.opinions.get(1)).toEqual({ fits: true, reason: "past" });
  });
});

describe("a model's round and the other coder's work", () => {
  it("does not carry a model round onto a passage merged with the other coder's", () => {
    const model = { ...coding("x", 0, 4), origin: "model" as const, round: "r" };
    const merged = mergeCoders([model, coding("x", 2, 6, "Bram")], "Anna", "Bram", "Anna + Bram", "Anna");
    expect(merged.map((c) => [c.s, c.e, c.round, c.origin])).toEqual([[0, 6, undefined, undefined]]);
    // Undoing the round leaves it, so Bram's coding is not lost.
    expect(undoRound("r", { codes, codings: merged, proposals: [] }, [], null).codings).toHaveLength(1);
    // A passage that was only the model's stays in its layer.
    expect(mergeCoders([model, coding("y", 20, 24, "Bram")], "Anna", "Bram", "Anna + Bram", "Anna").find((c) => c.code === "x")?.round).toBe("r");
  });

  it("gives the other coder a copy of their own when a difference is kept, outside the model's layer", () => {
    const model = { ...coding("y", 10, 14), origin: "model" as const, round: "r" };
    const c = compare([{ projectId: "p", transcript, codings: [model, coding("x", 0, 4), coding("x", 0, 4, "Bram")] }], codes, "Anna", "Bram", "Anna");
    const kept = settle([model], c.differences[0], true, "Bram", "Anna");
    const copy = kept.find((k) => k.coder === "Bram")!;
    expect([copy.code, copy.round, copy.origin]).toEqual(["y", undefined, undefined]);
    expect(kept.find((k) => k.id === model.id)?.round).toBe("r");
    expect(undoRound("r", { codes, codings: kept, proposals: [] }, [], null).codings).toEqual([copy]);
  });
});

describe("which fragments the agreement counts", () => {
  // The interviewer asks (S1), the participant answers (S2); nobody codes the questions.
  const asked: Transcript = {
    ...transcript,
    paragraphs: [turn("a", "S1", "een twee drie vier", 0), turn("b", "S2", "vijf zes zeven acht", 10), turn("c", "S1", "negen tien elf twaalf", 20), turn("d", "S2", "dertien veertien vijftien zestien", 30)],
  };

  it("counts only the fragments of speakers either coder coded in that interview", () => {
    const c = compare([{ projectId: "p", transcript: asked, codings: [coding("x", 10, 14), coding("x", 10, 14, "Bram"), coding("y", 30, 34, "Bram")] }], codes, "Anna", "Bram", "Anna");
    expect(c.fragments).toBe(2);
    expect([c.total.both, c.total.onlyA, c.total.onlyB, c.total.neither]).toEqual([1, 0, 1, 2]);
    expect(c.total.agreement).toBeCloseTo(0.75);
    // A coder who codes a question brings the interviewer's fragments in.
    const withQuestion = compare([{ projectId: "p", transcript: asked, codings: [coding("x", 10, 14), coding("x", 10, 14, "Bram"), { ...coding("y", 0, 4, "Bram"), speaker: "S1" }] }], codes, "Anna", "Bram", "Anna");
    expect(withQuestion.fragments).toBe(4);
  });
});

it("reproduces both prevalence examples in the manual", () => {
  for (const [both, kappa] of [[45, 0.8], [5, 0.44]]) {
    const result = measures({ both, onlyA: 5, onlyB: 5, neither: 90 - both });
    expect(result.agreement).toBeCloseTo(0.9);
    expect(result.kappa).toBeCloseTo(kappa, 2);
  }
});
