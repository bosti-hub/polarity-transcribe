// Numbers and sentences that end up in a thesis: which codings count, in every view alike; codes
// that are opposites stay apart; and the methods paragraph says nothing the app knows to be untrue.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { compare, counted, cooccurrence, wholePercent } from "./agreement";
import { adoptCodes, appendLog, buildFragments, codedRowsCsv, matchCode, mergeCodebook, nameTaken, parseAnswer, readAnswer } from "./coding";
import { adoptOwnCodes } from "./codingEdit";
import { codingFacts } from "./codingFacts";
import { lastBuilt } from "./codebookLog";
import { methodsText } from "./methods";
import { usedModel } from "./modelUse";
import { mergeCodebook as importCodebook } from "./qdpxImport";
import { formatDuration } from "./transcript";
import type { Code, CodebookEvent, Coding, ModelLogEntry, ProjectExtras, Round, Study, Transcript } from "./types";

const mocks = vi.hoisted(() => ({ updateStudy: vi.fn(), saveExtras: vi.fn(), putStudy: vi.fn(), studies: [] as unknown[] }));
vi.mock("./api", () => ({ api: mocks }));
vi.mock("./store", () => ({ useApp: { getState: () => mocks } }));

const code = (id: string, name = id, parent?: string): Code => ({ id, name, description: "", color: 0, memo: "", ...(parent ? { parent } : {}) });
let n = 0;
const coding = (over: Partial<Coding>): Coding => ({ id: `c${n++}`, code: "A", s: 0, e: 4, speaker: "S2", memo: "", createdAt: 1, ...over });
const log = (kind: ModelLogEntry["kind"], at: number, over: Partial<ModelLogEntry> = {}): ModelLogEntry => ({ id: `${kind}${at}`, at, kind, round: "r", ...over });
const turn = (id: string, speaker: string, start: number, words: number) => ({
  id,
  speaker,
  start,
  end: start + words,
  items: Array.from({ length: words }, (_, i) => ({ k: "w" as const, t: `w${i}`, s: start + i, e: start + i + 0.9, c: 1 })),
});
/** Ten times: a question of the interviewer (4 s), an answer (8 s), a short "Which one?" (2 s), more answer (8 s). */
const interview = {
  version: 1,
  language: "nl",
  duration: 240,
  speakers: [{ id: "S1", name: "I" }, { id: "S2", name: "R01" }],
  paragraphs: Array.from({ length: 10 }, (_, i) => [turn(`q${i}`, "S1", i * 24, 4), turn(`a${i}`, "S2", i * 24 + 4, 8), turn(`w${i}`, "S1", i * 24 + 12, 2), turn(`b${i}`, "S2", i * 24 + 14, 8)]).flat(),
} as unknown as Transcript;

describe("what counts, in every view alike", () => {
  it("does not take the interviewer for coded because a model's passage runs on over a short question", () => {
    const codes = [code("A")];
    const fragments = buildFragments(interview);
    const round = { id: "r", createdAt: 1, fragments, parts: [[1, fragments.length]], speakers: ["S2"] } as unknown as Round;
    // The model codes the first three answers whole, across "Which one?", as it is asked to.
    const answer = ["F01-F04 | A | x", "F05-F08 | A | x", "F09-F12 | A | x", "EINDE"].join("\n");
    const model = readAnswer(answer, round, codes, { codings: [], proposals: [] }).proposals.map((p) => coding({ s: p.s, e: p.e, speaker: p.speaker, coder: "Taalmodel" }));
    // The researcher coded two of those answers, part by part, and one the model did not.
    const own = [0, 1, 5].flatMap((i) => [coding({ s: i * 24 + 4, e: i * 24 + 11.9 }), coding({ s: i * 24 + 14, e: i * 24 + 21.9 })]);
    const c = compare([{ projectId: "p", transcript: interview, codings: [...own, ...model] }], codes, "ik", "Taalmodel", "ik");
    // Twenty fragments of the participant: both 4, only the researcher 2, only the model 2, neither 12.
    expect(c.fragments).toBe(20);
    expect(c.total).toMatchObject({ both: 4, onlyA: 2, onlyB: 2, neither: 12 });
    expect(c.total.kappa).toBeCloseTo((0.8 - (0.3 * 0.3 + 0.7 * 0.7)) / (1 - (0.3 * 0.3 + 0.7 * 0.7)));
    expect(c.differences.every((d) => d.fragment.speaker === "S2")).toBe(true);
  });

  it("counts one coder's overlapping passages of a code once, as with all coders together", () => {
    const list = [coding({ s: 0, e: 4 }), coding({ s: 2, e: 12 }), coding({ s: 0, e: 4, coder: "Bo" })];
    expect(counted(list, "", "ik")).toHaveLength(1);
    expect(counted(list, "ik", "ik")).toHaveLength(1);
    expect(cooccurrence([{ codings: counted(list, "ik", "ik") }], [code("A")])).toEqual([[1]]);
  });

  it("rounds a share down without losing a whole percent to floating point", () => {
    expect([29 / 50, 57 / 100, 29 / 100, 0.9996, 1, 2 / 3].map((x) => wholePercent(x))).toEqual([58, 57, 29, 99, 100, 66]);
    expect(wholePercent(0.9996, true)).toBe(99.9);
  });
});

