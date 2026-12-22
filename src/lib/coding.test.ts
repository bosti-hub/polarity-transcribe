import { describe, expect, it } from "vitest";
import type { Code, Coding, Item, ModelLogEntry, Paragraph, Proposal, Round, Transcript } from "./types";
import {
  metaLine,
  answeredParts,
  earlierCodeNames,
  inProgressRound,
  isOpenRound,
  packageFingerprint,
  pasteText,
  codeLabel,
  codeTree,
  acceptProposals,
  adoptCodes,
  appendLog,
  keepRound,
  keepRounds,
  KEEP_ROUNDS,
  modelLayers,
  undoRound,
  buildFragments,
  buildPrompt,
  codedMarks,
  mergeCodebook,
  mergeCodings,
  mergeProposals,
  NEW_CODES,
  fragmentLabel,
  matchCode,
  normalizeName,
  parseAnswer,
  proposalColors,
  stampColors,
  partText,
  passageText,
  readAnswer,
  roundFor,
  splitParts,
  tidyName,
  codeColor,
  harmonizeColors,
  hueOf,
  newCode,
  nextColor,
  subColor,
  updateCode,
  restoreKeptRounds,
  isDoubt,
  reasonText,
  packageTag,
  answerTags,
  roundHasTag,
  withoutLayers,
  olderLayers,
  completeRound,
  codingStage,
  laterCodes,
  addedAt,
  sameCoding,
} from "./coding";

const words = (text: string, start: number, step = 0.4): Item[] =>
  text.split(" ").map((t, i) => ({ k: "w" as const, t, s: start + i * step, e: start + i * step + step * 0.8, c: 1 }));

function turn(id: string, speaker: string, text: string, start: number): Paragraph {
  const items = words(text, start);
  const last = items[items.length - 1] as { e: number };
  return { id, speaker, start, end: last.e, items };
}

const transcript: Transcript = {
  version: 1,
  language: "nl",
  duration: 120,
  speakers: [
    { id: "S1", name: "Interviewer" },
    { id: "S2", name: "P03" },
  ],
  paragraphs: [
    turn("p1", "S1", "Hoe voel je je daarbij?", 0),
    turn("p2", "S2", "Ik word boos en voel me machteloos.", 3),
    turn("p3", "S1", "En je collega's?", 8),
    turn("p4", "S2", "Die schuiven alles op mij af.", 11),
  ],
};

const code = (id: string, name: string, color = 0): Code => ({ id, name, description: "", color, memo: "" });
const codes = [code("emo", "Emotionele last"), code("taak", "Taken afgeschoven", 1)];

function roundOf(t: Transcript, speakers = ["S2"], minutes: number | null = null): Round {
  const fragments = buildFragments(t);
  return roundFor(fragments, splitParts(fragments, minutes), speakers, []).round;
}

describe("fragments", () => {
  it("numbers every turn and keeps its time and speaker", () => {
    const f = buildFragments(transcript);
    expect(f.map((x) => x.n)).toEqual([1, 2, 3, 4]);
    expect(f[1]).toMatchObject({ speaker: "S2", text: "Ik word boos en voel me machteloos.", s: 3 });
    expect(f[1].e).toBeCloseTo(3 + 6 * 0.4 + 0.32);
  });

  it("cuts a long turn at sentence ends into pieces of one to three sentences", () => {
    const sentence = "dit is een zin van precies tien woorden lang hier.";
    const long = Array.from({ length: 15 }, () => sentence).join(" ");
    const f = buildFragments({ ...transcript, paragraphs: [turn("p", "S2", long, 0)] });
    expect(f.every((x) => x.text.endsWith("hier."))).toBe(true);
    expect(f.map((x) => x.text.split(" ").length)).toEqual([30, 30, 30, 30, 30]);
    // Pieces follow each other in time.
    expect(f[1].s).toBeGreaterThan(f[0].e);
  });

  it("keeps a turn of up to forty words whole", () => {
    const turn40 = Array.from({ length: 4 }, () => "dit is een zin van precies tien woorden lang hier.").join(" ");
    expect(buildFragments({ ...transcript, paragraphs: [turn("p", "S2", turn40, 0)] }).length).toBe(1);
  });

  it("cuts a long sentence at a comma, and a turn without any after 60 words", () => {
    const clauses = Array.from({ length: 9 }, (_, i) => `en toen ging ik naar de winkel nummer ${i},`).join(" ");
    const f = buildFragments({ ...transcript, paragraphs: [turn("p", "S2", clauses, 0)] });
    expect(f.length).toBeGreaterThan(1);
    expect(f.slice(0, -1).every((x) => x.text.endsWith(","))).toBe(true);
    const long = Array.from({ length: 300 }, (_, i) => `woord${i}`).join(" ");
    const g = buildFragments({ ...transcript, paragraphs: [turn("p", "S2", long, 0)] });
    expect(g.map((x) => x.text.split(" ").length)).toEqual([60, 60, 60, 60, 60]);
  });

  it("labels numbers as wide as the highest", () => {
    expect(fragmentLabel(7, 81)).toBe("F07");
    expect(fragmentLabel(7, 312)).toBe("F007");
    expect(fragmentLabel(7, 5)).toBe("F07");
  });
});

describe("parts", () => {
  // A turn every 30 seconds for 40 minutes.
  const many: Transcript = {
    ...transcript,
    paragraphs: Array.from({ length: 80 }, (_, i) => turn(`p${i}`, i % 2 ? "S2" : "S1", "een paar woorden hier", i * 30)),
  };
  const fragments = buildFragments(many);

  it("cuts into parts of about fifteen minutes", () => {
    const parts = splitParts(fragments, 15);
    expect(parts).toEqual([
      [1, 30],
      [31, 60],
      [61, 80],
    ]);
  });

  it("joins a short last part to the one before", () => {
    const parts = splitParts(fragments.slice(0, 64), 15);
    expect(parts).toEqual([
      [1, 30],
      [31, 64],
    ]);
  });

  it("sends the whole transcript as one part when asked", () => {
    expect(splitParts(fragments, null)).toEqual([[1, 80]]);
  });

  it("writes a part with a header and one numbered line per fragment", () => {
    const parts = splitParts(fragments, 15);
    const text = partText(fragments, parts[1], 1, 3, (id) => (id === "S1" ? "Interviewer" : "P03"), "nl");
    const lines = text.trim().split("\n");
    expect(lines[0]).toBe("Transcript (gepseudonimiseerd)");
    expect(lines[1]).toBe("Deel 2 van 3: fragmenten F31 tot en met F60 (15:00 tot 29:31)");
    expect(lines[3]).toBe("F31 [15:00] Interviewer: een paar woorden hier");
    expect(lines.length).toBe(3 + 30);
  });
});

describe("prompt", () => {
  it("names who to code, lists the codebook and shows the answer format with a real code", () => {
    const p = buildPrompt({ lang: "nl", codes: [{ ...codes[0], description: "boosheid, stress" }, codes[1]], coded: ["P03"], others: ["Interviewer"], context: "", parts: 1 });
    expect(p).toContain("aan de uitspraken van P03. Codeer geen uitspraken van Interviewer.");
    expect(p).toContain("Emotionele last – boosheid, stress");
    expect(p).toContain("Taken afgeschoven – (geen beschrijving)");
    expect(p).toContain("F012 | Emotionele last | reden in hoogstens 12 woorden");
    expect(p).toContain("Sluit af met de regel: EINDE");
    expect(p).not.toContain("delen");
    // The instructions stay short. (Under 2,000 characters was the aim for chats that limit a typed
    // message; a real codebook of 20 to 30 codes goes well over that anyway, and the package is
    // pasted whole. See DEVLOG, 10 December 2026.)
    expect(p.length).toBeLessThan(2500);
  });

  it("mentions the parts and the research question when there are any", () => {
    const p = buildPrompt({ lang: "nl", codes, coded: ["P03", "P04"], others: [], context: "Hoe ervaren case managers   werkdruk?", parts: 3 });
    expect(p).toContain("Over het onderzoek: Hoe ervaren case managers werkdruk?");
    expect(p).toContain("Het transcript komt in 3 delen.");
    expect(p).toContain("uitspraken van P03 en P04.");
  });

  it("asks for open coding without a codebook", () => {
    const p = buildPrompt({ lang: "en", codes: [], coded: ["P03"], others: ["Interviewer"], context: "", parts: 1 });
    expect(p).toContain("propose codes for what P03 says (open, inductive coding)");
    expect(p).toContain("F012 | code name | reason");
    expect(p).not.toContain("Codebook");
    expect(p).not.toContain("main code");
  });

  it("asks for main codes in open coding when the researcher wants them", () => {
    const p = buildPrompt({ lang: "nl", codes: [], coded: ["P03"], others: [], context: "", parts: 1, groups: true });
    expect(p).toContain("3 tot 7 hoofdcodes");
    expect(p).toContain("F012 | hoofdcode / subcode | reden");
    expect(p).toContain("5. Twijfel je of een code past, begin de reden dan met Twijfel:");
    expect(p).not.toContain("hoogstens 12 verschillende");
  });

  it("keeps a bar in a code name from breaking the answer format", () => {
    const p = buildPrompt({ lang: "nl", codes: [code("x", "Werk | privé")], coded: ["P03"], others: [], context: "", parts: 1 });
    expect(p).toContain("F012 | Werk / privé | reden");
  });
});

