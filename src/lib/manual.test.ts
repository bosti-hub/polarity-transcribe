import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import type { Item, Transcript } from "./types";
import { docxParagraphs, manualTranscript, parseTime, parseTurns, readTranscriptFile, syncTranscript, textParagraphs } from "./manual";
import { paragraphText } from "./transcript";

/** A minimal Word document with the given body XML. */
function docx(body: string): Uint8Array {
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;
  return zipSync({ "word/document.xml": strToU8(xml), "[Content_Types].xml": strToU8("<Types/>") });
}
const p = (...runs: string[]) => `<w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr>${runs.join("")}</w:p>`;
const r = (text: string, bold = false) => `<w:r>${bold ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t xml:space="preserve">${text}</w:t></w:r>`;

describe("reading Word documents", () => {
  it("reads paragraphs, keeps inserted and drops deleted text, and joins split runs", () => {
    const bytes = docx(
      p(r("Interview 2:", true)) +
        p(r("I: So do you "), r("remember")) +
        p(r("R02: First time, "), `<w:del w:id="1" w:author="x"><w:r><w:delText>like </w:delText></w:r></w:del>`, `<w:ins w:id="2" w:author="x">${r("really ")}</w:ins>`, r("yes &amp; no.")) +
        p() +
        p(r("Line one"), "<w:r><w:br/></w:r>", r("line two")),
    );
    expect(docxParagraphs(bytes)).toEqual(["Interview 2:", "I: So do you remember", "R02: First time, really yes & no.", "", "Line one", "line two"]);
  });

  it("keeps text moved with track changes once, at its new place", () => {
    const bytes = docx(
      p(r("Anna: Ik ging naar huis. "), `<w:moveFrom w:id="1" w:author="x"><w:r><w:t>Daarna sliep ik.</w:t></w:r></w:moveFrom>`) +
        p(r("Interviewer: En toen? "), `<w:moveTo w:id="2" w:author="x"><w:r><w:t>Daarna sliep ik.</w:t></w:r></w:moveTo>`),
    );
    expect(docxParagraphs(bytes)).toEqual(["Anna: Ik ging naar huis.", "Interviewer: En toen? Daarna sliep ik."]);
  });

  it("reads a table row as one line with its cells separated by tabs", () => {
    const cell = (t: string) => `<w:tc><w:tcPr/>${p(r(t))}</w:tc>`;
    const bytes = docx(`<w:tbl><w:tblGrid/><w:tr>${cell("00:01:23")}${cell("I")}${cell("How are you?")}</w:tr><w:tr>${cell("00:01:26")}${cell("R")}${cell("Fine.")}</w:tr></w:tbl>`);
    expect(docxParagraphs(bytes)).toEqual(["00:01:23\tI\tHow are you?", "00:01:26\tR\tFine."]);
  });

  it("reads several turns in one cell as lines of their own", () => {
    const cell = (...t: string[]) => `<w:tc><w:tcPr/>${t.map((x) => p(r(x))).join("")}</w:tc>`;
    const row = (...c: string[]) => `<w:tbl><w:tblGrid/><w:tr>${c.join("")}</w:tr></w:tbl>`;
    expect(docxParagraphs(docx(row(cell("1", "2"), cell("I: Hoe gaat het?", "R: Goed.", "I: Echt?"), cell("welzijn"))))).toEqual(["I: Hoe gaat het?", "R: Goed.", "I: Echt?", "welzijn"]);
    // One turn whose text has colons stays one turn.
    expect(docxParagraphs(docx(row(cell("0:05"), cell("R"), cell("Twee dingen: werk.", "En dan: thuis."))))).toEqual(["0:05\tR\tTwee dingen: werk. En dan: thuis."]);
  });

  it("reads a text file with a byte order mark and Windows line ends", () => {
    expect(textParagraphs(strToU8("﻿I: Hallo\r\nR: Dag\r\n"))).toEqual(["I: Hallo", "R: Dag", ""]);
  });

  it("reads text files that are not UTF-8: Word's plain text (Windows-1252), UTF-16, and old Mac line ends", () => {
    const text = "I: Hoe ging het, René?\r\nR: Eén keer “goed” – €5, naïef.";
    const lines = text.split("\r\n");
    const windows: Record<string, number> = { "“": 0x93, "”": 0x94, "–": 0x96, "€": 0x80 };
    expect(textParagraphs(Uint8Array.from(text, (ch) => windows[ch] ?? ch.charCodeAt(0)))).toEqual(lines);
    const utf16 = (big: boolean) => {
      const out = new Uint8Array(2 * text.length + 2);
      const view = new DataView(out.buffer);
      [..."\ufeff" + text].forEach((ch, i) => view.setUint16(2 * i, ch.charCodeAt(0), !big));
      return out;
    };
    expect(textParagraphs(utf16(false))).toEqual(lines);
    expect(textParagraphs(utf16(true))).toEqual(lines);
    expect(textParagraphs(strToU8(text.replace("\r\n", "\r")))).toEqual(lines);
    // UTF-8 with one damaged byte stays UTF-8.
    const damaged = strToU8("René één naïef x");
    damaged[damaged.length - 1] = 0xff;
    expect(textParagraphs(damaged)).toEqual(["René één naïef \ufffd"]);
  });

  it("takes the backslashes of a Markdown export out of the text", () => {
    expect(readTranscriptFile("a.md", strToU8("**R01**: jan\\_de\\_vries@mail.be \\<5%"))).toEqual(["**R01**: jan_de_vries@mail.be <5%"]);
    expect(readTranscriptFile("a.txt", strToU8("R01: C:\\_map"))).toEqual(["R01: C:\\_map"]);
  });

  it("reads a document whose text is another part than word/document.xml (Word for the web)", () => {
    const xml = `<w:document xmlns:w="x"><w:body>${p(r("I: Hallo"))}</w:body></w:document>`;
    const rels = `<Relationships><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="/word/document2.xml"/></Relationships>`;
    expect(docxParagraphs(zipSync({ "_rels/.rels": strToU8(rels), "word/document2.xml": strToU8(xml) }))).toEqual(["I: Hallo"]);
  });

  it("keeps non-breaking hyphens, and reads a text box once, after its paragraph", () => {
    expect(docxParagraphs(docx(p(r("R: mijn e"), "<w:r><w:noBreakHyphen/><w:t>mail</w:t></w:r>")))).toEqual(["R: mijn e-mail"]);
    const box = `<w:txbxContent>${p(r("Kader"))}</w:txbxContent>`;
    const drawn = `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><wps:txbx>${box}</wps:txbx></mc:Choice><mc:Fallback><v:textbox>${box}</v:textbox></mc:Fallback></mc:AlternateContent></w:r>`;
    expect(docxParagraphs(docx(p(r("R: Goed hoor,"), drawn, r(" dank je.")) + p(r("I: En verder?"))))).toEqual(["R: Goed hoor, dank je.", "Kader", "I: En verder?"]);
  });
});

