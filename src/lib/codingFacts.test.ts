import { describe, expect, it } from "vitest";
import { codingFacts } from "./codingFacts";
import { modelOffered } from "./modelUse";
import type { Coding, ModelLogEntry, ProjectExtras, Study, Transcript } from "./types";

const code = (id: string, parent?: string) => ({ id, name: id, description: "", color: 0, memo: "", ...(parent ? { parent } : {}) });
const study = { id: "s", codes: [code("A"), code("B", "A")], languageModel: false } as unknown as Study;
const coding = (over: Partial<Coding>): Coding => ({ id: Math.random().toString(), code: "A", s: 0, e: 5, speaker: "S2", memo: "", createdAt: 1, ...over });
const log = (kind: ModelLogEntry["kind"], at: number, over: Partial<ModelLogEntry> = {}): ModelLogEntry => ({ id: `${kind}${at}`, at, kind, round: "r", ...over });
const transcript = {
  version: 1,
  language: "nl",
  duration: 20,
  speakers: [{ id: "S2", name: "R01" }],
  paragraphs: [0, 10].map((s, i) => ({ id: `p${i}`, speaker: "S2", start: s, end: s + 5, items: [{ k: "w", t: `Woord${i}.`, s, e: s + 5, c: 1 }] })),
} as unknown as Transcript;
const item = (id: string, extras: Partial<ProjectExtras>) => ({ id, transcript, extras: extras as ProjectExtras });

describe("coding facts", () => {
  it("says nothing when nothing is coded, also when only deleted codes are left", () => {
    expect(codingFacts(study, [item("1", {})], "Ik")).toBeNull();
    expect(codingFacts(study, [item("1", { codings: [coding({ code: "gone" })] })], "Ik")).toBeNull();
  });

  it("counts coding by hand, without a language model", () => {
    const f = codingFacts(study, [item("1", { codings: [coding({}), coding({ code: "B", s: 10, e: 15 })] }), item("2", {})], "Ik")!;
    expect(f).toMatchObject({ mains: 1, subs: 1, passages: 2, interviews: 1, coders: 1, agreement: null, model: null, offered: false });
  });

  it("compares two people, and does not count a language model as one", () => {
    const both = [coding({}), coding({ coder: "Bo" })];
    const f = codingFacts(study, [item("1", { codings: both })], "Ik")!;
    expect(f).toMatchObject({ coders: 2, passages: 1, model: null });
    expect(f.agreement).toMatchObject({ interviews: 1, agreement: 1 });
    const withModel = codingFacts(study, [item("1", { codings: [coding({}), coding({ coder: "Taalmodel", origin: "model" })], modelLog: [log("answer", 1, { model: "Sonnet" })] })], "Ik")!;
    expect(withModel).toMatchObject({ coders: 1, agreement: null, model: { names: ["Sonnet"], coder: true, accepted: 0, of: 1 } });
  });

  it("leaves out rounds that were taken away again", () => {
    const kept = [log("answer", 1, { model: "Sonnet" }), log("accepted", 2, { n: 1 }), log("rejected", 3, { n: 4 })];
    const own = coding({ s: 10, e: 15 });
    const used = codingFacts(study, [item("1", { codings: [coding({ origin: "model", round: "r" }), own], modelLog: kept })], "Ik")!;
    expect(used.model).toEqual({ names: ["Sonnet"], interviews: 1, accepted: 1, of: 2, rejected: 4, codebook: false, coder: false });
    expect(codingFacts(study, [item("1", { codings: [own], modelLog: [...kept, log("undone", 4)] })], "Ik")!.model).toBeNull();
  });

  it("knows a codebook a language model built", () => {
    const built = { ...study, codebookLog: [{ at: 5, kind: "built", model: "Opus" }] } as unknown as Study;
    expect(codingFacts(built, [item("1", { codings: [coding({})] })], "Ik")!.model).toMatchObject({ names: ["Opus"], codebook: true, interviews: 0 });
  });
});

describe("offering a language model", () => {
  const none = { codings: [coding({})], proposals: [], rounds: [], modelLog: [] };
  it("follows the study's switch, off by default", () => {
    expect(modelOffered({}, { ...none, modelLog: [log("answer", 1)] })).toBe(false);
    expect(modelOffered({ languageModel: true }, none)).toBe(true);
  });
  it("outside a study stays on offer once used", () => {
    expect(modelOffered(undefined, none)).toBe(false);
    expect(modelOffered(undefined, { ...none, codings: [coding({ origin: "model" })] })).toBe(true);
  });
});
