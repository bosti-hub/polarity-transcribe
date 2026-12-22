import { describe, expect, it } from "vitest";
import { anonymizeCodes, anonymizePieces, anonymizeText, anonymizeTranscript, findDetails, mergeRules, placeholderFor, pseudonymSpans } from "./anonymize";
import { buildFragments, codedRowsCsv, passageText, pseudonymisedPassage } from "./coding";
import type { Item, Transcript } from "./types";

const w = (t: string, s: number): Item => ({ k: "w", t, s, e: s + 0.4, c: 0.9 });

function transcript(...turns: string[]): Transcript {
  return {
    version: 1,
    language: "nl",
    duration: 60,
    speakers: [
      { id: "S1", name: "Interviewer" },
      { id: "S2", name: "Alex" },
    ],
    paragraphs: turns.map((text, i) => ({
      id: `p${i}`,
      speaker: i % 2 ? "S2" : "S1",
      start: i * 10,
      end: i * 10 + 5,
      items: text.split(" ").map((t, k) => w(t, i * 10 + k * 0.5)),
    })),
  };
}

describe("rules", () => {
  it("merges interview and study rules, longest first, without duplicates", () => {
    const rules = mergeRules([{ find: "Jan", replace: "[A]" }], [{ find: "jan", replace: "[B]" }, { find: "Jan de Vries", replace: "[C]" }, { find: " ", replace: "x" }]);
    expect(rules).toEqual([
      { find: "Jan de Vries", replace: "[C]" },
      { find: "Jan", replace: "[A]" },
    ]);
  });

  it("replaces whole words only, case-insensitively", () => {
    const counts: number[] = [];
    expect(anonymizeText("Jan, jan en Janssen", [{ find: "Jan", replace: "[naam]" }], counts)).toBe("[naam], [naam] en Janssen");
    expect(counts).toEqual([2]);
  });

  it("replaces in one pass so earlier replacements are not re-matched by later rules", () => {
    const rules = [
      { find: "Jan", replace: "[collega 1]" },
      { find: "collega", replace: "[functie]" },
    ];
    const counts: number[] = [];
    expect(anonymizeText("Jan en mijn collega", rules, counts)).toBe("[collega 1] en mijn [functie]");
    expect(counts).toEqual([1, 1]);

    const t = transcript("Jan-collega werkt hier.");
    const res = anonymizeTranscript(t, rules);
    expect(res.transcript.paragraphs[0].items.map((i) => (i.k === "w" ? i.t : "")).join(" ")).toBe("[collega 1]-[functie] werkt hier.");
    expect(res.counts).toEqual([1, 1]);
  });
});

describe("anonymizeTranscript", () => {
  it("replaces names across words, keeps punctuation and timing, and renames speakers", () => {
    const t = transcript("Ik werk met Jan de Vries, hij komt uit Zuyderland.", "Ja, Alex hier.");
    const rules = mergeRules([], [
      { find: "Jan de Vries", replace: "[collega 1]" },
      { find: "Zuyderland", replace: "[ziekenhuis]" },
      { find: "Alex", replace: "[R01]" },
    ]);
    const { transcript: out, counts } = anonymizeTranscript(t, rules);
    const words = out.paragraphs[0].items.map((i) => (i.k === "w" ? i.t : "")).join(" ");
    expect(words).toBe("Ik werk met [collega 1], hij komt uit [ziekenhuis].");
    const merged = out.paragraphs[0].items[3];
    expect(merged).toMatchObject({ k: "w", t: "[collega 1],", s: 1.5 });
    expect(merged.k === "w" && merged.e).toBeCloseTo(2.9);
    expect(out.speakers[1].name).toBe("[R01]");
    expect(out.paragraphs[1].items.map((i) => (i.k === "w" ? i.t : "")).join(" ")).toBe("Ja, [R01] hier.");
    expect(counts).toEqual([1, 1, 2]);
    // The original is untouched.
    expect(t.paragraphs[0].items).toHaveLength(10);
  });
});