describe("turns", () => {
  it("finds the speakers and keeps the heading apart", () => {
    const doc = parseTurns([
      "Interview 2:",
      "Datum: 18 november 2026",
      "Interviewer: Iemand Anders",
      "",
      "I: So do you remember the first time?",
      "R02: First time? Or just any kind of?",
      "I: Whatever counts for you: anything.",
      "R02: I think it started early.",
      "And then it went on.",
    ]);
    expect(doc.header).toEqual(["Interview 2:", "Datum: 18 november 2026", "Interviewer: Iemand Anders"]);
    expect(doc.labels).toEqual(["I", "R02"]);
    expect(doc.turns.map((t) => [t.label, t.text])).toEqual([
      ["I", "So do you remember the first time?"],
      ["R02", "First time? Or just any kind of?"],
      ["I", "Whatever counts for you: anything."],
      ["R02", "I think it started early."],
      ["R02", "And then it went on."],
    ]);
  });

  it("reads times before, after or at the end of a label", () => {
    const doc = parseTurns(["[00:01:23] I: Hoe gaat het?", "R [0:05]: Goed.", "I: En verder? #00:02:10-4#", "Speaker 1 [1:02:03]: Ja.", "Speaker 1 [1:02:09]: Nee."]);
    expect(doc.turns.map((t) => [t.label, t.text, t.time])).toEqual([
      ["I", "Hoe gaat het?", 83],
      ["R", "Goed.", 5],
      ["I", "En verder?", 130.4],
      ["Speaker 1", "Ja.", 3723],
      ["Speaker 1", "Nee.", 3729],
    ]);
    // "R" occurs once, but after the first turn and looking like a speaker code.
    expect(doc.labels).toEqual(["I", "R", "Speaker 1"]);
  });

  it("reads a time right after the colon, and takes known speakers even when they speak once", () => {
    const lines = ["Interviewer: [0:02] Hoe gaat het?", "Anna: (0:05) Goed.", "Interviewer: Mooi.", "Anna: Ja.", "Partner: Ze doet het goed hoor."];
    const unknown = parseTurns(lines);
    expect(unknown.turns.map((t) => [t.label, t.text, t.time])).toEqual([
      ["Interviewer", "Hoe gaat het?", 2],
      ["Anna", "Goed.", 5],
      ["Interviewer", "Mooi.", undefined],
      ["Anna", "Ja.", undefined],
      // Once, without a time and not like a speaker code: part of the text.
      ["Anna", "Partner: Ze doet het goed hoor.", undefined],
    ]);
    const known = parseTurns(lines, ["Interviewer", "Anna", "Partner"]);
    expect(known.labels).toEqual(["Interviewer", "Anna", "Partner"]);
    expect(known.turns[4]).toEqual({ label: "Partner", text: "Ze doet het goed hoor." });
  });

  it("reads tab-separated rows with a time, a speaker and the text", () => {
    const doc = parseTurns(["00:01:23\tI\tHow are you?", "00:01:26\tR\tFine.", "00:01:30\tI\tGood."]);
    expect(doc.turns.map((t) => [t.label, t.text, t.time])).toEqual([
      ["I", "How are you?", 83],
      ["R", "Fine.", 86],
      ["I", "Good.", 90],
    ]);
  });

  it("takes a text without speakers as one speaker's paragraphs", () => {
    const doc = parseTurns(["Een lezing over werkdruk.", "", "Tweede alinea."]);
    expect(doc.labels).toEqual([]);
    expect(doc.turns.map((t) => t.text)).toEqual(["Een lezing over werkdruk.", "Tweede alinea."]);
  });

  it("reads turn numbers and times of a text without speakers as numbers and times, not as words", () => {
    const doc = parseTurns(["1. *(0:02)* Welkom bij dit college.", "2. *(0:09)* Vandaag werkdruk.", "3. [0:15] En verder.", "Een alinea erbij.", "5. (1:02:03) Tot slot.", "Dag. #00:01:10-2#"]);
    expect(doc.turns.map((t) => [t.text, t.time])).toEqual([
      ["Welkom bij dit college.", 2],
      ["Vandaag werkdruk.", 9],
      ["En verder.", 15],
      ["Een alinea erbij.", undefined],
      ["Tot slot.", 3723],
      ["Dag.", 70.2],
    ]);
    // A numbered list in a text is not a numbered export: its numbers stay.
    const list = parseTurns(["Drie punten vandaag.", "1. Werkdruk.", "2. Verzuim.", "Eerst de werkdruk.", "Dan het verzuim.", "En tot slot de rest."]);
    expect(list.turns.map((t) => t.text).slice(1, 3)).toEqual(["1. Werkdruk.", "2. Verzuim."]);
  });

  it("parses times in the usual notations", () => {
    expect(parseTime("1:02:03")).toBe(3723);
    expect(parseTime("02:03")).toBe(123);
    expect(parseTime("00:02:03-4")).toBeCloseTo(123.4);
    expect(parseTime("00:02:03.25")).toBeCloseTo(123.25);
    expect(parseTime("twee")).toBeNull();
  });
});

