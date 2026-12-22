import { describe, expect, it } from "vitest";
import { toDocx } from "../export/docx";
import { toMarkdown, toTxt } from "../export/text";
import { anonymizeTranscript, mergeRules } from "./anonymize";
import type { Coding, Item, Paragraph, Transcript } from "./types";
import { docxParagraphs, dropExportHeader, EXPORT_HEADER_STYLES, resyncTranscript, restorePseudonyms } from "./manual";

// An interview of a minute and a half: the interviewer and Anna take turns, about two words a second.
const said = [
  ["S1", "Goedemorgen, fijn dat je er bent. Zullen we beginnen met een korte kennismaking?"],
  ["S2", "Ja hoor, ik ben Anna en ik werk al twaalf jaar als verpleegkundige in het ziekenhuis."],
  ["S1", "Hoe ervaar je de werkdruk de laatste tijd op jouw afdeling?"],
  ["S2", "Eerlijk gezegd erg hoog, we hebben te weinig collega's en de diensten worden steeds langer."],
  ["S1", "Wat doet dat met je, thuis en op het werk?"],
  ["S2", "Ik ben vaak moe en ik twijfel soms of ik dit nog jaren volhoud, maar ik hou van het vak."],
  ["S1", "Dank je wel, dan stoppen we hier. Wil je nog iets kwijt over het onderzoek?"],
  ["S2", "Nee hoor, succes ermee en bedankt voor het gesprek."],
] as const;

function interview(): Transcript {
  return build(said, [
    { id: "S1", name: "Interviewer" },
    { id: "S2", name: "Anna" },
  ]);
}

/** A transcript of these turns, about two words a second. */
function build(turns: readonly (readonly [string, string])[], speakers: Transcript["speakers"]): Transcript {
  let at = 2;
  const paragraphs: Paragraph[] = turns.map(([speaker, text], i) => {
    const start = at;
    const items: Item[] = text.split(" ").map((t) => {
      const w: Item = { k: "w", t, s: at, e: at + 0.4, c: 0.9 };
      at += 0.5;
      return w;
    });
    const p: Paragraph = { id: `p${i}`, speaker, start, end: at - 0.1, items };
    at += 1;
    return p;
  });
  return { version: 1, language: "nl", duration: at + 5, speakers, paragraphs };
}

const options = {
  projectName: "Interview Anna",
  timestamps: true,
  numbering: "paragraph" as const,
  date: new Date(2026, 11, 9),
  uiLanguage: "nl" as const,
  meta: { study: "Werkdruk", participant: "Anna", interviewer: "Floris" },
};

const text = (t: Transcript) => t.paragraphs.map((p) => p.items.map((it) => (it.k === "w" ? it.t : "")).join(" ")).join(" | ");