describe("pseudonymisation check", () => {
  const none = { glossary: [], rules: [], keep: [] };

  it("finds names mid-sentence, dates, years, numbers, e-mail and phone numbers", () => {
    const t = transcript(
      "Toen zei Jan de Vries dat Petra het wist.",
      "Op 12 maart 2023 belde ik 06-12345678 en mailde jan@example.nl over 3512 JE.",
      "In 2019 werkte ik bij Zuyderland, dossier 4471923.",
    );
    const found = findDetails(t, { ...none, glossary: ["Zuyderland", "Leuven"] });
    const terms = Object.fromEntries(found.map((c) => [c.term, c.kind]));
    expect(terms["Jan de Vries"]).toBe("name");
    expect(terms["Petra"]).toBe("name");
    expect(terms["12 maart 2023"]).toBe("date");
    expect(terms["2019"]).toBe("year");
    expect(terms["06-12345678"]).toBe("phone");
    expect(terms["jan@example.nl"]).toBe("email");
    expect(terms["3512 JE"]).toBe("postcode");
    expect(terms["4471923"]).toBe("number");
    expect(terms["Zuyderland"]).toBeDefined();
    // Not in the text, so not asked about; sentence starts are not names.
    expect(terms["Leuven"]).toBeUndefined();
    expect(terms["Toen"]).toBeUndefined();
    expect(terms["Op"]).toBeUndefined();
    // In the order they occur.
    expect(found.map((d) => d.term).slice(0, 3)).toEqual(["Jan de Vries", "Petra", "12 maart 2023"]);
    // Digits inside a phone number are not reported a second time as a plain number.
    expect(terms["12345678"]).toBeUndefined();
  });

  it("finds Belgian and international phone numbers and postcodes without flagging plain dates", () => {
    const t = transcript(
      "Bel +32 (0)16 32 40 00 of 016/32.40.00 of +32 475 12 34 56 op 05-03-2026.",
      "Adres: B-3000, postcode 9000 of SW1A 1AA, niet 3000 euro.",
    );
    const terms = Object.fromEntries(findDetails(t, none).map((d) => [d.term, d.kind]));
    expect(terms["+32 (0)16 32 40 00"]).toBe("phone");
    expect(terms["016/32.40.00"]).toBe("phone");
    expect(terms["+32 475 12 34 56"]).toBe("phone");
    expect(terms["05-03-2026"]).toBe("date");
    expect(terms["B-3000"]).toBe("postcode");
    expect(terms["9000"]).toBe("postcode");
    expect(terms["SW1A 1AA"]).toBe("postcode");
    expect(terms["3000"]).toBeUndefined();
  });

  it("reads the speakers' names and what exports show besides the text", () => {
    const t = transcript("Hoe gaat het?", "Goed, dank je.");
    t.speakers = [
      { id: "S1", name: "Spreker 1" },
      { id: "S2", name: "Petra de Vries" },
      { id: "S3", name: "Kees" },
    ];
    const outside = [
      { text: "Interview Petra de Vries 12 maart 2024", where: "title" },
      { text: "Ruzie met Bakker", where: "codebook" },
    ];
    const found = findDetails(t, { ...none, outside, speakerWhere: "speaker" });
    // Never said, but in every export's labels and the title; "Kees" never speaks, "Spreker 1" is a role.
    expect(found.map((d) => [d.term, d.count, d.outside])).toEqual([
      ["Petra de Vries", 0, ["speaker", "title"]],
      ["12 maart 2024", 0, ["title"]],
      ["Bakker", 0, ["codebook"]],
    ]);
    // A rule takes it out of the labels and the title too; without speakerWhere the labels are not read.
    const rules = [{ find: "Petra de Vries", replace: "[naam 1]" }];
    expect(findDetails(t, { ...none, rules, outside, speakerWhere: "speaker" }).map((d) => d.term)).toEqual(["12 maart 2024", "Bakker"]);
    expect(findDetails(t, none)).toEqual([]);
  });

  it("in German, leaves out nouns after an article but finds names", () => {
    const t = { ...transcript("Dann hat meine Kollegin Anna Schmidt mit dem neuen Team in Köln gesprochen."), language: "de" };
    expect(findDetails(t, none).map((d) => d.term)).toEqual(["Anna Schmidt", "Köln"]);
  });

  it("leaves out discourse words and words mostly written in lower case", () => {
    const t = transcript("Welkom Alex. Ja, ik woon in Delft.", "Nou, Ja, ik werk bij de UvA. Mijn vader ook, en vader zegt dat Vader trots is.");
    // "Ja" is a discourse word; "vader" is written in lower case more often than not.
    expect(findDetails(t, none).map((d) => [d.term, d.kind])).toEqual([
      ["Alex", "name"],
      ["Delft", "name"],
      ["UvA", "name"],
    ]);
  });

  it("counts only what the rules leave, and skips kept terms", () => {
    const t = transcript("Toen zei Petra dat Jan het wist, en Jan de Vries ook.", "Ik woon in Delft.");
    const found = findDetails(t, {
      glossary: [],
      rules: [{ find: "petra", replace: "[x]" }, { find: "Jan de Vries", replace: "[y]" }],
      keep: ["delft"],
    });
    expect(found.map((d) => [d.term, d.count])).toEqual([["Jan", 1]]);
  });

  it("offers numbered placeholders in the interview language", () => {
    const rules = [{ find: "Jan", replace: "[naam 1]" }, { find: "Petra", replace: "[naam 2]" }];
    expect(placeholderFor("name", "nl", rules)).toBe("[naam 3]");
    expect(placeholderFor("term", "en")).toBe("[name 1]");
    expect(placeholderFor("date", "en", rules)).toBe("[date]");
  });
});