describe("transcript from turns", () => {
  it("makes words, fillers, annotations, pauses and listening sounds, with times at a speaking pace", () => {
    const doc = parseTurns(["I: [u-huh], right. [lacht]", "R02: Yes [stilte 2.5s] indeed. [I: mm-hmm] Okay #00:00:09-1#", "I: Thanks."]);
    const t = manualTranscript(doc, "en");
    expect(t.speakers).toEqual([
      { id: "S1", name: "I" },
      { id: "S2", name: "R02" },
    ]);
    const kinds = t.paragraphs.map((p) => p.items.map((it) => (it.k === "w" ? (it.f ? `f:${it.t}` : it.t) : it.k === "b" ? `b:${it.sp}:${it.t}` : it.k === "n" ? `n:${it.t}` : `p:${(it.e - it.s).toFixed(1)}`)));
    expect(kinds).toEqual([["f:[u-huh],", "right.", "n:[lacht]"], ["Yes", "p:2.5", "indeed.", "b:S1:mm-hmm", "Okay"], ["Thanks."]]);
    // Times go forward, turn after turn.
    const starts = t.paragraphs.map((p) => p.start);
    expect(starts[1]).toBeGreaterThan(t.paragraphs[0].end);
    expect(starts[2]).toBeGreaterThan(t.paragraphs[1].end);
    expect(t.duration).toBeGreaterThan(t.paragraphs[2].end);
  });

  it("uses the times written at the turns when most turns have one", () => {
    const doc = parseTurns(["[00:00:10] I: Hoe gaat het met je?", "[00:00:14] R: Goed.", "[00:00:20] I: Mooi."]);
    const t = manualTranscript(doc, "nl");
    expect(t.paragraphs.map((p) => p.start)).toEqual([10, 14, 20]);
    expect(t.paragraphs[0].end).toBeLessThan(14);
  });
});