describe("codes that are opposites", () => {
  const plus = code("p", "Vertrouwen +");
  const minus = code("m", "Vertrouwen -");
  it("stay two codes when a codebook from another program is imported", () => {
    const qda = [["g1", "Vertrouwen +"], ["g2", "Vertrouwen -"], ["g3", "<18 jaar"], ["g4", ">18 jaar"], ["g5", "+"], ["g6", "-"]].map(([guid, name]) => ({ guid, name, description: "" }));
    const got = importCodebook([], qda);
    expect(new Set(got.idFor.values()).size).toBe(6);
    expect(got.codes.map((c) => c.name).slice(0, 4)).toEqual(["Vertrouwen +", "Vertrouwen -", "<18 jaar", ">18 jaar"]);
  });
  it("are told apart in a model's answer, by hand and when an interview joins a study", () => {
    expect(matchCode("Vertrouwen –", [plus, minus])?.id).toBe("m");
    expect(matchCode("NIEUW: Vertrouwen -", [plus])).toBeNull();
    expect(nameTaken([plus], "Vertrouwen -")).toBe(false);
    expect(nameTaken([plus], "vertrouwen (+)")).toBe(true);
    expect(adoptCodes([minus], [plus], [coding({ code: "m" })], []).codings[0].code).toBe("m");
  });
  it("keeps 'Nieuw' in a name that starts with it", () => {
    expect(matchCode("“Nieuw-West”", [code("w", "Nieuw-West"), code("x", "West")])?.id).toBe("w");
    expect(matchCode("NIEUW - West", [code("x", "West")])?.id).toBe("x");
  });
});

describe("reading an answer", () => {
  it("reads a table copied as text when a reason holds a semicolon, and ranges with other dashes", () => {
    const { lines, unread } = parseAnswer("F012\tWerkdruk\tte veel; ook thuis\nF013\u2011F014 | Steun | x\nF015-016 | Steun | x\nEINDE");
    expect(unread).toEqual([]);
    expect(lines.map((l) => [l.n, l.code])).toEqual([[12, "Werkdruk"], [13, "Steun"], [14, "Steun"], [15, "Steun"], [16, "Steun"]]);
    expect(parseAnswer("F012 - F014 → Werkdruk (te veel)").lines).toEqual([]);
  });
  it("does not read a last line that was cut off in its code", () => {
    expect(parseAnswer("F01 | Steun | x\nF02 | Werk /").lines.map((l) => l.n)).toEqual([1]);
    expect(parseAnswer("F01 | Steun\nF02 | Werk").lines).toHaveLength(2);
  });
});