describe("pseudonymSpans", () => {
  const w = (t: string, s: number, e: number) => ({ k: "w" as const, t, s, e, c: 1 });
  const t = {
    paragraphs: [
      { id: "a", speaker: "S1", start: 0, end: 6, items: [w("Ik", 0, 0.3), w("sprak", 0.3, 0.8), w("Jan", 0.8, 1.1), w("de", 1.1, 1.2), w("Vries", 1.2, 1.6), w("en", 1.7, 1.8), w("jan.", 1.8, 2.1)] },
      { id: "b", speaker: "S2", start: 10, end: 12, items: [w("Jan", 10, 10.4)] },
    ],
  };
  const rules = mergeRules([{ find: "Jan de Vries", replace: "[A]" }, { find: "Jan", replace: "[B]" }], []);

  it("gives the times of every match, multi-word ones as one span", () => {
    expect(pseudonymSpans(t, rules, 0, 6)).toEqual([
      [0.8, 1.6],
      [1.8, 2.1],
    ]);
  });

  it("only returns spans inside the fragment", () => {
    expect(pseudonymSpans(t, rules, 9, 13)).toEqual([[10, 10.4]]);
    expect(pseudonymSpans(t, [], 0, 13)).toEqual([]);
  });

  it("beeps a name typed by hand over the gap it was said in", () => {
    const mareike = mergeRules([{ find: "Mareike", replace: "[naam 1]" }], []);
    // "mag rijke" (2.0-2.9 s) retyped as "Mareike" keeps the first word's time only.
    const retyped = { paragraphs: [{ id: "a", speaker: "S1", start: 0, end: 5, items: [w("Ik", 1.5, 1.9), w("Mareike", 2, 2.3), w("zei", 2.9, 3.2)] }] };
    expect(pseudonymSpans(retyped, mareike, 0, 5)).toEqual([[1.9, 2.9]]);
    // Typed where nothing was recognised: no time of its own.
    const typed = { paragraphs: [{ id: "a", speaker: "S1", start: 0, end: 9, items: [w("Ik", 1.5, 1.9), w("Mareike", 1.9, 1.9), w("zei", 2.8, 3.2)] }] };
    expect(pseudonymSpans(typed, mareike, 0, 9)).toEqual([[1.9, 2.8]]);
    // At most 4 s each way, also as the first word of a turn.
    const alone = { paragraphs: [{ id: "a", speaker: "S1", start: 0, end: 20, items: [w("Mareike", 6, 6), w("zei", 15, 15.3)] }] };
    expect(pseudonymSpans(alone, mareike, 0, 20)).toEqual([[2, 10]]);
  });

  it("beeps a name typed in a phrase over the whole gap, not only the time of the first word", () => {
    const mareike = mergeRules([{ find: "Mareike", replace: "[naam 1]" }], []);
    const said = (...items: ReturnType<typeof w>[]) => ({ paragraphs: [{ id: "a", speaker: "S1", start: 0, end: 9, items }] });
    // "maar rijke tante" (2.0-4.0 s) retyped as "dat Mareike toen": all three keep the first word's time.
    expect(pseudonymSpans(said(w("Ik", 1.5, 1.9), w("dat", 2, 2.4), w("Mareike", 2, 2.4), w("toen", 2, 2.4), w("zei", 4, 4.3)), mareike, 0, 9)).toEqual([[1.9, 4]]);
    // Typed where nothing was recognised: none of them has a time.
    expect(pseudonymSpans(said(w("Ik", 1.5, 1.9), w("dat", 1.9, 1.9), w("Mareike", 1.9, 1.9), w("toen", 1.9, 1.9), w("zei", 4, 4.3)), mareike, 0, 9)).toEqual([[1.9, 4]]);
  });

  it("matches multi-word names across fillers, drops empty replacements, and avoids trailing dots on emails", () => {
    const withFiller: import("./types").Transcript = {
      version: 1,
      language: "nl",
      duration: 10,
      speakers: [
        { id: "S1", name: "Interviewer" },
        { id: "S2", name: "Sanne" },
      ],
      paragraphs: [
        {
          id: "p1",
          speaker: "S1",
          start: 0,
          end: 5,
          items: [
            { k: "w", t: "Jan", s: 0, e: 0.4, c: 1 },
            { k: "w", t: "[uhm]", s: 0.5, e: 0.8, c: 1, f: true },
            { k: "w", t: "de", s: 0.9, e: 1.0, c: 1 },
            { k: "w", t: "Vries", s: 1.0, e: 1.4, c: 1 },
            { k: "w", t: "mailde", s: 1.5, e: 1.8, c: 1 },
            { k: "w", t: "jan@example.com.", s: 1.9, e: 2.5, c: 1 },
            { k: "b", sp: "S2", t: "bij Philips", s: 2.6, e: 3.0 },
            { k: "n", t: "[wijst naar Utrecht]", s: 3.1 },
          ],
        },
      ],
    };
    const found = findDetails(withFiller, { glossary: [], rules: [], keep: [] });
    expect(found.map((d) => [d.term, d.kind])).toContainEqual(["jan@example.com", "email"]);
    expect(found.map((d) => [d.term, d.kind])).toContainEqual(["Philips", "name"]);
    expect(found.map((d) => [d.term, d.kind])).toContainEqual(["Utrecht", "name"]);

    const anon = anonymizeTranscript(withFiller, [
      { find: "Jan de Vries", replace: "[naam 1]" },
      { find: "mailde", replace: "" },
    ]).transcript;
    const words = anon.paragraphs[0].items.filter((it) => it.k === "w");
    expect(words.map((w) => w.t)).toEqual(["[naam 1]", "[uhm]", "jan@example.com."]);
    expect(pseudonymSpans(withFiller, [{ find: "Jan de Vries", replace: "[naam 1]" }], 0, 5)).toEqual([[0, 1.4]]);
  });
});