describe("reading the answer", () => {
  it("does not read the package's own example line when a whole chat is pasted back", () => {
    const prompt = buildPrompt({ lang: "nl", codes, coded: ["P03"], others: ["Interviewer"], context: "", parts: 1 });
    expect(prompt).toContain("F012 | ");
    const r = parseAnswer(`${prompt}\n\n\`\`\`\nF02 | Emotionele last | boos\nEINDE\n\`\`\``);
    expect(r.lines.map((l) => [l.n, l.code])).toEqual([[2, "Emotionele last"]]);
    const en = buildPrompt({ lang: "en", codes, coded: ["P03"], others: [], context: "", parts: 1 });
    expect(parseAnswer(en).lines).toEqual([]);
  });

  it("reads no line with a range that runs backwards or is too long, rather than its first fragment only", () => {
    const r = parseAnswer("F010-F050 | Werkdruk | lang\nF020-F015 | Werkdruk | omgekeerd\nF02-F04 | Werkdruk | goed");
    expect(r.lines.map((l) => l.n)).toEqual([2, 3, 4]);
    expect(r.unread).toEqual(["F010-F050 | Werkdruk | lang", "F020-F015 | Werkdruk | omgekeerd"]);
  });

  it("reads the format asked for, inside a code block", () => {
    const r = parseAnswer("```\nF02 | Emotionele last | boos en machteloos\nF04 | Taken afgeschoven | collega's schuiven werk af\nEINDE\n```");
    expect(r.lines.map((l) => [l.n, l.code, l.reason])).toEqual([
      [2, "Emotionele last", "boos en machteloos"],
      [4, "Taken afgeschoven", "collega's schuiven werk af"],
    ]);
    expect(r.unread).toEqual([]);
    expect(r.ended).toBe(true);
  });

  it("reads a markdown table, bullets, semicolons and several fragments in one line", () => {
    const text = [
      "Hier zijn de codes:",
      "| Fragment | Code | Reden |",
      "|---|---|---|",
      "| F2 | EMOTIONELE LAST | boos |",
      "- F04; Taken afgeschoven; werk afgeschoven",
      "F02, F04 | NIEUW: Machteloosheid | terugkerend gevoel",
      "F2–F4 | Emotionele last | hele passage",
    ].join("\n");
    const r = parseAnswer(text);
    expect(r.lines.map((l) => [l.n, l.code])).toEqual([
      [2, "EMOTIONELE LAST"],
      [4, "Taken afgeschoven"],
      [2, "NIEUW: Machteloosheid"],
      [4, "NIEUW: Machteloosheid"],
      [2, "Emotionele last"],
      [3, "Emotionele last"],
      [4, "Emotionele last"],
    ]);
    expect(r.unread).toEqual(["Hier zijn de codes:", "| Fragment | Code | Reden |"]);
    expect(r.ended).toBe(false);
  });

  it("matches code names loosely", () => {
    expect(matchCode("EMOTIONELE LAST", codes)?.id).toBe("emo");
    expect(matchCode("emotionele-last", codes)?.id).toBe("emo");
    expect(matchCode("Emotionele last (EMO)", codes)?.id).toBe("emo");
    expect(matchCode("Émotionele last", codes)?.id).toBe("emo");
    expect(matchCode("Last", codes)).toBeNull();
    expect(matchCode("Emotionele last [EMO]", codes)?.id).toBe("emo");
    // A name that only starts like a code is a new code, not that code.
    expect(matchCode("Emotionele", codes)).toBeNull();
    expect(matchCode("Emotionele last thuis", codes)).toBeNull();
    expect(matchCode("Taken", codes)).toBeNull();
    expect(tidyName("NIEUW: CLIENTBELANG")).toBe("Clientbelang");
    expect(tidyName("NIEUW:dubbele_binding")).toBe("dubbele binding");
  });

  it("checks fragments and codes against the round, and finds new codes", () => {
    const round = roundOf(transcript);
    const answer = [
      "F02 | Emotionele last | boos",
      "F02 | emotionele last | dubbel, wordt overgeslagen",
      "F01 | Emotionele last | de vraag van de interviewer",
      "F09 | Taken afgeschoven | bestaat niet",
      "F04 | NIEUW: Machteloosheid | voelt zich machteloos",
      "F04 | Taken afgeschoven | schuiven af",
      "EINDE",
    ].join("\n");
    const r = readAnswer(answer, round, codes, { codings: [], proposals: [] });
    expect(r.proposals.map((p) => [p.n, p.code, p.newCode ?? ""])).toEqual([
      [2, "emo", ""],
      [4, "", "Machteloosheid"],
      [4, "taak", ""],
    ]);
    expect(r.proposals[0]).toMatchObject({ s: 3, speaker: "S2", reason: "boos", round: round.id });
    expect(r.problems.map((p) => p.kind)).toEqual(["notCoded", "unknownFragment"]);
    expect(r.newCodes).toEqual([{ name: "Machteloosheid", count: 1 }]);
    expect(r.covered).toEqual([true]);
    expect(r.ended).toBe(true);
  });

  it("skips what is already proposed or coded", () => {
    const round = roundOf(transcript);
    const first = readAnswer("F02 | Emotionele last | boos", round, codes, { codings: [], proposals: [] });
    const again = readAnswer("F02 | Emotionele last | boos\nF04 | Taken afgeschoven | x", round, codes, { codings: [], proposals: first.proposals });
    expect(again.known).toBe(1);
    expect(again.proposals.map((p) => p.n)).toEqual([4]);
    const coded = [{ id: "c", code: "taak", s: 11, e: 13, speaker: "S2", memo: "", createdAt: 0 }];
    const third = readAnswer("F04 | Taken afgeschoven | x", round, codes, { codings: coded, proposals: [] });
    expect(third.known).toBe(1);
    expect(third.proposals).toEqual([]);
    // Coded in this round's own layer: read before as well.
    const own = readAnswer("F04 | Taken afgeschoven | x", round, codes, { codings: [{ ...coded[0], round: round.id }], proposals: [] });
    expect(own.known).toBe(1);
  });

  it("does not lean on another model round's layer: each round's layer is whole", () => {
    const round = roundOf(transcript);
    // The same code on the same passage in an older model round, and as the researcher's own.
    const older = [{ id: "c", code: "taak", s: 11, e: 13, speaker: "S2", memo: "", createdAt: 0, origin: "model" as const, round: "older" }];
    const r = readAnswer("F04 | Taken afgeschoven | x", round, codes, { codings: older, proposals: [] });
    expect(r.known).toBe(0);
    expect(r.proposals.map((p) => [p.n, p.code])).toEqual([[4, "taak"]]);
    // Accepted, it becomes a coding in this round's layer next to the older one.
    const next = acceptProposals(new Set([r.proposals[0].id]), { codes, codings: older, proposals: r.proposals });
    expect(next.codings.map((c) => c.round)).toEqual(["older", round.id]);
    // Without the older layer, this round still codes the passage.
    expect(withoutLayers({ codings: next.codings, proposals: [] }, ["older"]).codings.map((c) => [c.code, c.round])).toEqual([["taak", round.id]]);
  });

  it("joins one code on fragments that follow each other into one passage", () => {
    const sentence = "dit is een zin van precies tien woorden lang hier.";
    const long = Array.from({ length: 12 }, () => sentence).join(" ");
    const t: Transcript = { ...transcript, paragraphs: [turn("p", "S2", long, 0), turn("q", "S1", "En toen?", 60)] };
    const round = roundOf(t);
    expect(round.fragments.length).toBe(5);
    const r = readAnswer("F01 | Emotionele last | a\nF02 | Emotionele last | b\nF02 | Taken afgeschoven | c\nF04 | Emotionele last | d", round, codes, { codings: [], proposals: [] });
    expect(r.proposals.map((p) => [p.n, p.code, p.reason])).toEqual([
      [1, "emo", "a; b"],
      [2, "taak", "c"],
      [4, "emo", "d"],
    ]);
    expect(r.proposals[0].e).toBeCloseTo(round.fragments[1].e);
    // Read again: the joined passage counts as known.
    const again = readAnswer("F02 | Emotionele last | b", round, codes, { codings: [], proposals: r.proposals });
    expect(again.proposals).toEqual([]);
  });

  it("reads a range over a short question of the interviewer as one passage, without problems", () => {
    const round = roundOf(transcript);
    const r = readAnswer("```\nF02-F04 | Emotionele last | boos en alleen\nEINDE\n```", round, codes, { codings: [], proposals: [] });
    expect(r.problems).toEqual([]);
    expect(r.proposals.map((p) => [p.n, p.code, p.s, p.speaker])).toEqual([[2, "emo", 3, "S2"]]);
    expect(r.proposals[0].e).toBeCloseTo(round.fragments[3].e);
    // Two lines with the same code around the question are one passage too.
    const two = readAnswer("F02 | Emotionele last | a\nF04 | Emotionele last | b", round, codes, { codings: [], proposals: [] });
    expect(two.proposals.map((p) => [p.n, p.reason])).toEqual([[2, "a; b"]]);
    // With both speakers coded: one passage per speaker.
    const both = readAnswer("F01-F04 | Emotionele last | x", roundOf(transcript, ["S1", "S2"]), codes, { codings: [], proposals: [] });
    expect(both.proposals.map((p) => [p.n, p.speaker])).toEqual([
      [1, "S1"],
      [2, "S2"],
    ]);
  });

  it("still reports a line that only names the interviewer, once", () => {
    const round = roundOf(transcript);
    const r = readAnswer("F01 | Emotionele last | vraag\nF01-F01 | Emotionele last | vraag\nF03, F03 | Emotionele last | x", round, codes, { codings: [], proposals: [] });
    expect(r.problems.map((p) => [p.kind, p.line])).toEqual([
      ["notCoded", "F01 | Emotionele last | vraag"],
      ["notCoded", "F01-F01 | Emotionele last | vraag"],
      ["notCoded", "F03, F03 | Emotionele last | x"],
    ]);
  });

  it("does not join over a fragment of the same speaker that the model left out", () => {
    const t: Transcript = {
      ...transcript,
      paragraphs: [...transcript.paragraphs, turn("p5", "S1", "Ja?", 15), turn("p6", "S2", "En dat maakt me moe.", 17)],
    };
    const round = roundOf(t);
    const r = readAnswer("F02 | Emotionele last | a\nF06 | Emotionele last | b", round, codes, { codings: [], proposals: [] });
    expect(r.proposals.map((p) => p.n)).toEqual([2, 6]);
  });

  it("puts a reference on each part and reads it back from the answer", () => {
    const round = roundOf(transcript);
    const tag = packageTag(round.id, 1);
    expect(tag).toMatch(/^PT-[0-9A-F]{4}-2$/);
    const text = partText(buildFragments(transcript), [1, 4], 1, 2, (id) => id, "nl", undefined, tag);
    expect(text.split("\n")[2]).toBe(`Kenmerk: ${tag}`);
    const answer = `\`\`\`\nKenmerk: ${tag.toLowerCase()}\nF02 | Emotionele last | boos\nEINDE\n\`\`\``;
    expect(answerTags(answer)).toEqual([{ round: round.id.slice(0, 4), part: 1 }]);
    expect(roundHasTag(round, answerTags(answer)[0])).toBe(true);
    expect(roundHasTag({ id: "ffff0000-0000" }, answerTags(answer)[0])).toBe(round.id.startsWith("ffff"));
    // The reference line is not an unread line.
    expect(readAnswer(answer, round, codes, { codings: [], proposals: [] }).problems).toEqual([]);
    expect(answerTags("F02 | Emotionele last | boos")).toEqual([]);
    const p = buildPrompt({ lang: "nl", codes, coded: ["P03"], others: [], context: "", parts: 2, tagged: true });
    expect(p).toContain("het kenmerk dat boven het transcript staat");
    expect(buildPrompt({ lang: "nl", codes, coded: ["P03"], others: [], context: "", parts: 2 })).not.toContain("kenmerk");
  });

  it("tells which parts the answer covers", () => {
    const many: Transcript = { ...transcript, paragraphs: Array.from({ length: 80 }, (_, i) => turn(`p${i}`, "S2", "woorden", i * 30)) };
    const round = roundOf(many, ["S2"], 15);
    const r = readAnswer("F05 | Emotionele last | x\nF70 | Emotionele last | y", round, codes, { codings: [], proposals: [] });
    expect(r.covered).toEqual([true, false, true]);
  });

  it("reads the answers models gave in the December 2026 test", () => {
    // A small local model ignored the code block and END but kept the line format.
    const small = "F01 | TAAK | Afdelingshoofd schuift verantwoordelijkheid op P03 af.\nF03 | EMO | P03 voelt zich geïrriteerd.";
    expect(parseAnswer(small).lines.map((l) => [l.n, l.code])).toEqual([
      [1, "TAAK"],
      [3, "EMO"],
    ]);
    const large = "```\nF64 | NIEUW:CLIENTBELANG | cliënt lijdt onder het niet uitgevoerde werk\nEINDE\n```";
    expect(parseAnswer(large).lines[0]).toMatchObject({ n: 64, code: "NIEUW:CLIENTBELANG" });
  });
});