describe("the codebook", () => {
  it("gives a subcode that becomes a main code by a merge a name of its own", () => {
    const book = [code("s", "Stress"), code("t", "Thuis"), code("ts", "Stress", "t")];
    const next = mergeCodebook(book, ["t", "ts"], "ts", { note: "" });
    expect(next.map((c) => c.name)).toEqual(["Stress", "Stress (Thuis)"]);
  });
  it("knows a code that was renamed while its interview was out of the study", () => {
    const got = adoptCodes([code("x", "Oud")], [code("x", "Nieuwe naam")], [coding({ code: "x" })], []);
    expect(got.codes).toEqual([code("x", "Nieuwe naam")]);
    expect(got.codings[0].code).toBe("x");
  });
  it("is not built with a model any more once every code was deleted", () => {
    const events = [{ at: 1, kind: "built", model: "GPT" }, { at: 2, kind: "cleared", n: 3 }] as CodebookEvent[];
    expect(lastBuilt(events, [])).toBeNull();
    expect(lastBuilt([...events, { at: 3, kind: "undone", from: "cleared" } as CodebookEvent], [])).toEqual({ at: 1, model: "GPT" });
  });
  describe("of an interview that was coded before it came into the study", () => {
    beforeEach(() => {
      vi.clearAllMocks();
      mocks.updateStudy.mockImplementation(async (id: string, patch: object) => ({ id, ...patch }));
    });
    it("is taken into the study's, so its passages count without opening the editor", async () => {
      mocks.studies = [{ id: "s", codes: [code("a", "Stress")] }];
      const extras = { codes: [code("b", "stress"), code("d", "Steun")], codings: [coding({ code: "b" }), coding({ code: "d" })], proposals: [] } as unknown as ProjectExtras;
      const plain = { codings: [] } as unknown as ProjectExtras;
      const [first, second] = await adoptOwnCodes([{ project: { id: "p", studyId: "s" }, extras }, { project: { id: "q", studyId: "s" }, extras: plain }]);
      expect(first.codes).toEqual([]);
      expect(first.codings!.map((c) => c.code)).toEqual(["a", "d"]);
      expect(mocks.updateStudy.mock.calls[0][1].codes.map((c: Code) => c.id)).toEqual(["a", "d"]);
      expect(mocks.saveExtras).toHaveBeenCalledExactlyOnceWith("p", first);
      expect(second).toBe(plain);
    });
  });
});

describe("the methods paragraph about a language model", () => {
  const study = (over: Partial<Study> = {}) => ({ id: "s", codes: [code("A"), code("B")], languageModel: false, ...over }) as unknown as Study;
  const item = (extras: Partial<ProjectExtras>, id = "1") => ({ id, transcript: interview, extras: extras as ProjectExtras });
  const text = (s: Study, items: ReturnType<typeof item>[], lang: "nl" | "en" = "en", opinions = false) =>
    methodsText({ n: items.length, seconds: 60, checked: 1, version: "1", models: [], methods: [], pause: 3, pseudonyms: false, withAgreement: true, coding: codingFacts(s, items, "ik", opinions) }, lang).split("\n\n")[1];
  const none = /no record of a language model/;
  const own = [coding({})];

  it("never says there is no record of one when there is", () => {
    const event = (kind: string, over = {}) => ({ codebookLog: [{ at: 1, kind, ...over }] }) as unknown as Partial<Study>;
    const cases: [string, Study, ReturnType<typeof item>][] = [
      ["a round taken away again", study(), item({ codings: own, modelLog: [log("answer", 1), log("accepted", 2, { n: 1 }), log("undone", 3)] })],
      ["a package copied", study(), item({ codings: own, modelLog: [log("package", 1)] })],
      ["proposals waiting", study(), item({ codings: own, proposals: [{ id: "x", round: "r", code: "A" }] as never })],
      ["descriptions from an answer", study(event("descriptions", { model: "GPT", n: 2 })), item({ codings: own })],
      ["a fellow coder's language model", study(), item({ codings: [...own, coding({ coder: "Taalmodel" })] })],
    ];
    for (const [what, s, i] of cases) {
      expect(text(s, [i]), what).not.toMatch(none);
      expect(text(s, [i]), what).toMatch(/language model/);
    }
    expect(text(study(), [item({ codings: own })], "en", true)).toMatch(/asked for a third opinion/);
    expect(text(study(), [item({ codings: own })])).toMatch(none);
    // Deleting all codes of hand-made coding leaves a line in the log: that is not a language model.
    expect(usedModel({ modelLog: [log("cleared", 1)] } as never)).toBe(false);
    expect(text(study(), [item({ codings: own, modelLog: [log("cleared", 1, { round: undefined })] })])).toMatch(none);
  });

  it("does not count what was there before every code was deleted", () => {
    const before = [log("answer", 1, { model: "GPT", n: 9 }), log("rejected", 2, { n: 9 }), log("cleared", 3, { round: undefined })];
    const s = study({ codebookLog: [{ at: 1, kind: "built", model: "GPT" }, { at: 3, kind: "cleared", n: 4 }] } as unknown as Partial<Study>);
    const f = codingFacts(s, [item({ codings: own, modelLog: before })], "ik")!;
    expect(f.model).toBeNull();
    expect(text(s, [item({ codings: own, modelLog: before })])).toContain("none of the present codings come from it");
  });

  it("names the model that built the codebook and the one used for coding each in their own sentence", () => {
    const s = study({ codebookLog: [{ at: 1, kind: "built", model: "Claude" }] } as unknown as Partial<Study>);
    const t = text(s, [item({ codings: [coding({ origin: "model", round: "r" })], modelLog: [log("answer", 2, { model: "ChatGPT", n: 1 }), log("accepted", 3, { n: 1 })] })]);
    expect(t).toContain("A language model (Claude) drafted the codebook");
    expect(t).toContain("A language model (ChatGPT) was used in coding 1 interview");
  });

  it("does not call a second coder's codings accepted proposals once the two were merged", () => {
    const merged = [coding({ coder: "ik + Taalmodel" }), coding({ code: "B", s: 30, e: 34, coder: "ik + Taalmodel", origin: "model" })];
    for (const answer of [log("answer", 1, { n: 1, as: "coder" }), log("answer", 1, { n: 1 })]) {
      const f = codingFacts(study(), [item({ codings: merged, modelLog: [answer] })], "ik")!;
      expect(f.model).toMatchObject({ accepted: 0, of: 2, taken: 1 });
      const t = text(study(), [item({ codings: merged, modelLog: [answer] })]);
      expect(t).not.toMatch(/accepted proposal/);
      expect(t).toContain("1 of its codings was taken over when the two were merged");
    }
  });

  it("counts people's passages, not those the model coded as a separate coder", () => {
    const f = codingFacts(study(), [item({ codings: [...own, coding({ s: 30, e: 34, coder: "Taalmodel" })] }), item({ codings: [coding({ coder: "Taalmodel" })] }, "2")], "ik")!;
    expect(f).toMatchObject({ passages: 1, interviews: 1, coders: 1 });
  });

  it("keeps the count of rejected proposals when accepting and rejecting take turns", () => {
    let list = appendLog([], { kind: "answer", round: "r", model: "GPT", n: 400 }, 1);
    for (let i = 0; i < 400; i++) list = appendLog(list, { kind: i % 2 ? "rejected" : "accepted", round: "r", n: 1 }, i + 2);
    expect(list.map((e) => [e.kind, e.n])).toEqual([["answer", 400], ["accepted", 200], ["rejected", 200]]);
    expect(codingFacts(study(), [item({ codings: [coding({ origin: "model", round: "r" })], modelLog: list })], "ik")!.model).toMatchObject({ names: ["GPT"], rejected: 200 });
  });
});