describe("linking to the recording", () => {
  const word = (t: string, s: number): Item => ({ k: "w", t, s, e: s + 0.3, c: 0.9 });
  const asr: Transcript = {
    version: 1,
    language: "en",
    duration: 60,
    speakers: [
      { id: "S1", name: "Speaker 1" },
      { id: "S2", name: "Speaker 2" },
    ],
    paragraphs: [
      { id: "a", speaker: "S1", start: 20, end: 22, items: [word("Questions?", 20), word("okay", 21)] },
      { id: "b", speaker: "S2", start: 30, end: 33, items: [word("so", 30), word("do", 30.4), word("you", 30.8), word("remember", 31.2), word("it", 31.6)] },
      { id: "c", speaker: "S1", start: 34, end: 37, items: [word("first", 34), word("time", 34.4), word("like", 34.8), word("videos", 35.2)] },
    ],
  };

  it("gives the typed words the recording's times and keeps the typed text and speakers", () => {
    const manual = manualTranscript(parseTurns(["I: So do you remember? [lacht]", "R02: First time, pornographic videos?", "I: Yes."]), "en");
    const synced = syncTranscript(manual, asr);
    const t = synced.transcript;
    expect(t.speakers.map((s) => s.name)).toEqual(["I", "R02"]);
    expect(t.paragraphs[0].items.map((it) => (it.k === "w" ? [it.t, it.s] : [it.k, it.s]))).toEqual([
      ["So", 30],
      ["do", 30.4],
      ["you", 30.8],
      ["remember?", 31.2],
      ["n", 31.5],
    ]);
    const second = t.paragraphs[1].items as Extract<Item, { k: "w" }>[];
    expect(second.map((w) => w.t)).toEqual(["First", "time,", "pornographic", "videos?"]);
    expect(second[0].s).toBe(34);
    // "pornographic" was not heard: it gets the time between "time" and "videos".
    expect(second[2].s).toBeGreaterThanOrEqual(34.7);
    expect(second[2].e).toBeLessThanOrEqual(35.2);
    expect(t.paragraphs[1].start).toBe(34);
    expect(synced.matched).toBe(7);
    expect(synced.words).toBe(9);
    expect(t.duration).toBe(60);
  });

  it("only changes times: the typed text stays, and what it leaves out is reported, not added", () => {
    const long: Transcript = {
      ...asr,
      duration: 200,
      paragraphs: [
        ...asr.paragraphs,
        { id: "d", speaker: "S2", start: 40, end: 160, items: Array.from({ length: 60 }, (_, k) => word(`extra${k}`, 40 + k * 2)) },
      ],
    };
    const manual = manualTranscript(parseTurns(["I: So do you remember? [lacht]", "R02: First time, like videos?"]), "en");
    const synced = syncTranscript(manual, long);
    const text = (t: Transcript) => t.paragraphs.map((p) => [p.speaker, p.items.map((it) => ("t" in it ? it.t : it.k)).join(" ")]);
    expect(text(synced.transcript)).toEqual(text(manual));
    // Before the first word (20 s, 2 words: too short) nothing; after the last, the 60 extra words.
    expect(synced.missing).toEqual([{ s: 35.5, e: 158.3 }]);
  });

  it("moves times on the old clock to the recording's", () => {
    const manual = manualTranscript(parseTurns(["I: So do you remember?", "R02: First time, like videos?"]), "en");
    const synced = syncTranscript(manual, asr);
    const old = manual.paragraphs[1].items[0] as Extract<Item, { k: "w" }>;
    expect(synced.remap(old.s)).toBeCloseTo(34);
  });

  it("imports Markdown, NVivo timespans, turn-numbered lines, keeps [naam 1] placeholders non-filler, and preserves pause durations on sync", () => {
    const md = parseTurns(["1. **Anna** *(0:03)*: Hallo [naam 1] en [uhm] welkom.", "2. **Bram** *(0:08)*: Hoi [ziekenhuis].", "3. **Anna** *(0:12)*: Bedankt [oops."]);
    expect(md.labels).toEqual(["Anna", "Bram"]);
    expect(md.turns.map((t) => [t.label, t.time])).toEqual([
      ["Anna", 3],
      ["Bram", 8],
      ["Anna", 12],
    ]);
    const t = manualTranscript(md, "nl");
    const p0 = t.paragraphs[0].items;
    expect(p0.find((x) => x.k === "w" && x.t === "[naam 1]")).toMatchObject({ k: "w", t: "[naam 1]" });
    expect((p0.find((x) => x.k === "w" && x.t === "[naam 1]") as Extract<Item, { k: "w" }>).f).toBeUndefined();
    expect((p0.find((x) => x.k === "w" && x.t === "[uhm]") as Extract<Item, { k: "w" }>).f).toBe(true);

    const nvivo = parseTurns(["00:00:03 - 00:00:08\tAnna\tHallo.", "00:00:09 - 00:00:12\tBram\tHoi.", "00:00:13 - 00:00:15\tAnna\tDag."]);
    expect(nvivo.labels).toEqual(["Anna", "Bram"]);
    expect(nvivo.turns.map((x) => [x.label, x.time])).toEqual([
      ["Anna", 3],
      ["Bram", 9],
      ["Anna", 13],
    ]);

    // MAXQDA trailing timestamps mark the end of a turn, not its start.
    const maxqda = parseTurns(["I: Eerste vraag #00:00:05-0#", "R01: Tweede beurt #00:00:12-0#"]);
    const mt = manualTranscript(maxqda, "nl");
    expect(mt.paragraphs[0].start).toBe(0);
    expect(mt.paragraphs[0].end).toBeCloseTo(5);
    expect(mt.paragraphs[1].start).toBeCloseTo(5);
    expect(mt.paragraphs[1].end).toBeCloseTo(12);

    // Sync preserves pause duration when no word follows the pause, and remaps word-less turns.
    const manualWithPause = manualTranscript(parseTurns(["I: So do you remember? [stilte 4.5s]", "R02: [lacht]", "I: First time, like videos?"]), "en");
    const synced = syncTranscript(manualWithPause, asr);
    const pauseItem = synced.transcript.paragraphs[0].items.find((x) => x.k === "p") as Extract<Item, { k: "p" }>;
    expect(pauseItem.e - pauseItem.s).toBeCloseTo(4.5, 1);
    expect(synced.transcript.paragraphs[1].start).toBeGreaterThanOrEqual(31.5);
  });
});