describe("accepting proposals", () => {
  it("turns proposals into codings and a new code into one code", () => {
    const round = roundOf({ ...transcript, paragraphs: [...transcript.paragraphs, turn("p5", "S2", "Ik kan het niet loslaten.", 20)] });
    const r = readAnswer("F02 | NIEUW: Machteloosheid | a\nF05 | Nieuw: machteloosheid | b\nF04 | Taken afgeschoven | c", round, codes, { codings: [], proposals: [] });
    const all = new Set(r.proposals.map((p) => p.id));
    const next = acceptProposals(all, { codes, codings: [], proposals: r.proposals });
    expect(next.codes.map((c) => c.name)).toEqual(["Emotionele last", "Taken afgeschoven", "Machteloosheid"]);
    const made = next.codes[2];
    expect(made.color).toBe(nextColor(codes));
    expect(next.codings.map((c) => [c.code, c.s, c.memo, c.origin])).toEqual([
      [made.id, 3, "a", "model"],
      ["taak", 11, "c", "model"],
      [made.id, 20, "b", "model"],
    ]);
    expect(next.proposals).toEqual([]);
  });

  it("keeps the others waiting, pointing at a code made meanwhile", () => {
    // Two passages apart (F04 between them is left out), so they stay two proposals.
    const round = roundOf({ ...transcript, paragraphs: [...transcript.paragraphs, turn("p5", "S1", "Ja?", 15), turn("p6", "S2", "En dat maakt me moe.", 17)] });
    const r = readAnswer("F02 | NIEUW: Machteloosheid | a\nF06 | NIEUW: Machteloosheid | b", round, codes, { codings: [], proposals: [] });
    const next = acceptProposals(new Set([r.proposals[0].id]), { codes, codings: [], proposals: r.proposals });
    expect(next.codings.length).toBe(1);
    expect(next.proposals.length).toBe(1);
    expect(next.proposals[0].code).toBe(next.codes[2].id);
    expect(next.proposals[0].newCode).toBeUndefined();
  });

  it("gives each new code the colour its proposals were shown in, whatever is accepted first", () => {
    const round = roundOf(transcript);
    const read = readAnswer("F02 | NIEUW: Machteloosheid | a\nF04 | NIEUW: Schuldgevoel | b", round, codes, { codings: [], proposals: [] });
    const r = { proposals: stampColors(codes, [], read.proposals) };
    const shown = proposalColors(codes, r.proposals);
    // Two new main codes: families far from the codebook's two (blue and teal) and from each other (red, ochre).
    expect([...shown.values()]).toEqual([6, 8]);
    // Accept the later one first: it still gets the colour it was shown in.
    const later = r.proposals.find((p) => p.newCode === "Schuldgevoel")!;
    const next = acceptProposals(new Set([later.id]), { codes, codings: [], proposals: r.proposals });
    expect(next.codes.find((c) => c.name === "Schuldgevoel")?.color).toBe(shown.get(normalizeName("Schuldgevoel")));
    // And the one still waiting keeps its colour too.
    expect(proposalColors(next.codes, next.proposals).get(normalizeName("Machteloosheid"))).toBe(shown.get(normalizeName("Machteloosheid")));
  });

  it("makes a missing main code for a Main / Sub proposal, in its own colour, and says which round made what", () => {
    const p1 = { id: "p1", round: "r1", n: 2, code: "", newCode: "Werkdruk / Tijdgebrek", reason: "", s: 3, e: 5, speaker: "S2" };
    const p2 = { id: "p2", round: "r1", n: 4, code: "", newCode: "Werkdruk / Administratie", reason: "", s: 11, e: 13, speaker: "S2" };
    const shown = proposalColors(codes, [p1, p2]);
    expect(shown.size).toBe(3); // the main code and both subcodes
    const next = acceptProposals(new Set(["p1", "p2"]), { codes, codings: [], proposals: [p1, p2] });
    const main = next.codes.find((c) => c.name === "Werkdruk")!;
    expect(main.parent).toBeUndefined();
    expect(main.color).toBe(shown.get(normalizeName("Werkdruk")));
    expect(next.codes.filter((c) => c.parent === main.id).map((c) => c.name)).toEqual(["Tijdgebrek", "Administratie"]);
    expect(next.created.map((c) => c.round)).toEqual(["r1", "r1", "r1"]);
    expect(next.codings.every((c) => c.round === "r1")).toBe(true);
  });

  it("tidies a model's Main/Sub name", () => {
    expect(tidyName("NIEUW: Werkdruk/Tijdgebrek ")).toBe("Werkdruk / Tijdgebrek");
  });

  it("does not code the same passage with the same code twice", () => {
    const coded = [{ id: "c", code: "emo", s: 3, e: 5.7, speaker: "S2", memo: "", createdAt: 0 }];
    const p = { id: "p", round: "r", n: 2, code: "emo", reason: "", s: 3, e: 5.7, speaker: "S2" };
    expect(acceptProposals(new Set(["p"]), { codes, codings: coded, proposals: [p] }).codings.length).toBe(1);
    // In the same round's layer: once as well. In another round's layer: each layer has its own.
    expect(acceptProposals(new Set(["p"]), { codes, codings: [{ ...coded[0], round: "r" }], proposals: [p] }).codings.length).toBe(1);
    expect(acceptProposals(new Set(["p"]), { codes, codings: [{ ...coded[0], round: "q" }], proposals: [p] }).codings.length).toBe(2);
  });
});