describe("the methods paragraph, word for word", () => {
  const facts = { n: 1, seconds: 2700, checked: 1, version: "1", models: [], methods: [], pause: 1, pseudonyms: false, unknownModels: 0 };
  it("is grammatical for one interview", () => {
    expect(methodsText(facts, "nl")).toBe(
      "Het interview (45 min) is verwerkt met Polarity Transcribe 1, open-sourcesoftware die lokaal werkt. De ingestelde stiltedrempel van de studie is 1 seconde. De app vermeldt voor het transcript de status gecontroleerd of een volgende status.",
    );
    expect(methodsText({ ...facts, checked: 0 }, "en")).toContain("The app does not list the transcript as checked yet.");
    const coded = { mains: 1, subs: 0, passages: 2, interviews: 1, coders: 2, agreement: { interviews: 1, agreement: 0.58, kappa: 0.4 }, model: null, offered: true };
    expect(methodsText({ ...facts, coding: coded, withAgreement: true }, "nl")).toContain("Voor 1 interview dat beiden codeerden, was de overeenstemming per fragment 58%");
  });
  it("gives the length of the recordings only when some transcripts have none", () => {
    expect(methodsText({ ...facts, n: 4, manual: 1, unknownModels: 3 }, "nl")).toContain("(n = 4, samen 45 min aan opnamen)");
  });
  it("never writes sixty minutes", () => {
    expect([3570, 7170, 7199, 7200].map(formatDuration)).toEqual(["1 h 0 min", "2 h 0 min", "2 h 0 min", "2 h 0 min"]);
  });
});

// The rows' file is made from the same codings: a row per counted passage.
it("writes one row per counted passage", () => {
  const rows = counted([coding({ s: 0, e: 4 }), coding({ s: 2, e: 6 })], "ik", "ik").map((c) => ({ projectId: "p", code: c.code, participant: "R01", interview: "I", date: "", s: c.s, time: "0:00", speaker: "R01", text: "t", memo: "" }));
  expect(codedRowsCsv(rows, [code("A")], "en").trim().split("\n")).toHaveLength(2);
});