describe("text written against a tag", () => {
  const read = (text: string) => {
    const t = manualTranscript(parseTurns(["Interviewer: Hoi.", `Anna: ${text}`, "Interviewer: Dag.", "Anna: Dag."]), "nl");
    return { text: paragraphText(t.paragraphs[1], t), items: t.paragraphs[1].items };
  };

  it.each([
    ["Ja [lacht]maar dat was zo.", "Ja [lacht] maar dat was zo."],
    ["Dat was mooi [lacht]. En toen", "Dat was mooi [lacht]. En toen"],
    ["Ik dacht [stilte 3.0s]nou goed", "Ik dacht [stilte 3.0s] nou goed"],
    ["Ik dacht [stilte 3.0s]. Nou goed", "Ik dacht. [stilte 3.0s] Nou goed"],
    ["Ja [Interviewer: hm]maar goed", "Ja [Interviewer: hm] maar goed"],
    ["Ja [uhm]maar goed", "Ja [uhm] maar goed"],
  ])("keeps every word of %j", (given, kept) => expect(read(given).text).toBe(kept));

  it("does not take the words after a bracket that was never closed into the annotation", () => {
    expect(read("Ja [lacht dat was heel mooi [stilte 3.0s] en toen").items.map((it) => it.k)).toEqual(["w", "w", "w", "w", "w", "w", "p", "w", "w"]);
  });
});