describe("names with a filler, pause, note or listening sound inside", () => {
  const rules = mergeRules([], [
    { find: "Jan de Vries", replace: "[naam 1]" },
    { find: "Petra Jansen", replace: "[naam 2]" },
  ]);
  const t: Transcript = {
    version: 1,
    language: "nl",
    duration: 10,
    speakers: [
      { id: "S1", name: "Interviewer" },
      { id: "S2", name: "Petra Jansen" },
    ],
    paragraphs: [
      {
        id: "p1",
        speaker: "S1",
        start: 0,
        end: 6,
        items: [
          { k: "w", t: "Ik", s: 0, e: 0.3, c: 1 },
          { k: "w", t: "sprak", s: 0.3, e: 0.7, c: 1 },
          { k: "w", t: "Jan", s: 0.8, e: 1.1, c: 1 },
          { k: "w", t: "[uhm]", s: 1.2, e: 1.5, c: 1, f: true },
          { k: "w", t: "de", s: 1.6, e: 1.7, c: 1 },
          { k: "p", s: 1.7, e: 3.7 },
          { k: "w", t: "Vries.", s: 3.7, e: 4.1, c: 1 },
          { k: "b", sp: "S2", t: "ja", s: 4.2, e: 4.4 },
        ],
      },
    ],
  };

  it("are pseudonymised in plain text as in the transcript export (quotes)", () => {
    // A quote is the editor's text of the selection, fillers and tags included.
    expect(anonymizeText("Ik sprak Jan [uhm] de Vries.", rules)).toBe("Ik sprak [naam 1] [uhm].");
    expect(anonymizeText("Jan [stilte 2.0s] de [lacht] Vries", rules)).toBe("[naam 1] [stilte 2.0s] [lacht]");
    // A listening sound inside the name is kept, and a name in it is replaced too.
    const counts = rules.map(() => 0);
    expect(anonymizeText("jan [Petra Jansen: ja] de vries", rules, counts)).toBe("[naam 1] [[naam 2]: ja]");
    expect(counts).toEqual([1, 1]);
    // Only bracketed tokens are skipped: other words between still keep the name apart.
    expect(anonymizeText("Jan en de Vries", rules)).toBe("Jan en de Vries");
    // An empty replacement leaves the kept tokens without a leading space.
    expect(anonymizeText("Jan [uhm] de Vries", [{ find: "Jan de Vries", replace: "" }])).toBe("[uhm]");
  });

  it("are pseudonymised in coded passages and in fragments for a language model", () => {
    const passage = passageText(t, 0, 5);
    expect(passage).toContain("Jan [uhm] de Vries.");
    expect(anonymizeText(passage, rules)).toBe("Ik sprak [naam 1] [uhm]. [[naam 2]: ja]");
    const [fragment] = buildFragments(t);
    expect(anonymizeText(fragment.text, rules)).toBe("Ik sprak [naam 1] [uhm] [stilte 2.0s]. [[naam 2]: ja]");
    // The same words as the transcript export gives.
    const exported = anonymizeTranscript(t, rules).transcript;
    expect(passageText(exported, 0, 5)).not.toMatch(/Jan|Vries|Petra/);
  });

  it("are pseudonymised when the filler has punctuation, as the recogniser writes it", () => {
    expect(anonymizeText("Ik sprak Jan [uhm], de Vries zei ze.", rules)).toBe("Ik sprak [naam 1] [uhm], zei ze.");
    expect(anonymizeText("Jan [eh]... de [stilte 1.0s] Vries", rules)).toBe("[naam 1] [eh]... [stilte 1.0s]");
    // A listening sound of a speaker who is named by a placeholder.
    expect(anonymizeText("Jan [[I]: hm-hm] de Vries", rules)).toBe("[naam 1] [[I]: hm-hm]");
  });

  it("are pseudonymised in a passage that starts or ends halfway through them", () => {
    expect(anonymizePieces(["Ik sprak Jan", "de Vries, en Jan de", "Vries zei"], rules)).toEqual(["Ik sprak [naam 1]", "[naam 1], en [naam 1]", "[naam 1] zei"]);
    expect(anonymizePieces(["Ik sprak Jan", "en de Vries"], rules)).toEqual(["Ik sprak Jan", "en de Vries"]);
    const said = transcript("Ik sprak Jan de Vries gisteren nog");
    // From "de" (1.5 s) to "gisteren" (2.9 s).
    expect(pseudonymisedPassage(said, 1.5, 2.9, passageText(said, 1.5, 2.9), rules)).toBe("[naam 1] gisteren");
    expect(pseudonymisedPassage(said, 0, 1.4, passageText(said, 0, 1.4), rules)).toBe("Ik sprak [naam 1]");
    expect(pseudonymisedPassage(said, 0, 1.4, "Ik sprak Jan", [])).toBe("Ik sprak Jan");
  });

  it("also skips a bracketed word in the transcript's own words", () => {
    const words = transcript("Toen zei Jan [onverstaanbaar] de Vries dat").paragraphs[0].items;
    const out = anonymizeTranscript({ ...t, paragraphs: [{ ...t.paragraphs[0], items: words }] }, rules).transcript;
    expect(out.paragraphs[0].items.map((i) => (i.k === "w" ? i.t : "")).join(" ")).toBe("Toen zei [naam 1] [onverstaanbaar] dat");
    expect(pseudonymSpans({ paragraphs: [{ ...t.paragraphs[0], items: words }] }, rules, 0, 10)).toEqual([[1, 2.9]]);
  });
});