describe("reading a corrected version back in", () => {
  it("leaves out the header of the app's own Word export, and turn numbers and times", async () => {
    const t = interview();
    const lines = docxParagraphs(await toDocx(t, options), EXPORT_HEADER_STYLES);
    expect(lines[0]).toMatch(/^1\tInterviewer: \[0:02\] Goedemorgen/);
    const back = resyncTranscript(lines, t);
    expect(back.turns).toBe(8);
    expect(back.matched).toBe(back.words);
    expect(text(back.transcript)).toBe(text(t));
    expect(back.transcript.paragraphs.map((p) => p.speaker)).toEqual(t.paragraphs.map((p) => p.speaker));
    expect(back.transcript.paragraphs[3].start).toBe(t.paragraphs[3].start);
    expect(back.newSpeakers).toEqual([]);
  });

  it("drops the header also when Word's styles are gone (text copied into a new document)", async () => {
    const t = interview();
    const lines = dropExportHeader(docxParagraphs(await toDocx(t, options)));
    // Without the header, "Interviewer: Floris" would have become the interviewer's first turn.
    expect(lines.some((l) => l.includes("Floris"))).toBe(false);
    expect(resyncTranscript(lines, t).turns).toBe(8);
  });

  it("never takes a first turn of a speaker named like a header detail for the header", async () => {
    const t = interview();
    const names = t.speakers.map((s) => s.name);
    for (const timestamps of [true, false]) {
      const o = { ...options, timestamps, numbering: "none" as const };
      const exports = {
        txt: toTxt(t, o).split("\n"),
        md: toMarkdown(t, o).split("\n"),
        // Word's styles gone: the header is only recognised by its details.
        docx: docxParagraphs(await toDocx(t, o)),
      };
      for (const [kind, lines] of Object.entries(exports)) {
        const what = `${kind}, timestamps ${timestamps}`;
        const kept = dropExportHeader(lines, names);
        // "Interviewer: Floris" in the header is still header, the interviewer's first turn is not.
        expect([what, kept.some((l) => l.includes("Floris"))]).toEqual([what, false]);
        const back = resyncTranscript(kept, t);
        expect([what, back.turns, text(back.transcript)]).toEqual([what, 8, text(t)]);
        // Also without the names: the language is the last detail of the header.
        expect([what, dropExportHeader(lines)]).toEqual([what, kept]);
      }
    }
    // The language deleted from the header: the names still keep the first turn.
    const txt = toTxt(t, { ...options, timestamps: false, numbering: "none" })
      .split("\n")
      .filter((l) => !l.startsWith("Taal:"));
    expect(dropExportHeader(txt, names).find((l) => l.trim())).toMatch(/^Interviewer: Goedemorgen/);
  });

  it("drops the Markdown header, and keeps a text that starts with a turn whole", () => {
    const t = interview();
    const md = toMarkdown(t, options).split("\n");
    expect(dropExportHeader(md).find((l) => l.trim())).toMatch(/^1\. \*\*Interviewer\*\*/);
    const plain = ["Interviewer: hallo", "Anna: dag", "Interviewer: Duur: twee uur?"];
    expect(dropExportHeader(plain)).toEqual(plain);
  });

  it("takes the corrections, and leaves out the start and end that were cut", async () => {
    const t = interview();
    const lines = docxParagraphs(await toDocx(t, options), EXPORT_HEADER_STYLES);
    const corrected = lines
      .slice(1, 6)
      .map((l) => l.replace("twaalf", "dertien").replace("werkdruk", "werkdruk eigenlijk"));
    const codings: Coding[] = [
      { id: "a", code: "k1", s: t.paragraphs[3].start, e: t.paragraphs[3].end, speaker: "S2", memo: "", createdAt: 0 },
      { id: "b", code: "k1", s: t.paragraphs[7].start, e: t.paragraphs[7].end, speaker: "S2", memo: "", createdAt: 0 },
    ];
    const back = resyncTranscript(corrected, t, codings);
    expect(back.turns).toBe(5);
    expect(back.transcript.paragraphs[0].items[0]).toMatchObject({ t: "Ja", s: t.paragraphs[1].start });
    expect(text(back.transcript)).toContain("dertien jaar");
    expect(text(back.transcript)).toContain("werkdruk eigenlijk de laatste");
    // The goodbye at the end is gone, so its coding no longer falls on any text.
    expect(back.orphaned).toBe(1);
    expect(back.transcript.duration).toBe(t.duration);
  });

  it("finds the speakers by what they said when the names were changed", () => {
    const t = interview();
    const lines = said.map(([sp, s]) => `${sp === "S1" ? "I" : "R01"}: ${s}`);
    const back = resyncTranscript(lines, t);
    expect(back.transcript.speakers.map((s) => s.name)).toEqual(["Interviewer", "Anna"]);
    expect(back.transcript.paragraphs.map((p) => p.speaker)).toEqual(t.paragraphs.map((p) => p.speaker));
    expect(back.newSpeakers).toEqual([]);
  });

  it("takes the interview's speakers as speakers, also one who speaks once or has a long name", async () => {
    const t = build(
      [
        ["S1", "Hoe gaat het thuis met de zorg voor je moeder?"],
        ["S2", "Het gaat wel, maar het is zwaar soms."],
        ["S3", "Ze doet het echt heel goed hoor."],
        ["S2", "Dank je, en hoe is dat voor jou?"],
        ["S1", "Moeilijk, maar ik red me wel."],
        ["S4", "Wij helpen ook mee."],
      ],
      [
        { id: "S1", name: "Jan Willem van den Berg" },
        { id: "S2", name: "Interviewer" },
        { id: "S3", name: "Partner" },
        { id: "S4", name: "Anna & Bram" },
      ],
    );
    for (const timestamps of [true, false]) {
      for (const numbering of ["paragraph", "none"] as const) {
        const o = { ...options, timestamps, numbering };
        const exports = {
          txt: toTxt(t, o).split("\n"),
          md: toMarkdown(t, o).split("\n"),
          docx: docxParagraphs(await toDocx(t, o), EXPORT_HEADER_STYLES),
        };
        for (const [kind, lines] of Object.entries(exports)) {
          const back = resyncTranscript(dropExportHeader(lines), t);
          const what = `${kind}, numbering ${numbering}, timestamps ${timestamps}`;
          expect([what, back.transcript.paragraphs.map((p) => p.speaker)]).toEqual([what, ["S1", "S2", "S3", "S2", "S1", "S4"]]);
          expect([what, text(back.transcript)]).toEqual([what, text(t)]);
          expect([what, back.newSpeakers, back.notRead]).toEqual([what, [], []]);
        }
      }
    }
  });

  it("says which lines before the first turn it did not read", () => {
    const t = interview();
    const lines = ["Gecorrigeerd door Floris", "", ...said.map(([sp, s]) => `${sp === "S1" ? "Interviewer" : "Anna"}: ${s}`)];
    const back = resyncTranscript(lines, t);
    expect(back.notRead).toEqual(["Gecorrigeerd door Floris"]);
    expect(back.turns).toBe(8);
  });

  it("leaves turn numbers and times out of the text of a single speaker's export", async () => {
    const t = build(
      said.map(([, s]) => ["S1", s] as const),
      [{ id: "S1", name: "Docent" }],
    );
    for (const numbering of ["paragraph", "none"] as const) {
      const o = { ...options, numbering };
      const exports = {
        txt: toTxt(t, o).split("\n"),
        md: toMarkdown(t, o).split("\n"),
        docx: docxParagraphs(await toDocx(t, o)),
      };
      for (const [kind, lines] of Object.entries(exports)) {
        const back = resyncTranscript(dropExportHeader(lines), t);
        expect(`${kind} ${numbering}: ${text(back.transcript)}`).toBe(`${kind} ${numbering}: ${text(t)}`);
        expect(back.turns).toBe(8);
      }
    }
  });

  it("keeps who said a paragraph when the text has no speakers", () => {
    const t = interview();
    const back = resyncTranscript(said.map(([, s]) => s), t);
    expect(back.transcript.paragraphs.map((p) => p.speaker)).toEqual(t.paragraphs.map((p) => p.speaker));
  });

  it("puts the names back for placeholders that stand for one name only", () => {
    const rules = [
      { find: "Anna", replace: "[naam 1]" },
      { find: "Ann", replace: "[naam 1]" },
      { find: "Bram", replace: "[naam 2]" },
      { find: "bram", replace: "[naam 2]" },
      { find: "Antwerpen", replace: "Stad" },
    ];
    // "[naam 1]" stands for Anna and for Ann: which one is not in the line.
    expect(restorePseudonyms(["[naam 1]: ik ben [Naam 1] uit Stad, met [naam 2]"], rules)).toEqual(["[naam 1]: ik ben [Naam 1] uit Stad, met Bram"]);
  });

  describe("a pseudonymised export", () => {
    const t = build(
      [
        ["S1", "Wanneer begon je, Anna?"],
        ["S2", "Op 12 maart ben ik begonnen en op 1 april 2023 gestopt. Anna de Vries, mijn collega, ook."],
        ["S1", "En Bram?"],
        ["S2", "Bram bleef tot 12 maart."],
      ],
      [
        { id: "S1", name: "Interviewer" },
        { id: "S2", name: "Anna" },
      ],
    );
    // Placeholders shared on purpose: every date is "[datum]", and Anna and Anna de Vries are both "[naam 1]".
    const rules = mergeRules(
      [
        { find: "12 maart", replace: "[datum]" },
        { find: "1 april 2023", replace: "[datum]" },
        { find: "Anna", replace: "[naam 1]" },
        { find: "Anna de Vries", replace: "[naam 1]" },
        { find: "Bram", replace: "[naam 2]" },
      ],
      [],
    );
    const names = t.speakers.map((s) => s.name);

    it("gets each shared placeholder's own text back from the current text", async () => {
      const exported = anonymizeTranscript(t, rules).transcript;
      expect(exported.speakers[1].name).toBe("[naam 1]");
      for (const numbering of ["paragraph", "none"] as const) {
        const o = { ...options, numbering };
        const exports = {
          txt: toTxt(exported, o).split("\n"),
          md: toMarkdown(exported, o).split("\n"),
          docx: docxParagraphs(await toDocx(exported, o), EXPORT_HEADER_STYLES),
        };
        for (const [kind, lines] of Object.entries(exports)) {
          const what = `${kind}, numbering ${numbering}`;
          expect([what, lines.join("\n")]).not.toEqual([what, expect.stringContaining("maart")]);
          const back = resyncTranscript(dropExportHeader(lines, names), t, [], rules);
          expect([what, text(back.transcript)]).toEqual([what, text(t)]);
          expect([what, back.transcript.paragraphs.map((p) => p.speaker)]).toEqual([what, ["S1", "S2", "S1", "S2"]]);
          expect([what, back.placeholders, back.newSpeakers]).toEqual([what, [], []]);
          // The words put back have the times of the current text.
          const anna = back.transcript.paragraphs[1].items.find((it) => it.k === "w" && it.t === "Vries,");
          expect(anna).toMatchObject({ s: (t.paragraphs[1].items.find((it) => it.k === "w" && it.t === "Vries,") as { s: number }).s });
        }
      }
    });

    it("leaves a shared placeholder in the text when the current text does not say which", () => {
      const lines = ["Interviewer: Wanneer begon je, [naam 1]?", "[naam 1]: Op [datum] gestopt. [naam 1], mijn collega, ook.", "Interviewer: En [naam 2]?", "[naam 1]: [naam 2] bleef tot [datum]."];
      const back = resyncTranscript(lines, t, [], rules);
      // Between "Op" and "gestopt." the current text has two dates: either one could be meant.
      expect(text(back.transcript)).toBe("Wanneer begon je, Anna? | Op [datum] gestopt. Anna de Vries, mijn collega, ook. | En Bram? | Bram bleef tot 12 maart.");
      expect(back.placeholders).toEqual([{ placeholder: "[datum]", n: 1 }]);
      expect(back.transcript.paragraphs.map((p) => p.speaker)).toEqual(["S1", "S2", "S1", "S2"]);
    });
  });

  it("keeps silence length and position across a Word round trip (start, middle, end, and next to edits)", async () => {
    const t: Transcript = {
      version: 1,
      language: "en",
      duration: 40,
      speakers: [
        { id: "S1", name: "Interviewer" },
        { id: "S2", name: "Anna" },
      ],
      paragraphs: [
        {
          id: "p0",
          speaker: "S1",
          start: 1,
          end: 3.4,
          items: [
            { k: "w", t: "How", s: 1.0, e: 1.4, c: 0.9 },
            { k: "w", t: "are", s: 1.5, e: 1.9, c: 0.9 },
            { k: "w", t: "you", s: 2.0, e: 2.4, c: 0.9 },
            { k: "w", t: "feeling", s: 2.5, e: 2.9, c: 0.9 },
            { k: "w", t: "today?", s: 3.0, e: 3.4, c: 0.9 },
          ],
        },
        {
          id: "p1",
          speaker: "S2",
          start: 5.0,
          end: 17.5,
          items: [
            { k: "p", s: 5.0, e: 9.5 },
            { k: "w", t: "Honestly,", s: 9.5, e: 10.0, c: 0.9 },
            { k: "w", t: "better", s: 10.1, e: 10.6, c: 0.9 },
            { k: "p", s: 10.6, e: 13.1 },
            { k: "w", t: "than", s: 13.1, e: 13.5, c: 0.9 },
            { k: "w", t: "last", s: 13.6, e: 14.0, c: 0.9 },
            { k: "w", t: "week.", s: 14.1, e: 14.5, c: 0.9 },
            { k: "p", s: 14.5, e: 17.5 },
          ],
        },
      ],
    };

    // Unchanged Word round trip: [silence 4.5s] at the start, [silence 2.5s] in the middle, [silence 3.0s] at the end.
    const lines = dropExportHeader(
      docxParagraphs(await toDocx(t, { ...options, uiLanguage: "en" }), EXPORT_HEADER_STYLES),
      t.speakers.map((s) => s.name),
    );
    expect(lines[1]).toContain("[silence 4.5s] Honestly,");
    const back = resyncTranscript(lines, t);
    const p1 = back.transcript.paragraphs[1];
    expect(p1.items[0]).toMatchObject({ k: "p", s: 5, e: 9.5 });
    expect(p1.start).toBe(5);
    const mid = p1.items[3] as Extract<Item, { k: "p" }>;
    expect(mid.k).toBe("p");
    expect(mid.e - mid.s).toBeCloseTo(2.5, 1);
    const end = p1.items[7] as Extract<Item, { k: "p" }>;
    expect(end.k).toBe("p");
    expect(end.e - end.s).toBeCloseTo(3.0, 1);

    // Editing a word right before or after a silence still keeps the silence's length and position.
    const edited = lines.map((l) => l.replace("Honestly,", "Truthfully,").replace("better", "stronger"));
    const backEdited = resyncTranscript(edited, t);
    const ep1 = backEdited.transcript.paragraphs[1];
    const eLead = ep1.items[0] as Extract<Item, { k: "p" }>;
    const eMid = ep1.items[3] as Extract<Item, { k: "p" }>;
    expect(eLead.k).toBe("p");
    expect(eLead.e - eLead.s).toBeCloseTo(4.5, 1);
    expect(eLead.s).toBeGreaterThanOrEqual(4.5);
    expect(eMid.k).toBe("p");
    expect(eMid.e - eMid.s).toBeCloseTo(2.5, 1);
  });

  it("keeps the measured times of silences that do not fill the room between the words", async () => {
    const w = (t: string, s: number): Item => ({ k: "w", t, s, e: s + 0.4, c: 0.9 });
    const t: Transcript = {
      version: 1,
      language: "en",
      duration: 30,
      speakers: [{ id: "S1", name: "Anna" }],
      paragraphs: [
        {
          id: "p0",
          speaker: "S1",
          start: 1.02,
          end: 19,
          items: [
            { k: "p", s: 1.02, e: 5.628 },
            w("Honestly,", 5.65),
            w("better", 6.2),
            { k: "p", s: 6.78, e: 10.076 }, // 0.18 s after the word before
            w("than", 10.35), // and 0.274 s before the next
            w("last", 10.9),
            w("week.", 11.4),
          ],
        },
      ],
    };
    const lines = dropExportHeader(docxParagraphs(await toDocx(t, { ...options, uiLanguage: "en" }), EXPORT_HEADER_STYLES), ["Anna"]);
    const silences = (x: Transcript) => x.paragraphs.flatMap((p) => p.items.filter((it) => it.k === "p"));
    expect(silences(resyncTranscript(lines, t).transcript)).toEqual(silences(t));
    // A length the researcher changed stays as written.
    const changed = resyncTranscript(lines.map((l) => l.replace("[silence 3.3s]", "[silence 3.0s]")), t);
    const mid = silences(changed.transcript)[1] as Extract<Item, { k: "p" }>;
    expect(mid.e - mid.s).toBeCloseTo(3.0, 2);
  });

  it("keeps the listening sounds of a speaker with a long name", () => {
    const name = "Interviewer (Anna van den Berg, KU Leuven)";
    const t: Transcript = {
      version: 1,
      language: "nl",
      duration: 5,
      speakers: [{ id: "S1", name }, { id: "S2", name: "R01" }],
      paragraphs: [
        { id: "a", speaker: "S2", start: 0, end: 2, items: [{ k: "w", t: "Ja", s: 0, e: 1, c: 1 }, { k: "b", sp: "S1", t: "hm-hm", s: 1, e: 1.3 }, { k: "w", t: "goed.", s: 1.5, e: 2, c: 1 }] },
        { id: "b", speaker: "S1", start: 3, end: 4, items: [{ k: "w", t: "Mooi.", s: 3, e: 4, c: 1 }] },
      ],
    };
    const back = resyncTranscript([`R01: Ja [${name}: hm-hm] goed.`, `${name}: Mooi.`], t).transcript;
    expect(back.paragraphs[0].items.map((it) => (it.k === "b" ? it.sp : it.k))).toEqual(["w", "S1", "w"]);
  });

  it("keeps every word's time where two people talk at once", () => {
    // As the app writes it with a microphone each: the interrupted turn is split, and what Anna says
    // on (from 12.2 s) stands after the interruption (12.1-15.2 s).
    const say = (line: string, at: number): Item[] => line.split(" ").map((t, i) => ({ k: "w", t, s: Math.round((at + i * 0.4) * 10) / 10, e: Math.round((at + i * 0.4 + 0.3) * 10) / 10, c: 1 }));
    const turn = (id: string, speaker: string, line: string, at: number): Paragraph => {
      const items = say(line, at);
      return { id, speaker, start: at, end: (items[items.length - 1] as { e: number }).e, items };
    };
    const t: Transcript = {
      ...build([], [{ id: "S1", name: "Interviewer" }, { id: "S2", name: "Anna" }]),
      paragraphs: [
        turn("a", "S2", "Toen werd mijn moeder ziek", 10),
        turn("b", "S1", "Sorry was dat voor of na corona dan?", 12.1),
        turn("c", "S2", "thuis en moest ik iedere dag vroeg naar huis toe.", 12.2),
      ],
    };
    const lines = ["Anna: Toen werd mijn moeder ziek", "Interviewer: Sorry was dat voor of na corona dan?", "Anna: thuis en moest ik iedere dag vroeg naar huis toe."];
    const back = resyncTranscript(lines, t);
    expect(back.matched).toBe(back.words);
    expect(back.transcript.paragraphs.map((p) => p.items)).toEqual(t.paragraphs.map((p) => p.items));
    // A corrected first word of the turn that goes on: right before the next word, not after the interruption.
    const [first, second] = resyncTranscript([lines[0], lines[1], lines[2].replace("thuis en", "Thuisgekomen")], t).transcript.paragraphs[2].items as Extract<Item, { k: "w" }>[];
    expect(second).toMatchObject({ t: "moest", s: 13 });
    expect(first.s).toBeGreaterThan(12.1);
    expect(first.e).toBeLessThanOrEqual(13);
  });
});