describe("subcodes", () => {
  const book: Code[] = [
    { id: "e", name: "Emoties", description: "", color: 0, memo: "" },
    { id: "w", name: "Werk", description: "", color: 1, memo: "" },
    { id: "b", name: "Boosheid", description: "Boos zijn", color: 2, memo: "", parent: "e" },
    { id: "d", name: "Druk", description: "", color: 3, memo: "", parent: "w" },
  ];

  it("lists each main code with its subcodes under it", () => {
    expect(codeTree(book).map(({ code, sub }) => `${sub ? "  " : ""}${code.name}`)).toEqual(["Emoties", "  Boosheid", "Werk", "  Druk"]);
    expect(codeLabel(book[2], book)).toBe("Emoties / Boosheid");
  });

  it("names subcodes with their main code in the prompt, and reads either name back", () => {
    const p = buildPrompt({ lang: "nl", codes: book, coded: ["P03"], others: [], context: "", parts: 1 });
    expect(p).toContain("Emoties – (geen beschrijving)\nEmoties / Boosheid – Boos zijn\nWerk – (geen beschrijving)\nWerk / Druk");
    expect(matchCode("Emoties / Boosheid", book)?.id).toBe("b");
    expect(matchCode("boosheid", book)?.id).toBe("b");
    expect(matchCode("Emoties", book)?.id).toBe("e");
    expect(matchCode("Werk/Druk", book)?.id).toBe("d");
    // Explicit NEW: proposals with a parent prefix must NOT collapse into the parent code.
    expect(matchCode("NEW: Emoties / Schaamte", book)).toBeNull();
    expect(matchCode("NIEUW: Emoties bij werk", book)).toBeNull();
  });

  it("creates real subcodes when accepting NEW: Parent / Child proposals and scopes overlap check per coder", () => {
    const prop = { id: "p1", round: "r", n: 1, code: "", newCode: "Emoties / Schaamte", reason: "schaamte", s: 3, e: 5, speaker: "S2" };
    const colleague = { id: "c0", code: "b", s: 3, e: 5, speaker: "S2", memo: "", createdAt: 0, coder: "Bram" };
    const prop2 = { id: "p2", round: "r", n: 1, code: "b", reason: "boos", s: 3, e: 5, speaker: "S2" };
    const next = acceptProposals(new Set(["p1", "p2"]), { codes: book, codings: [colleague], proposals: [prop, prop2] }, "Anna");
    const created = next.codes.find((c) => c.name === "Schaamte");
    expect(created?.parent).toBe("e");
    // Anna's coding for "b" is added alongside Bram's coding on the same passage.
    expect(next.codings.filter((c) => c.code === "b")).toHaveLength(2);
    expect(next.codings.find((c) => c.code === created?.id)?.coder).toBe("Anna");
  });

  it("remaps subcode parents when adopting an interview's codes into a study", () => {
    const own: Code[] = [
      { id: "om", name: "Emoties", description: "", color: 0, memo: "" },
      { id: "os", name: "Schaamte", description: "", color: 1, memo: "", parent: "om" },
    ];
    const r = adoptCodes(own, book, [{ id: "c1", code: "os", s: 1, e: 2, speaker: "S2", memo: "", createdAt: 0 }], []);
    const adopted = r.codes.find((c) => c.name === "Schaamte");
    expect(adopted?.parent).toBe("e");
    expect(r.codings[0].code).toBe("os");
  });
});

describe("rounds and passages", () => {
  it("reuses the last round when the fragments are the same", () => {
    const fragments = buildFragments(transcript);
    const parts = splitParts(fragments, null);
    const first = roundFor(fragments, parts, ["S2"], []);
    expect(first.isNew).toBe(true);
    expect(roundFor(fragments, parts, ["S2"], [first.round]).isNew).toBe(false);
    expect(roundFor(fragments, parts, ["S1", "S2"], [first.round]).isNew).toBe(true);
    // Coding openly despite a codebook is a round of its own, and remembered as such.
    const fresh = roundFor(fragments, parts, ["S2"], [first.round], { fresh: true });
    expect(fresh.isNew).toBe(true);
    expect(fresh.round.fresh).toBe(true);
    expect(roundFor(fragments, parts, ["S2"], [first.round, fresh.round], { fresh: true }).isNew).toBe(false);
  });

  it("keeps an older round while its layer or proposals are still there", () => {
    const round = (id: string): Round => ({ id, createdAt: 0, fragments: [], parts: [], speakers: [], createdCodes: [`code-${id}`] });
    const rounds = ["r1", "r2", "r3", "r4", "r5"].map(round);
    expect(KEEP_ROUNDS).toBe(3);
    expect(keepRounds(rounds, [], []).map((r) => r.id)).toEqual(["r3", "r4", "r5"]);
    const kept = keepRounds(rounds, [{ round: "r1" }, { round: undefined }], [{ round: "r2" }]);
    expect(kept.map((r) => r.id)).toEqual(["r1", "r2", "r3", "r4", "r5"]);
    // Undoing the old layer still finds the codes it made.
    expect(kept[0].createdCodes).toEqual(["code-r1"]);
  });

  it("finds the words of a passage by time", () => {
    expect(passageText(transcript, 3, 5.7)).toBe("Ik word boos en voel me machteloos.");
    expect(passageText(transcript, 3.9, 4.8)).toBe("boos en voel");
  });

  it("takes an interview's own codes into its study's codebook", () => {
    const own = [code("own1", "emotionele last"), code("own2", "Steun", 0)];
    const codings = [
      { id: "a", code: "own1", s: 1, e: 2, speaker: "S2", memo: "", createdAt: 0 },
      { id: "b", code: "own2", s: 3, e: 4, speaker: "S2", memo: "", createdAt: 0 },
    ];
    const r = adoptCodes(own, codes, codings, []);
    expect(r.codes.map((c) => c.name)).toEqual(["Emotionele last", "Taken afgeschoven", "Steun"]);
    expect(r.codes[2].color).toBe(nextColor(codes));
    expect(r.codings.map((c) => c.code)).toEqual(["emo", "own2"]);
  });
});

describe("the language model's layer and log", () => {
  const book: Code[] = [
    { id: "own", name: "Eigen", description: "", color: 0, memo: "" },
    { id: "m1", name: "Werkdruk", description: "", color: 1, memo: "" },
    { id: "m2", name: "Tijdgebrek", description: "", color: 2, memo: "", parent: "m1" },
    { id: "m3", name: "Schuld", description: "", color: 3, memo: "" },
  ];
  const coding = (id: string, code: string, round?: string) => ({ id, code, s: 1, e: 2, speaker: "S2", memo: "", createdAt: 5, ...(round ? { round, origin: "model" as const } : {}) });
  const codings = [coding("a", "m2", "r1"), coding("b", "m3", "r1"), coding("c", "own"), coding("d", "m3", "r2")];

  it("groups the codings still in the layer per round", () => {
    expect(modelLayers(codings).map((l) => [l.round, l.codings.map((c) => c.id)])).toEqual([
      ["r1", ["a", "b"]],
      ["r2", ["d"]],
    ]);
  });

  it("keeps a round as own coding: it leaves the layer but stays marked as from a model", () => {
    const kept = keepRound("r1", codings);
    expect(kept.find((c) => c.id === "a")).toMatchObject({ origin: "model" });
    expect(kept.find((c) => c.id === "a")?.round).toBeUndefined();
    expect(modelLayers(kept).map((l) => l.round)).toEqual(["r2"]);
  });

  it("undoes a round: its codings, waiting proposals and the codes only it used", () => {
    const waiting = { id: "p", round: "r1", n: 1, code: "m3", reason: "", s: 1, e: 2, speaker: "S2" };
    const r = undoRound("r1", { codes: book, codings, proposals: [waiting] }, ["m1", "m2", "m3"], new Set());
    expect(r.codings.map((c) => c.id)).toEqual(["c", "d"]);
    expect(r.proposals).toEqual([]);
    // m3 is still used by round r2; m1 and m2 are not used any more.
    expect(r.codes.map((c) => c.id)).toEqual(["own", "m3"]);
    expect([r.removed, r.withdrawn, r.codesRemoved]).toEqual([2, 1, 2]);
  });

  it("inside a study, keeps the codes the other interviews use", () => {
    const r = undoRound("r1", { codes: book, codings, proposals: [] }, ["m1", "m2"], new Set(["m2"]));
    // m2 stays, and so does its main code m1.
    expect(r.codes.map((c) => c.id)).toEqual(["own", "m1", "m2", "m3"]);
    expect(undoRound("r1", { codes: book, codings, proposals: [] }, ["m1", "m2"], new Set(["m3"])).codes.map((c) => c.id)).toEqual(["own", "m3"]);
    // The other interviews could not be read: nothing is removed from the codebook.
    expect(undoRound("r1", { codes: book, codings, proposals: [] }, ["m1", "m2"], null).codes).toBe(book);
  });

  it("keeps a code the round made once it has a description or a memo (it is in the codebook now)", () => {
    const described = book.map((c) => (c.id === "m2" ? { ...c, description: "Wat iemand doet om te stoppen." } : c.id === "m1" ? { ...c, memo: "uit de bouw" } : c));
    const r = undoRound("r1", { codes: described, codings, proposals: [] }, ["m1", "m2"], new Set());
    expect(r.codes.map((c) => c.id)).toEqual(["own", "m1", "m2", "m3"]);
    expect(r.codesRemoved).toBe(0);
  });

  it("keeps a main code that a code it does not remove still hangs under", () => {
    const withOwnSub = [...book, { id: "s", name: "Eigen sub", description: "", color: 4, memo: "", parent: "m1" }];
    const r = undoRound("r1", { codes: withOwnSub, codings, proposals: [] }, ["m1", "m2"], new Set());
    expect(r.codes.map((c) => c.id)).toEqual(["own", "m1", "m3", "s"]);
  });

  it("adds one-by-one decisions to the last line, and logs an unchanged package once", () => {
    let log = appendLog([], { kind: "package", round: "r1", text: "pakket" }, 1);
    log = appendLog(log, { kind: "package", round: "r1", text: "pakket" }, 2);
    log = appendLog(log, { kind: "accepted", round: "r1", n: 1 }, 3);
    log = appendLog(log, { kind: "accepted", round: "r1", n: 1 }, 4);
    log = appendLog(log, { kind: "rejected", round: "r1", n: 2 }, 5);
    expect(log.map((e) => [e.kind, e.n ?? null, e.at])).toEqual([
      ["package", null, 1],
      ["accepted", 2, 4],
      ["rejected", 2, 5],
    ]);
  });
});