describe("names written another way that looks the same", () => {
  const rules = [{ find: "José Peeters", replace: "[naam 1]" }, { find: "O'Brien", replace: "[naam 2]" }, { find: "Anne-Marie", replace: "[naam 3]" }];

  it("are found with their accents stored apart, as macOS writes file names", () => {
    const title = "Interview José Peeters".normalize("NFD");
    expect(title).not.toBe("Interview José Peeters");
    expect(anonymizeText(title, rules)).toBe("Interview [naam 1]");
    expect(anonymizeText("Interview José Peeters", [{ find: "josé".normalize("NFD"), replace: "[X]" }])).toBe("Interview [X] Peeters");
    // Another name that only starts the same is left alone, whichever way it is written.
    for (const form of ["NFC", "NFD"]) expect(anonymizeText("René".normalize(form), [{ find: "Rene", replace: "[X]" }])).toBe("René".normalize(form));
  });

  it("are found with the apostrophes and hyphens Word types", () => {
    expect(anonymizeText("O’Brien en Anne‑Marie", rules)).toBe("[naam 2] en [naam 3]");
  });

  it("are listed by the check, once", () => {
    const found = findDetails(transcript("Dit is José".normalize("NFD")), { glossary: ["José"], rules: [], keep: [], outside: [{ text: "Met José".normalize("NFD"), where: "titel" }] });
    expect(found.map((d) => [d.term.normalize("NFC"), d.count, d.outside])).toEqual([["José", 1, ["titel"]]]);
  });
});

describe("codes in exports", () => {
  it("are pseudonymised in the coded-passages CSV", () => {
    const codes = [
      { id: "c1", name: "Contact met Jan de Vries", description: "Wat Jan zegt", color: 0, memo: "", parent: undefined },
      { id: "c2", name: "Steun", description: "", color: 1, memo: "Jan", parent: "c1" },
    ];
    const row = { projectId: "p", code: "c2", participant: "R01", interview: "Interview", date: "2026-12-01", s: 3, time: "0:03", speaker: "R01", text: "[naam 1] hielp.", memo: "" };
    const rules = mergeRules([], [{ find: "Jan de Vries", replace: "[naam 1]" }, { find: "Jan", replace: "[naam 2]" }]);
    const safe = anonymizeCodes(codes, rules);
    expect(safe.map((c) => [c.name, c.description, c.memo])).toEqual([
      ["Contact met [naam 1]", "Wat [naam 2] zegt", ""],
      ["Steun", "", "[naam 2]"],
    ]);
    expect(codedRowsCsv([row], safe, "nl")).toContain("Contact met [naam 1] / Steun");
    expect(codedRowsCsv([row], safe, "nl")).not.toContain("Jan");
    expect(anonymizeCodes(codes, [])).toBe(codes);
  });
});

describe("fillers", () => {
  it("also pseudonymises the text of a filler, in case a word was saved as one", () => {
    // Before 1.0, a word typed right after a filler was saved as part of the filler.
    const t: Transcript = {
      ...transcript("Ik sprak met"),
      paragraphs: [
        {
          id: "p1",
          speaker: "S2",
          start: 0,
          end: 5,
          items: [w("Ik", 0), w("sprak", 0.5), w("met", 1), { k: "w", t: "[uhm],", s: 1.5, e: 1.9, c: 1, f: true }, { k: "w", t: "Jan", s: 2, e: 2.4, c: 1, f: true }, w("gisteren.", 3)],
        },
      ],
    };
    const rules = [{ find: "Jan", replace: "[naam 1]" }];
    const anon = anonymizeTranscript(t, rules);
    expect(anon.transcript.paragraphs[0].items.map((it) => (it.k === "w" ? it.t : it.k))).toEqual(["Ik", "sprak", "met", "[uhm],", "[naam 1]", "gisteren."]);
    expect(anon.counts).toEqual([1]);
    expect(pseudonymSpans(t, rules, 0, 5)).toEqual([[2, 2.4]]);
    expect(findDetails(t, { glossary: ["Jan"], rules: [], keep: [] }).map((d) => d.term)).toContain("Jan");
  });

  it("checks names of speakers who appear only in inline backchannels", () => {
    const t: Transcript = {
      ...transcript("Ik vertel mijn verhaal."),
      speakers: [
        { id: "S1", name: "Interviewer" },
        { id: "S2", name: "Hendrik" },
      ],
      paragraphs: [
        {
          id: "p1",
          speaker: "S1",
          start: 0,
          end: 4,
          items: [w("Ik", 0), w("vertel", 1), { k: "b", sp: "S2", t: "ja", s: 2, e: 2.3 }, w("verder.", 3)],
        },
      ],
    };
    const found = findDetails(t, { glossary: [], rules: [], keep: [], speakerWhere: "Spreker" });
    expect(found.map((d) => d.term)).toContain("Hendrik");
  });
});