describe("code colours", () => {
  const main = (id: string, color: number): Code => ({ id, name: id, description: "", color, memo: "" });

  it("gives main codes hues far apart, and repeats them only when every hue is used", () => {
    const book: Code[] = [];
    for (let i = 0; i < 10; i++) book.push(main(`m${i}`, nextColor(book)));
    expect(new Set(book.map((c) => hueOf(c.color))).size).toBe(10);
    // The second main code is not a near neighbour of the first (blue): not cyan or violet.
    expect([5, 7]).not.toContain(hueOf(book[1].color));
    const eleventh = nextColor(book);
    expect(hueOf(eleventh)).toBeGreaterThanOrEqual(0);
    expect(eleventh).toBeLessThan(10);
  });

  it("gives subcodes shades of their main code's hue, each one different", () => {
    const m = main("m", 3);
    let book: Code[] = [m];
    const subs: Code[] = [];
    for (let i = 0; i < 4; i++) {
      const s = newCode(`s${i}`, book, "m");
      book = [...book, s];
      subs.push(s);
    }
    expect(subs.every((s) => hueOf(s.color) === 3 && s.parent === "m")).toBe(true);
    expect(new Set(subs.map((s) => codeColor(s))).size).toBe(4);
    expect(subs.map(codeColor)).not.toContain(codeColor(m));
    expect(codeColor(subs[0])).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("recolours a code moved under a main code, and the subcodes of a main code whose colour changed", () => {
    const book: Code[] = [main("a", 0), main("b", 2), { ...main("s", subColor(main("a", 0), [])), parent: "a" }];
    const moved = updateCode(book, { ...book[1], parent: "a" });
    expect(hueOf(moved.find((c) => c.id === "b")!.color)).toBe(0);
    const recoloured = updateCode(book, { ...book[0], color: 6 });
    expect(hueOf(recoloured.find((c) => c.id === "s")!.color)).toBe(6);
    const freed = updateCode(book, { ...book[2], parent: undefined });
    expect(codeColor(freed.find((c) => c.id === "s")!)).not.toBe(codeColor(book[0]));
  });

  it("puts older subcodes in their main code's hue once, and then leaves the codebook alone", () => {
    const book: Code[] = [main("a", 1), { ...main("s", 7), parent: "a" }, main("b", 4)];
    const fixed = harmonizeColors(book)!;
    expect(hueOf(fixed.find((c) => c.id === "s")!.color)).toBe(1);
    expect(fixed.find((c) => c.id === "b")!.color).toBe(4);
    expect(harmonizeColors(fixed)).toBeNull();
  });

  it("shows a proposed new subcode in a shade of its (new) main code", () => {
    const shown = proposalColors([], [
      { id: "p", round: "r", n: 1, code: "", newCode: "Werkdruk / Tijdgebrek", reason: "", s: 0, e: 1, speaker: "S2" },
    ]);
    expect(hueOf(shown.get(normalizeName("Werkdruk / Tijdgebrek"))!)).toBe(hueOf(shown.get(normalizeName("Werkdruk"))!));
  });
});

describe("restoring rounds kept in the first test build", () => {
  const coding = (id: string, at: number, extra: Partial<Coding> = {}): Coding => ({ id, code: "c", s: 0, e: 1, speaker: "S2", memo: "", createdAt: at, origin: "model", ...extra });
  const round = (id: string, at: number): Round => ({ id, createdAt: at, fragments: [], parts: [], speakers: [] });

  it("puts kept model codings back into their round, once, and leaves own and later ones alone", () => {
    const codings = [
      coding("kept1", 200),
      coding("kept2", 200),
      coding("own", 250, { origin: undefined }),
      coding("other", 210, { coder: "Bram" }),
      coding("layer", 400, { round: "r1" }),
      coding("merged", 500),
    ];
    const log: ModelLogEntry[] = [
      { id: "a", at: 200, kind: "accepted", round: "r1", n: 2 },
      { id: "k", at: 300, kind: "kept", round: "r1", n: 2 },
      { id: "m", at: 600, kind: "merged", round: "r2", n: 1 },
    ];
    const fixed = restoreKeptRounds(codings, [round("r1", 100), round("r2", 450)], log)!;
    const byId = new Map(fixed.codings.map((c) => [c.id, c.round]));
    expect([byId.get("kept1"), byId.get("kept2")]).toEqual(["r1", "r1"]);
    expect([byId.get("own"), byId.get("other"), byId.get("merged")]).toEqual([undefined, undefined, undefined]);
    expect(byId.get("layer")).toBe("r1");
    expect(fixed.log.find((e) => e.id === "k")?.restored).toBe(true);
    expect(restoreKeptRounds(fixed.codings, [round("r1", 100)], fixed.log)).toBeNull();
  });
});

describe("doubtful proposals", () => {
  it("recognises the doubt marker in either language and shows the reason without it", () => {
    expect(isDoubt("Twijfel: misschien loyaliteit")).toBe(true);
    expect(isDoubt(" doubt : maybe loyalty")).toBe(true);
    expect(isDoubt("Geen twijfel: duidelijk")).toBe(false);
    expect(reasonText("Twijfel: misschien loyaliteit")).toBe("misschien loyaliteit");
    expect(reasonText("duidelijk")).toBe("duidelijk");
  });
});

describe("parts of a package", () => {
  const round: Round = {
    id: "r1",
    createdAt: 0,
    fragments: [1, 2, 3, 4, 5, 6].map((n) => ({ n, s: n, e: n + 1, speaker: "S2" })),
    parts: [
      [1, 2],
      [3, 4],
      [5, 6],
    ],
    speakers: ["S2"],
  };
  const proposal = (n: number, newCode: string, r = "r1") => ({ id: `p${n}${newCode}`, round: r, n, code: "", newCode, reason: "", s: n, e: n + 1, speaker: "S2" });

  it("counts the parts read in with earlier answers of the same round", () => {
    const log: ModelLogEntry[] = [
      { id: "a", at: 1, kind: "answer", round: "r1", parts: [0] },
      { id: "b", at: 2, kind: "answer", round: "r1", parts: [1] },
      { id: "c", at: 3, kind: "answer", round: "other", parts: [2] },
      { id: "d", at: 4, kind: "package", round: "r1", part: 2 },
    ];
    expect([...answeredParts(log, round)].sort()).toEqual([0, 1]);
  });

  it("lists the new codes waiting from the other parts, most used first, without codebook codes", () => {
    const codes: Code[] = [{ id: "c1", name: "Werkdruk", description: "", color: 0, memo: "" } as Code];
    const proposals = [proposal(1, "Steun van collega's"), proposal(2, "Steun van collega’s"), proposal(3, "Twijfel aan zichzelf"), proposal(1, "werkdruk"), proposal(5, "Zelf in deel 3"), proposal(2, "Andere ronde", "r0")];
    expect(earlierCodeNames(round, 2, proposals, codes)).toEqual(["Steun van collega's", "Twijfel aan zichzelf"]);
    expect(earlierCodeNames(round, 0, proposals, codes)).toEqual(["Twijfel aan zichzelf", "Zelf in deel 3"]);
  });

  it("puts the earlier codes between the instructions and the part", () => {
    const text = pasteText("PROMPT", "PART", 1, 3, "nl", { names: ["A | B", "C"], open: true });
    expect(text.startsWith("PROMPT\n\nCodes die je in de andere delen al voorstelde: A / B; C.")).toBe(true);
    expect(text.indexOf("--- TRANSCRIPT, DEEL 2 VAN 3 ---")).toBeGreaterThan(text.indexOf("Codes die"));
    expect(pasteText("PROMPT", "PART", 1, 3, "en", { names: [], open: false })).toBe("PROMPT\n\n--- TRANSCRIPT, PART 2 OF 3 ---\nPART");
  });
});

describe("how broadly to code, and filling in", () => {
  it("asks for the chosen level, ranges and at most two codes, instead of coding sparingly", () => {
    const focused = buildPrompt({ lang: "nl", codes, coded: ["P03"], others: [], context: "Hoe ervaren zij werkdruk?", parts: 1, scope: "focused" });
    expect(focused).toContain("Codeer gericht: alleen wat direct over de onderzoeksvraag gaat.");
    expect(NEW_CODES.focused).toBe(1);
    expect(focused).toContain("hoogstens 1 nieuwe codenaam per deel");
    // The codebook is fixed: between a code of it and a new one, the code of it, with a doubt.
    expect(focused).toContain("Het codeboek ligt vast.");
    expect(focused).toContain("kies dan de code uit het codeboek en begin de reden met Twijfel:");
    const normal = buildPrompt({ lang: "nl", codes, coded: ["P03"], others: [], context: "", parts: 1 });
    expect(normal).toContain("Codeer wat over het onderwerp van het interview gaat, ruim opgevat, en de duidelijke ervaringen");
    expect(normal).not.toContain("zuinig");
    // With the codebook: codes of more themes together, shorter ranges and a last pass per code.
    expect(normal).toContain("geef dan per thema de code die past, elk op een eigen regel (hoogstens drie per fragment).");
    expect(normal).toContain("'Niet voor …' in een beschrijving sluit geen code uit een ander thema uit.");
    expect(normal).toContain("begin een nieuwe regel zodra er een ander onderwerp bij komt.");
    expect(normal).toContain("Loop voor je antwoordt elke code van het codeboek langs");
    expect(normal).not.toContain("hoogstens twee codes");
    // The last pass comes after the coding rules, before the form of the answer.
    expect(normal.indexOf("Loop voor je antwoordt")).toBeGreaterThan(normal.indexOf("Het codeboek ligt vast."));
    expect(normal.indexOf("Loop voor je antwoordt")).toBeLessThan(normal.indexOf("Antwoord met één codeblok"));
    expect(buildPrompt({ lang: "en", codes, coded: ["P03"], others: [], context: "", parts: 1 })).toContain("Before you answer, go through every code of the codebook");
    // Open coding and filling in keep at most two codes and whole ranges, without the last pass.
    const open = buildPrompt({ lang: "nl", codes: [], coded: ["P03"], others: [], context: "", parts: 1 });
    const fill = buildPrompt({ lang: "nl", codes, coded: ["P03"], others: [], context: "", parts: 1, fill: true });
    for (const p of [open, fill]) {
      expect(p).toContain("Een fragment krijgt hoogstens twee codes.");
      expect(p).toContain("geef dan de hele reeks in één regel, zoals F033-F036.");
      expect(p).not.toContain("Loop voor je antwoordt");
    }
    const fillNumbers = fill.split("\n").filter((l) => /^\d+\. /.test(l)).map((l) => Number(l.split(".")[0]));
    expect(fillNumbers).toEqual(fillNumbers.map((_, i) => i + 1));
    const broad = buildPrompt({ lang: "en", codes: [], coded: ["P03"], others: [], context: "", parts: 1, scope: "broad", groups: true });
    expect(broad).toContain("Code broadly: every fragment");
    expect(broad).toContain("at most 30 codes in total");
    // The rules stay numbered in order.
    const numbers = normal.split("\n").filter((l) => /^\d+\. /.test(l)).map((l) => Number(l.split(".")[0]));
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
  });

  it("reads a range of fragments as one passage", () => {
    const t: Transcript = { ...transcript, paragraphs: [transcript.paragraphs[0], turn("a", "S2", "Ik word boos.", 3), turn("b", "S2", "En machteloos.", 5), turn("c", "S2", "Elke dag.", 7)] };
    const fragments = buildFragments(t);
    const round = roundFor(fragments, splitParts(fragments, null), ["S2"], []).round;
    const r = readAnswer("F02-F04 | Emotionele last | loopt door", round, codes, { codings: [], proposals: [] });
    expect(r.proposals).toHaveLength(1);
    expect(r.proposals[0]).toMatchObject({ s: fragments[1].s, e: fragments[3].e });
  });

  it("puts the extra instruction in the prompt and fills in only the open fragments", () => {
    const p = buildPrompt({ lang: "nl", codes, coded: ["P03"], others: ["Interviewer"], context: "", parts: 1, fill: true, extra: "Let op   schaamte." });
    expect(p).toContain("Extra aanwijzing van de onderzoeker voor deze ronde: Let op schaamte.");
    expect(p).toContain("Taak: vul de codering aan");
    expect(p).toContain("[al gecodeerd: …]");

    const fragments = buildFragments(transcript);
    const coded = [{ code: "emo", s: fragments[1].s, e: fragments[1].e, speaker: "S2" }];
    const marks = codedMarks(fragments, ["S2"], codes, coded, []);
    expect([...marks]).toEqual([[2, ["Emotionele last"]]]);
    const text = partText(fragments, [1, 4], 0, 1, (id) => (id === "S1" ? "Interviewer" : "P03"), "nl", marks);
    expect(text).toContain("F02 [0:03] P03: Ik word boos en voel me machteloos. [al gecodeerd: Emotionele last]");
    expect(text).toContain("F04 [0:11] P03: Die schuiven alles op mij af.\n");

    const parts = splitParts(fragments, null);
    const { round } = roundFor(fragments, parts, ["S2"], [], { scope: "normal", open: [4] });
    expect(round).toMatchObject({ scope: "normal", open: [4] });
    const r = readAnswer("F02 | Taken afgeschoven | x\nF04 | Taken afgeschoven | y", round, codes, { codings: [], proposals: [] });
    expect(r.proposals.map((x) => x.n)).toEqual([4]);
    expect(r.problems.map((x) => x.kind)).toEqual(["alreadyCoded"]);
  });

  it("starts a new round when the level, the open fragments or the instruction change", () => {
    const fragments = buildFragments(transcript);
    const parts = splitParts(fragments, null);
    const first = roundFor(fragments, parts, ["S2"], [], { scope: "normal" }).round;
    expect(roundFor(fragments, parts, ["S2"], [first], { scope: "normal" }).isNew).toBe(false);
    expect(roundFor(fragments, parts, ["S2"], [first], { scope: "broad" }).isNew).toBe(true);
    expect(roundFor(fragments, parts, ["S2"], [first], { scope: "normal", open: [4] }).isNew).toBe(true);
    expect(roundFor(fragments, parts, ["S2"], [first], { scope: "normal", extra: "x" }).isNew).toBe(true);
  });
});

describe("merging codes", () => {
  const book: Code[] = [
    { id: "g", name: "Gebruik", description: "Hoe en wanneer", color: 0, memo: "" },
    { id: "s", name: "Stress", description: "Om te ontspannen", color: 1, memo: "veel bij P02", parent: "g" },
    { id: "v", name: "Verveling", description: "", color: 2, memo: "" },
    { id: "v1", name: "Avond", description: "", color: 2, memo: "", parent: "v" },
    { id: "b", name: "Beleving", description: "", color: 3, memo: "" },
  ];

  it("keeps the target, adds the sources' texts and note, and rehomes their subcodes", () => {
    const out = mergeCodebook(book, ["s", "v"], "s", { name: "Stress en verveling", note: "Samengevoegd met Verveling" });
    expect(out.map((c) => c.id)).toEqual(["g", "s", "v1", "b"]);
    const s = out.find((c) => c.id === "s")!;
    expect(s).toMatchObject({ name: "Stress en verveling", parent: "g", description: "Om te ontspannen" });
    expect(s.memo).toBe("veel bij P02\n\nSamengevoegd met Verveling");
    // Avond was under Verveling; Stress is a subcode, so Avond goes under its main code.
    expect(out.find((c) => c.id === "v1")?.parent).toBe("g");
  });

  it("makes the target a main code when it was a subcode of a merged code", () => {
    const out = mergeCodebook(book, ["g", "s"], "s", { note: "x" });
    const s = out.find((c) => c.id === "s")!;
    expect(s.parent).toBeUndefined();
    expect(s.description).toBe("Om te ontspannen\n\nGebruik: Hoe en wanneer");
  });

  it("joins passages that now overlap, per coder, and moves waiting proposals", () => {
    const c = (id: string, code: string, s: number, e: number, more: Partial<Coding> = {}): Coding => ({ id, code, s, e, speaker: "S2", memo: id, createdAt: s, ...more });
    const codings = [c("a", "s", 0, 5, { round: "r1", origin: "model" }), c("b", "v", 4, 8, { round: "r1", origin: "model" }), c("c", "v", 20, 22), c("d", "v", 1, 3, { coder: "Anna" }), c("e", "b", 0, 9)];
    const out = mergeCodings(codings, ["s", "v"], "s");
    expect(out.filter((x) => x.code === "s").map((x) => [x.s, x.e, x.coder ?? "", x.round ?? ""])).toEqual([
      [0, 8, "", "r1"],
      [1, 3, "Anna", ""],
      [20, 22, "", ""],
    ]);
    expect(out.find((x) => x.s === 0 && x.code === "s")?.memo).toBe("a; b");
    expect(out.find((x) => x.code === "b")).toBeDefined();
    const props = mergeProposals([{ id: "p", round: "r", n: 1, code: "v", reason: "", s: 0, e: 1, speaker: "S2" }], ["s", "v"], "s");
    expect(props[0].code).toBe("s");
  });
});

describe("fill-in parts", () => {
  it("needs no answer for a part without open fragments", () => {
    const round = { id: "r", createdAt: 0, fragments: [], parts: [[1, 10], [11, 20], [21, 30]] as [number, number][], speakers: ["S2"], open: [3, 25] };
    expect(answeredParts([], round)).toEqual(new Set([1]));
    expect(answeredParts([{ id: "a", at: 1, kind: "answer", round: "r", parts: [0] }], round)).toEqual(new Set([0, 1]));
  });
});

describe("codes that came into the codebook after an interview was coded with it", () => {
  const code = (id: string, name: string, createdAt?: number, parent?: string): Code => ({ id, name, description: "", color: 0, memo: "", ...(parent ? { parent } : {}), ...(createdAt ? { createdAt } : {}) });
  const coding = (c: string): Coding => ({ id: c + Math.random(), code: c, s: 0, e: 1, speaker: "S1", memo: "" }) as unknown as Coding;
  const round = (id: string, fresh = false): Round => ({ id, createdAt: 0, parts: [[0, 9]], codes: [], ...(fresh ? { fresh: true } : {}) }) as unknown as Round;
  const accepted = (r: string, at: number): ModelLogEntry => ({ kind: "accepted", round: r, at, n: 3 }) as unknown as ModelLogEntry;
  const built = 100;
  // R01 coded with the codebook at 200; R02 at 300, which added "Verveling" at 300.
  const codes = [code("w", "Werk", 50), code("v", "Verveling", 300)];
  const r01 = { id: "R01", extras: { rounds: [round("a")], modelLog: [accepted("a", 200)], codings: [coding("w")] } };
  const r02 = { id: "R02", extras: { rounds: [round("b")], modelLog: [accepted("b", 300)], codings: [coding("w"), coding("v")] } };

  it("finds a code the other interview uses that came in after this one was coded", () => {
    const later = laterCodes(codes, [], [r01, r02], built);
    expect(later.get("R01")?.map((x) => [x.code.id, x.usedIn])).toEqual([["v", ["R02"]]]);
    // The interview whose round made it has it.
    expect(later.has("R02")).toBe(false);
  });

  it("leaves out what is not a gap", () => {
    // Not used anywhere yet: nothing to look back for.
    expect(laterCodes([...codes, code("x", "Leeg", 400)], [], [r01, r02], built).get("R01")?.map((x) => x.code.id)).toEqual(["v"]);
    // Used by this interview too.
    expect(laterCodes(codes, [], [{ ...r01, extras: { ...r01.extras, codings: [coding("w"), coding("v")] } }, r02], built).size).toBe(0);
    // Coded with the codebook after the code came in.
    expect(laterCodes(codes, [], [{ ...r01, extras: { ...r01.extras, modelLog: [accepted("a", 350)] } }, r02], built).size).toBe(0);
    // Only coded openly (or before the build): step 4 asks to code it first.
    expect(laterCodes(codes, [], [{ ...r01, extras: { ...r01.extras, rounds: [round("a", true)] } }, r02], built).size).toBe(0);
    expect(laterCodes(codes, [], [{ ...r01, extras: { ...r01.extras, modelLog: [accepted("a", 90)] } }, r02], built).size).toBe(0);
    // A code from before the mark, without a log entry: as old as the codebook.
    expect(laterCodes([code("w", "Werk"), code("v", "Verveling")], [], [r01, r02], built).size).toBe(0);
  });

  it("is settled by a note in the log, until that is undone", () => {
    const checked = { at: 400, kind: "checked" as const, code: "v", names: ["Verveling", "R01"], to: "R01" };
    expect(laterCodes(codes, [checked], [r01, r02], built).size).toBe(0);
    expect(laterCodes(codes, [{ ...checked, kind: "left" as const }], [r01, r02], built).size).toBe(0);
    // About another interview: still open here.
    expect(laterCodes(codes, [{ ...checked, to: "R09" }], [r01, r02], built).size).toBe(1);
    expect(laterCodes(codes, [checked, { at: 410, kind: "undone" as const, from: "checked", code: "v", to: "R01" }], [r01, r02], built).size).toBe(1);
  });

  it("knows when a code from before the mark came in from the log, by its full name", () => {
    const main = code("m", "Motieven");
    const sub = code("v", "Verveling", undefined, "m");
    const log = [{ at: 120, kind: "added" as const, names: ["Iets"] }, { at: 300, kind: "added" as const, names: ["Motieven / Verveling", "Ander"] }];
    expect(addedAt(sub, [main, sub], log)).toBe(300);
    expect(addedAt(main, [main, sub], log)).toBe(0);
    expect(addedAt(code("v", "Verveling", 77), [], log)).toBe(77);
  });
});

describe("the coding stage of an interview, for its label in the list", () => {
  const open: Round = { id: "o", createdAt: 1, parts: [[0, 9]], codes: [] } as unknown as Round;
  const full: Round = { id: "f", createdAt: 5, parts: [[0, 9]], codes: [], complete: true } as unknown as Round;
  const c = (id: string, round?: string) => ({ id, code: "k", s: 0, e: 1, speaker: "S1", memo: "", ...(round ? { round } : {}) }) as unknown as Coding;
  const log = (kind: ModelLogEntry["kind"], round: string, at: number, n = 1) => ({ kind, round, at, n, parts: [0] }) as unknown as ModelLogEntry;

  it("tells nothing coded, coded by hand, coded openly and filled in", () => {
    expect(codingStage({})).toBe("none");
    expect(codingStage({ codings: [c("a")] })).toBe("coded");
    // Filled in with the codebook: no open coding.
    const fill = { ...open, id: "fill", open: [3, 4] } as Round;
    expect(codingStage({ rounds: [fill], codings: [c("a"), c("b", "fill")], modelLog: [log("answer", "fill", 2), log("accepted", "fill", 3)] })).toBe("coded");
    expect(codingStage({ rounds: [open], codings: [c("a", "o")], modelLog: [log("answer", "o", 2), log("accepted", "o", 3)] })).toBe("open");
    // Kept as own coding, still model work.
    expect(codingStage({ rounds: [open], codings: [c("a")], modelLog: [log("answer", "o", 2), log("accepted", "o", 3)] })).toBe("open");
  });

  it("is coded with the codebook only once the rounds before are gone", () => {
    const base = { rounds: [open, full], modelLog: [log("answer", "o", 2), log("accepted", "o", 3), log("answer", "f", 6), log("accepted", "f", 7)] };
    expect(codingStage({ ...base, codings: [c("a", "o"), c("b", "f")] })).toBe("finishing");
    expect(codingStage({ ...base, codings: [c("b", "f"), c("own")] })).toBe("codebook");
    // A proposal still waiting.
    expect(codingStage({ ...base, codings: [c("b", "f")], proposals: [{ round: "f" } as unknown as Proposal] })).toBe("finishing");
  });

  it("does not count a codebook round that was copied but never answered, or that was undone", () => {
    const copied = { rounds: [open, full], codings: [c("a", "o")], modelLog: [log("answer", "o", 2), log("accepted", "o", 3)] };
    expect(codingStage(copied)).toBe("open");
    const undone = {
      rounds: [open, full],
      codings: [c("a", "o")],
      modelLog: [log("answer", "o", 2), log("accepted", "o", 3), log("answer", "f", 6), log("accepted", "f", 7), log("undone", "f", 8)],
    };
    expect(codingStage(undone)).toBe("open");
    // And then the card must not offer to take the open layer away.
    expect(completeRound(undone, 0)).toBeNull();
    // Read in again after the undo: it counts again.
    expect(completeRound({ ...undone, modelLog: [...undone.modelLog, log("accepted", "f", 9)] }, 0)?.round.id).toBe("f");
  });
});

describe("letting a complete round replace the earlier layers", () => {
  const frag = (n: number) => ({ n, s: n, e: n + 1, speaker: "S2" });
  const round = (id: string, createdAt: number, more: Partial<Round> = {}): Round => ({
    id,
    createdAt,
    fragments: [frag(1), frag(2)],
    parts: [
      [1, 1],
      [2, 2],
    ],
    speakers: ["S2"],
    ...more,
  });
  const coding = (id: string, r?: string): Coding => ({ id, code: "emo", s: 1, e: 2, speaker: "S2", memo: "", createdAt: 1, ...(r ? { origin: "model" as const, round: r } : {}) });
  const answered = (r: string, parts: number[]): ModelLogEntry => ({ id: `a${parts.join()}`, at: 1, kind: "answer", round: r, parts });
  const open = round("open", 10);
  const fill = round("fill", 20, { open: [2] });
  const full = round("full", 30, { complete: true });
  const codings = [coding("o1", "open"), coding("o2", "open"), coding("f1", "fill"), coding("n1", "full"), coding("mine")];

  it("finds the newest complete round after the codebook, and whether it is ready", () => {
    const log = [answered("full", [0]), answered("full", [1])];
    expect(completeRound({ rounds: [open, fill, full], modelLog: log, codings }, 5)).toMatchObject({ round: { id: "full" }, ready: true });
    // Not before the codebook was built, not open coding, not filling in.
    expect(completeRound({ rounds: [open, fill, full], modelLog: log, codings }, 30)).toBeNull();
    expect(completeRound({ rounds: [open, round("fresh", 40, { complete: true, fresh: true })], modelLog: log, codings }, 5)).toBeNull();
    expect(completeRound({ rounds: [round("f2", 40, { complete: true, open: [1] })], modelLog: log, codings }, 5)).toBeNull();
    // A round made before the flag existed is never taken for a complete one.
    expect(completeRound({ rounds: [round("legacy", 40)], modelLog: log, codings }, 5)).toBeNull();
  });

  it("is not ready while a part is unanswered, a proposal waits, or nothing was accepted", () => {
    const log = [answered("full", [0]), answered("full", [1])];
    expect(completeRound({ rounds: [full], modelLog: [answered("full", [0])], codings }, 5)?.ready).toBe(false);
    const waiting = { id: "p", round: "full", n: 1, code: "emo", reason: "", s: 1, e: 2, speaker: "S2" };
    expect(completeRound({ rounds: [full], modelLog: log, codings, proposals: [waiting] }, 5)?.ready).toBe(false);
    expect(completeRound({ rounds: [full], modelLog: log, codings: [coding("o1", "open")] }, 5)?.ready).toBe(false);
    // Kept as own coding (no layer any more), but accepted according to the log: ready.
    expect(completeRound({ rounds: [full], modelLog: [...log, { id: "x", at: 2, kind: "accepted", round: "full", n: 3 }], codings: [] }, 5)?.ready).toBe(true);
  });

  it("replaces only the model layers of rounds before it", () => {
    const later = round("later", 40);
    const all = [...codings, coding("l1", "later")];
    expect(olderLayers(all, [open, fill, full, later], full)).toEqual([
      { round: "open", codings: 2 },
      { round: "fill", codings: 1 },
    ]);
    const waiting = { id: "p", round: "open", n: 1, code: "emo", reason: "", s: 1, e: 2, speaker: "S2" };
    const next = withoutLayers({ codings: all, proposals: [waiting] }, ["open", "fill"]);
    // The complete round, the later one and the researcher's own coding stay.
    expect(next.codings.map((c) => c.id)).toEqual(["n1", "mine", "l1"]);
    expect([next.removed, next.withdrawn, next.proposals.length]).toEqual([3, 1, 0]);
  });

  it("marks a round over the whole interview with the codebook as complete, and keeps it apart", () => {
    const fr = [{ n: 1, s: 0, e: 1, speaker: "S2", text: "a" }];
    const first = roundFor(fr, [[1, 1]], ["S2"], [], { scope: "normal", complete: true });
    expect(first.round.complete).toBe(true);
    expect(roundFor(fr, [[1, 1]], ["S2"], [first.round], { scope: "normal", complete: true }).isNew).toBe(false);
    // The same fragments coded openly are another round.
    expect(roundFor(fr, [[1, 1]], ["S2"], [first.round], { scope: "normal" }).isNew).toBe(true);
  });

  it("starts a new round for coding again once the last round is answered", () => {
    const fr = [
      { n: 1, s: 0, e: 1, speaker: "S2", text: "a" },
      { n: 2, s: 1, e: 2, speaker: "S2", text: "b" },
    ];
    const how = { scope: "normal" as const, complete: true };
    const one = roundFor(fr, [[1, 2]], ["S2"], [], how).round;
    const copied: ModelLogEntry[] = [{ id: "p", at: 1, kind: "package", round: one.id, text: "…" }];
    // Copied, no answer yet: copying again is the same round, so the answer still fits.
    expect(roundFor(fr, [[1, 2]], ["S2"], [one], how, copied).isNew).toBe(false);
    // Answered: the same settings make a new round (with its own reference), not more of the old one.
    const answered: ModelLogEntry[] = [...copied, { id: "a", at: 2, kind: "answer", round: one.id, n: 3, parts: [0], text: "…" }];
    const again = roundFor(fr, [[1, 2]], ["S2"], [one], how, answered);
    expect(again.isNew).toBe(true);
    expect(again.round.id).not.toBe(one.id);
    // In parts: a round with a part still to answer goes on.
    const two = roundFor(fr, [[1, 1], [2, 2]], ["S2"], [], how).round;
    const half: ModelLogEntry[] = [{ id: "a2", at: 2, kind: "answer", round: two.id, n: 1, parts: [0], text: "…" }];
    expect(roundFor(fr, [[1, 1], [2, 2]], ["S2"], [two], how, half).isNew).toBe(false);
    expect(roundFor(fr, [[1, 1], [2, 2]], ["S2"], [two], how, [...half, { id: "a3", at: 3, kind: "answer", round: two.id, n: 1, parts: [1], text: "…" }]).isNew).toBe(true);
  });
  it("keeps a multi-part open-coding round in one layer and keeps pseudonymisation confirmed after accepting part 1", () => {
    const fr = [
      { n: 1, s: 0, e: 1, speaker: "S2", text: "eerste stuk" },
      { n: 2, s: 1, e: 2, speaker: "S2", text: "tweede stuk" },
    ];
    const speakers = [{ name: "P01" }];
    // Part 1 starts with an empty study codebook (0 codes): open coding -> fresh: true.
    const fpPart1 = packageFingerprint(fr, speakers, [], true);
    const r1 = roundFor(fr, [[1, 1], [2, 2]], ["S2"], [], { scope: "normal", fresh: true, complete: false });
    expect(r1.isNew).toBe(true);
    expect(r1.round.fresh).toBe(true);
    const logAfterPart1: ModelLogEntry[] = [
      { id: "p1", at: 1, kind: "package", round: r1.round.id, part: 0, text: "…" },
      { id: "a1", at: 2, kind: "answer", round: r1.round.id, parts: [0], n: 3, text: "…" },
      { id: "acc1", at: 3, kind: "accepted", round: r1.round.id, n: 3 },
    ];
    // Accepting part 1 created new codes in the study.
    const studyCodes = [{ name: "Werkdruk", description: "" }, { name: "Steun", description: "" }];

    // Part 2 opens: round is still in progress and still recognised as open coding.
    const active = inProgressRound([r1.round], logAfterPart1);
    expect(active?.id).toBe(r1.round.id);
    expect(isOpenRound(active!)).toBe(true);
    // Open coding does not send the codebook, so the pseudonymisation fingerprint stays identical.
    expect(packageFingerprint(fr, speakers, studyCodes, true)).toBe(fpPart1);
    // Switching to fixed-codebook mode DOES include the codebook in the fingerprint.
    expect(packageFingerprint(fr, speakers, studyCodes, false)).not.toBe(fpPart1);
    // Part 2 stays in the exact same round (one coding layer, not two).
    const r2 = roundFor(fr, [[1, 1], [2, 2]], ["S2"], [r1.round], { scope: "normal", fresh: true, complete: false }, logAfterPart1);
    expect(r2.isNew).toBe(false);
    expect(r2.round.id).toBe(r1.round.id);

    // Pre-fix legacy in-progress open round (fresh unset, complete unset, open unset) is also
    // recognised as open coding and reused cleanly.
    const legacy = roundFor(fr, [[1, 1], [2, 2]], ["S2"], [], { scope: "normal" }).round;
    const legacyLog: ModelLogEntry[] = [
      { id: "lp1", at: 1, kind: "package", round: legacy.id, part: 0, text: "…" },
      { id: "la1", at: 2, kind: "answer", round: legacy.id, parts: [0], n: 3, text: "…" },
    ];
    const legacyActive = inProgressRound([legacy], legacyLog);
    expect(legacyActive?.id).toBe(legacy.id);
    expect(isOpenRound(legacyActive!)).toBe(true);
    const legacyPart2 = roundFor(fr, [[1, 1], [2, 2]], ["S2"], [legacy], { scope: "normal", fresh: false, complete: false }, legacyLog);
    expect(legacyPart2.isNew).toBe(false);
    expect(legacyPart2.round.id).toBe(legacy.id);
  });
});

describe("meta line under a passage", () => {
  it("shows a speaker named after the participant once", () => {
    expect(metaLine(["R03", "qa-interview", "0:36", "R03"])).toBe("R03 · qa-interview · 0:36");
    expect(metaLine(["R03", "qa-interview", "0:36", "Interviewer"])).toBe("R03 · qa-interview · 0:36 · Interviewer");
    expect(metaLine(["", "Interview", undefined, "0:05"])).toBe("Interview · 0:05");
  });
});

describe("whether the coding changed since a merge (undo in an interview without a study)", () => {
  const code = { id: "A", name: "A", description: "", color: 0, memo: "" };
  const coding = { id: "1", code: "A", s: 1, e: 5, speaker: "S1", memo: "", createdAt: 1 };
  const merged = { codes: [code], codings: [coding], proposals: [] };

  it("is the same after it was stored, which leaves out or fills in empty fields", () => {
    expect(sameCoding(merged, { codes: [{ ...code, createdAt: 0 }], codings: [{ ...coding, origin: undefined }] })).toBe(true);
  });
  it("sees a passage, a code or a memo that came in since", () => {
    expect(sameCoding(merged, { ...merged, codings: [coding, { ...coding, id: "2" }] })).toBe(false);
    expect(sameCoding(merged, { ...merged, codes: [code, { ...code, id: "B" }] })).toBe(false);
    expect(sameCoding(merged, { ...merged, codings: [{ ...coding, memo: "new" }] })).toBe(false);
  });
});
