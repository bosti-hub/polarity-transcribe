import { describe, expect, it } from "vitest";
import { CODE_COLORS } from "../lib/coding";
// fflate is the zip library docx itself depends on; used here only to inspect the output.
import { strFromU8, unzipSync } from "fflate";
import type { Item, Transcript } from "../lib/types";
import { exportTranscript, type ExportOptions } from "./index";
import { sanitizeFileName, uniqueFileName } from "./common";
import {
  breakLines,
  MAX_CHARS_PER_SECOND,
  MAX_CUE_SECONDS,
  MAX_LINE_CHARS,
  MAX_LINES,
  MIN_GAP_MS,
} from "./srt";

const NUMBERS = [
  "een", "twee", "drie", "vier", "vijf", "zes", "zeven",
  "acht", "negen", "tien", "elf", "twaalf", "dertien", "veertien",
];

/** Two speakers, every item kind; the second turn is long enough to need two cues. */
const nl: Transcript = {
  version: 1,
  language: "nl",
  duration: 3723,
  speakers: [
    { id: "S1", name: "Anna" },
    { id: "S2", name: "Bram" },
  ],
  paragraphs: [
    {
      id: "p1",
      speaker: "S1",
      start: 3.2,
      end: 8.9,
      items: [
        { k: "w", t: "Dus", s: 3.2, e: 3.5, c: 0.9 },
        { k: "w", t: "[uhm],", s: 3.6, e: 4.0, c: 1, f: true },
        { k: "w", t: "ik", s: 4.1, e: 4.3, c: 0.8 },
        { k: "n", t: "[lacht]", s: 4.3 },
        { k: "p", s: 4.4, e: 7.9 },
        { k: "w", t: "ja.", s: 8.0, e: 8.4, c: 1 },
        { k: "b", sp: "S2", t: "hm-hm", s: 8.5, e: 8.9 },
      ],
    },
    {
      id: "p2",
      speaker: "S2",
      start: 75,
      end: 81.9,
      items: [
        ...NUMBERS.map((t, i): Item => ({ k: "w", t, s: 75 + i * 0.5, e: 75 + i * 0.5 + 0.4, c: 1 })),
        { k: "n", t: "[zucht]" },
      ],
    },
  ],
};

const P1_NL = "Dus [uhm], ik [lacht] [stilte 3.5s] ja. [Bram: hm-hm]";
const P2_TEXT = `${NUMBERS.join(" ")} [zucht]`;

const en: Transcript = {
  version: 1,
  language: "en",
  duration: 42,
  speakers: [
    { id: "S1", name: "Interviewer" },
    { id: "S2", name: "Sam" },
  ],
  paragraphs: [
    {
      id: "a",
      speaker: "S1",
      start: 0,
      end: 8,
      items: [
        { k: "w", t: "One", s: 0, e: 2, c: 1 },
        { k: "w", t: "two", s: 2, e: 4, c: 1 },
        { k: "w", t: "three", s: 4, e: 6, c: 1 },
        { k: "w", t: "four.", s: 6, e: 8, c: 1 },
      ],
    },
    {
      // Overlapping speech: starts before the previous turn ends.
      id: "b",
      speaker: "S2",
      start: 7,
      end: 9,
      items: [
        { k: "n", t: "[laughs]" },
        { k: "w", t: "Right", s: 7, e: 7.5, c: 1 },
        { k: "p", s: 7.5, e: 9.5 },
        { k: "w", t: "_so_", s: 9.5, e: 9.8, c: 1 },
      ],
    },
    { id: "c", speaker: "S1", start: 12, end: 13, items: [{ k: "n", t: "[inaudible]" }] },
  ],
};

const base: ExportOptions = {
  format: "txt",
  projectName: "Interview 3: Anna/Bram?",
  date: new Date(2026, 2, 5),
  timestamps: true,
  numbering: "none",
  uiLanguage: "nl",
};

async function text(transcript: Transcript, options: Partial<ExportOptions>): Promise<string> {
  const result = await exportTranscript(transcript, { ...base, ...options });
  return new TextDecoder().decode(result.bytes);
}

describe("txt", () => {
  it("renders a Dutch header and timestamped turns", async () => {
    expect(await text(nl, { format: "txt" })).toBe(
      [
        "Interview 3: Anna/Bram?",
        "Datum: 5 maart 2026",
        "Duur: 1 h 2 min",
        "Sprekers: Anna, Bram",
        "Taal: Nederlands",
        "",
        `Anna [0:03]: ${P1_NL}`,
        "",
        `Bram [1:15]: ${P2_TEXT}`,
        "",
      ].join("\n"),
    );
  });

  it("leaves out the name when one person speaks throughout (a lecture), but keeps the header", async () => {
    const lecture: Transcript = {
      ...nl,
      speakers: [{ id: "S1", name: "Anna" }],
      paragraphs: nl.paragraphs.map((p) => ({ ...p, speaker: "S1", items: p.items.filter((it) => it.k !== "b") })),
    };
    const p1 = P1_NL.replace(" [Bram: hm-hm]", "");
    const out = await text(lecture, { format: "txt" });
    expect(out).toContain("Sprekers: Anna\n");
    expect(out).toContain(`\n\n[0:03] ${p1}\n\n[1:15] ${P2_TEXT}\n`);
    expect(await text(lecture, { format: "txt", timestamps: false, numbering: "paragraph" })).toContain(`\n\n1. ${p1}\n\n2. ${P2_TEXT}\n`);
    expect(await text(lecture, { format: "md" })).toContain(`\n\n*(0:03)* `);
    expect(await text(lecture, { format: "md" })).not.toContain("**Anna**");
    expect(await text(lecture, { format: "srt" })).not.toContain("Anna:");
  });

  it("numbers turns, falls back from line numbering and omits timestamps", async () => {
    for (const numbering of ["paragraph", "line"] as const) {
      const out = await text(nl, { numbering, timestamps: false });
      expect(out).toContain(`\n\n1. Anna: ${P1_NL}\n\n2. Bram: ${P2_TEXT}\n`);
    }
  });

  it("uses English labels and pause tags", async () => {
    const out = await text(en, { uiLanguage: "en" });
    expect(out.split("\n").slice(1, 5)).toEqual([
      "Date: 5 March 2026",
      "Duration: 42 s",
      "Speakers: Interviewer, Sam",
      "Language: English",
    ]);
    expect(out).toContain("Sam [0:07]: [laughs] Right [silence 2.0s] _so_");
  });

  it("names the language in the UI language", async () => {
    expect(await text(nl, { uiLanguage: "en" })).toContain("Language: Dutch");
    expect(await text(en, { uiLanguage: "nl" })).toContain("Taal: Engels");
  });
});

describe("md", () => {
  it("renders a title, metadata list and turns", async () => {
    expect(await text(nl, { format: "md", projectName: "Interview 3" })).toBe(
      [
        "# Interview 3",
        "",
        "- **Datum:** 5 maart 2026",
        "- **Duur:** 1 h 2 min",
        "- **Sprekers:** Anna, Bram",
        "- **Taal:** Nederlands",
        "",
        `**Anna** *(0:03)*: ${P1_NL}`,
        "",
        `**Bram** *(1:15)*: ${P2_TEXT}`,
        "",
      ].join("\n"),
    );
  });

  it("numbers turns and escapes emphasis characters", async () => {
    const out = await text(en, { format: "md", numbering: "paragraph", timestamps: false });
    expect(out).toContain("\n\n2. **Sam**: [laughs] Right [silence 2.0s] \\_so\\_\n");
  });
});

describe("json", () => {
  it("wraps the transcript unchanged", async () => {
    const out = await text(nl, { format: "json" });
    const parsed = JSON.parse(out);
    expect(parsed.generator).toBe("Polarity Transcribe");
    expect(parsed.project).toBe(base.projectName);
    expect(parsed.date).toBe("2026-03-05");
    expect(new Date(parsed.exportedAt).toISOString()).toBe(parsed.exportedAt);
    expect(parsed.transcript).toEqual(nl);
    expect(out).toContain('\n  "generator"');
  });
});

describe("srt", () => {
  const TIME = /^(\d{2}):(\d{2}):(\d{2}),(\d{3}) --> (\d{2}):(\d{2}):(\d{2}),(\d{3})$/;

  function cues(srt: string) {
    return srt
      .trimEnd()
      .split("\n\n")
      .map((block) => {
        const [index, time, ...lines] = block.split("\n");
        const m = TIME.exec(time);
        if (!m) throw new Error(`bad time line: ${time}`);
        const n = m.slice(1).map(Number);
        return {
          index: Number(index),
          start: n[0] * 3_600_000 + n[1] * 60_000 + n[2] * 1000 + n[3],
          end: n[4] * 3_600_000 + n[5] * 60_000 + n[6] * 1000 + n[7],
          text: lines.join("\n"),
        };
      });
  }

  it("splits at pauses and at two lines, prefixing each turn with its speaker", async () => {
    expect(await text(nl, { format: "srt" })).toBe(
      [
        "1",
        "00:00:03,200 --> 00:00:04,550",
        "Anna: Dus [uhm], ik [lacht]",
        "",
        "2",
        "00:00:08,000 --> 00:00:09,000",
        "ja. [Bram: hm-hm]",
        "",
        "3",
        "00:01:15,000 --> 00:01:20,400",
        "Bram: een twee drie vier vijf",
        "zes zeven acht negen tien elf",
        "",
        "4",
        "00:01:20,500 --> 00:01:22,050",
        "twaalf dertien veertien [zucht]",
        "",
      ].join("\n"),
    );
  });

  it("keeps cues within 7 s, monotonic and non-overlapping", async () => {
    const list = cues(await text(en, { format: "srt" }));
    expect(list.map((c) => c.text)).toEqual([
      "Interviewer: One two three",
      "four.",
      "Sam: [laughs] Right",
      "_so_",
      "Interviewer: [inaudible]",
    ]);
    expect(list.map((c) => c.index)).toEqual([1, 2, 3, 4, 5]);
    list.forEach((c, i) => {
      expect(c.end).toBeGreaterThan(c.start);
      expect(c.end - c.start).toBeLessThanOrEqual(MAX_CUE_SECONDS * 1000);
      if (i > 0) expect(c.start).toBeGreaterThanOrEqual(list[i - 1].end);
    });
    // The overlapping turn is pushed to start where the previous cue ends.
    expect(list[2].start).toBe(8000);
    expect(list[4].start).toBe(12000);
  });

  /** One speaker; each word is [text, start, end] in seconds. */
  function speech(words: [string, number, number][], speaker = "S1"): Transcript {
    return {
      version: 1,
      language: "en",
      duration: 60,
      speakers: [
        { id: "S1", name: "Ann" },
        { id: "S2", name: "Bo" },
      ],
      paragraphs: [
        {
          id: "p",
          speaker,
          start: words[0][1],
          end: words[words.length - 1][2],
          items: words.map(([t, s, e]): Item => ({ k: "w", t, s, e, c: 1 })),
        },
      ],
    };
  }
  /** Words spread evenly: `n` words of `chars` letters, one per `step` seconds. */
  const evenly = (n: number, chars: number, step: number, from = 0) =>
    Array.from({ length: n }, (_, i): [string, number, number] => ["a".repeat(chars), from + i * step, from + (i + 1) * step - 0.05]);
  const lineLengths = (c: { text: string }) => c.text.split("\n").map((l) => Array.from(l).length);

  it("never writes more than two lines of 42 characters", async () => {
    const list = cues(await text(speech(evenly(40, 7, 0.4), "S1"), { format: "srt" }));
    expect(list.length).toBeGreaterThan(1);
    for (const c of list) {
      expect(c.text.split("\n").length).toBeLessThanOrEqual(MAX_LINES);
      for (const n of lineLengths(c)) expect(n).toBeLessThanOrEqual(MAX_LINE_CHARS);
    }
  });

  it("counts characters, not bytes", async () => {
    // "Ann: " plus 18 + 1 + 18 Cyrillic letters is 42 characters but 79 bytes: one full line.
    const t = speech([["приветприветпривет", 0, 1], ["приветприветпривет", 1, 2]]);
    const [only] = cues(await text(t, { format: "srt" }));
    expect(only.text.split("\n")).toHaveLength(1);
    expect(new TextEncoder().encode(only.text).length).toBeGreaterThan(MAX_LINE_CHARS);
  });

  it("breaks balanced at a word, after punctuation when possible", () => {
    const even = breakLines("one two three four five six seven eight nine ten eleven")!;
    expect(even).toHaveLength(2);
    expect(Math.abs(even[0].length - even[1].length)).toBeLessThanOrEqual(8);
    expect(breakLines("short enough")).toEqual(["short enough"]);
    const punctuated = breakLines("When we got home, nobody was there to greet us")!;
    expect(punctuated[0]).toBe("When we got home,");
    // Too long for two lines.
    expect(breakLines("x".repeat(30) + " " + "y".repeat(30) + " " + "z".repeat(30))).toBeNull();
  });

  it("stretches short cues to a second where there is silence, but not into the next cue", async () => {
    // A pause ends a cue, so these are two cues.
    const apart = (gap: number) => {
      const t = speech([["Hi.", 0, 0.3], ["Ok.", gap, gap + 0.2]]);
      t.paragraphs[0].items.splice(1, 0, { k: "p", s: 0.3, e: gap });
      return text(t, { format: "srt" }).then(cues);
    };
    expect((await apart(5))[0]).toMatchObject({ start: 0, end: 1000 });
    const close = await apart(0.5);
    // The next cue starts at 0.5 s: stay MIN_GAP_MS short of it, never below the speech itself.
    expect(close[0].end).toBe(Math.max(300, 500 - MIN_GAP_MS));
    expect(close[1].start).toBeGreaterThanOrEqual(close[0].end);
  });

  it("cuts long speech at 7 s", async () => {
    const list = cues(await text(speech(evenly(30, 2, 0.5)), { format: "srt" }));
    expect(list.length).toBeGreaterThan(1);
    for (const c of list) expect(c.end - c.start).toBeLessThanOrEqual(MAX_CUE_SECONDS * 1000);
  });

  it("extends a fast cue into silence and splits one that is still too fast", async () => {
    const chars = (c: { text: string }) => c.text.replace(/\n/g, " ").length;
    // 45 characters in 1.5 s is 30 per second; 1.5 s of silence follows, so it is simply stretched.
    const stretch = speech([...evenly(5, 8, 0.3), ["next", 4, 4.5]]);
    const [first] = cues(await text(stretch, { format: "srt" }));
    expect(chars(first) / ((first.end - first.start) / 1000)).toBeLessThanOrEqual(MAX_CHARS_PER_SECOND);
    // Fast first half, slow second half, no silence to borrow: split so the slow half is readable.
    const fast = speech([...evenly(3, 9, 0.17), ...evenly(3, 9, 0.7, 0.51), ["next", 2.7, 3.2]]);
    fast.paragraphs[0].items.splice(6, 0, { k: "p", s: 2.56, e: 2.7 });
    const list = cues(await text(fast, { format: "srt" }));
    expect(list.length).toBeGreaterThan(2);
    expect(list.some((c) => chars(c) / ((c.end - c.start) / 1000) <= MAX_CHARS_PER_SECOND)).toBe(true);
  });

  it("starts a new cue for every speaker and names the speaker in SRT and VTT", async () => {
    const t = speech([["Hello", 0, 0.5], ["there.", 0.5, 1.2]]);
    t.paragraphs.push({ id: "q", speaker: "S2", start: 1.3, end: 2, items: [{ k: "w", t: "Hi.", s: 1.3, e: 2, c: 1 }] });
    const srt = cues(await text(t, { format: "srt" }));
    expect(srt.map((c) => c.text)).toEqual(["Ann: Hello there.", "Bo: Hi."]);
    const vtt = await text(t, { format: "vtt" });
    expect(vtt).toContain("<v Ann>Hello there.");
    expect(vtt).toContain("<v Bo>Hi.");
  });

  it("ends a cue at a pause and keeps long output free of overlaps", async () => {
    const t = speech(evenly(60, 5, 0.3));
    t.paragraphs[0].items.splice(10, 0, { k: "p", s: 3, e: 3.2 });
    for (const format of ["srt", "vtt"] as const) {
      const out = await text(t, { format });
      const times = [...out.matchAll(/(\d\d):(\d\d):(\d\d)[,.](\d{3}) --> (\d\d):(\d\d):(\d\d)[,.](\d{3})/g)].map((m) => {
        const n = m.slice(1).map(Number);
        return [n[0] * 3_600_000 + n[1] * 60_000 + n[2] * 1000 + n[3], n[4] * 3_600_000 + n[5] * 60_000 + n[6] * 1000 + n[7]];
      });
      expect(times.length).toBeGreaterThan(3);
      times.forEach(([start, end], i) => {
        expect(end).toBeGreaterThan(start);
        if (i > 0) expect(start).toBeGreaterThanOrEqual(times[i - 1][1]);
      });
      // The pause after the tenth word is a cue boundary.
      expect(times.some(([, end]) => end >= 2950 && end <= 3050 + MIN_GAP_MS)).toBe(true);
    }
  });
});

describe("pdf (print view)", () => {
  it("renders an escaped, printable page with header, turns, timestamps and numbering", async () => {
    const html = await text(nl, { format: "pdf", projectName: "A <b> & B", timestamps: true, numbering: "paragraph", meta: { participant: "R01" } });
    expect(html).toContain("<h1>A &lt;b&gt; &amp; B</h1>");
    for (const s of ["Deelnemer", "R01", "Anna", "Bram", "1:15", 'class="num">2.', "[lacht]"]) expect(html).toContain(s);
    expect(html).not.toContain("<b>");
    expect(await text(nl, { format: "pdf", timestamps: false, numbering: "none" })).not.toContain('class="time"');
  });

  it("applies pseudonyms", async () => {
    const html = await text(nl, { format: "pdf", anonymize: [{ find: "Anna", replace: "Persoon A" }] });
    expect(html).toContain("Persoon A");
    expect(html).not.toContain("Anna");
  });
});

describe("docx", () => {
  it("produces a Word file with named styles and the transcript text", async () => {
    const result = await exportTranscript(nl, { ...base, format: "docx", numbering: "line" });
    expect(result.extension).toBe("docx");
    expect(result.fileName).toBe("Interview 3 Anna Bram.docx");
    expect(String.fromCharCode(result.bytes[0], result.bytes[1])).toBe("PK");

    const files = unzipSync(result.bytes);
    const xml = strFromU8(files["word/document.xml"]);
    const styles = strFromU8(files["word/styles.xml"]);
    expect(xml).toContain("Anna:");
    expect(xml).toContain("Bram:");
    expect(xml).toContain("[uhm],");
    expect(xml).toContain("[0:03]");
    expect(xml).toContain("Datum: ");
    expect(xml).toMatch(/<w:lnNumType[^>]*w:restart="continuous"/);
    // Only the turns are line-numbered: title and the four metadata lines opt out.
    expect(xml.match(/<w:suppressLineNumbers\/>/g)).toHaveLength(5);
    expect(xml).toMatch(/<w:pgSz[^>]*w:w="11906"/);
    for (const id of ["Transcript", "Speaker", "Timestamp", "Filler", "Annotation"]) {
      expect(styles).toContain(`w:styleId="${id}"`);
    }
    expect(xml).toMatch(/<w:rStyle w:val="Filler"\/><\/w:rPr><w:t xml:space="preserve">\[uhm\], <\/w:t>/);
  });

  it("numbers turns with a hanging indent and no line numbering", async () => {
    const result = await exportTranscript(en, { ...base, format: "docx", numbering: "paragraph", timestamps: false });
    const xml = strFromU8(unzipSync(result.bytes)["word/document.xml"]);
    expect(xml).not.toContain("lnNumType");
    expect(xml).not.toContain("[0:00]");
    expect(xml).toMatch(/<w:rStyle w:val="TurnNumber"\/><\/w:rPr><w:t[^>]*>3<\/w:t>/);
    expect(xml).toContain('w:hanging="567"');
  });
});

describe("file names", () => {
  it("strips illegal characters, trailing dots and reserved names", () => {
    expect(sanitizeFileName('a<b>c:"d|e?*f. ', "txt")).toBe("a b c d e f.txt");
    expect(sanitizeFileName("CON", "md")).toBe("_CON.md");
    expect(sanitizeFileName("  ", "srt")).toBe("transcript.srt");
    // Windows reserves these names with anything after a dot too.
    expect(sanitizeFileName("Aux. verpleegkundige", "docx")).toBe("_Aux. verpleegkundige.docx");
  });

  it("numbers a name that is taken, also a long one, without running on forever", () => {
    const used = new Set<string>();
    expect(uniqueFileName("R01 - Interview", "docx", used)).toBe("R01 - Interview.docx");
    expect(uniqueFileName("r01 - interview", "docx", used)).toBe("r01 - interview (2).docx");
    // Two interviews with the same long name: the number used to be cut off again at 120
    // characters, so the loop never ended and the app froze.
    const long = "Interview met een heel lange naam ".repeat(6);
    const first = uniqueFileName(long, "docx", used);
    const second = uniqueFileName(long, "docx", used);
    const third = uniqueFileName(long, "docx", used);
    expect(second).not.toBe(first);
    expect(second.endsWith(" (2).docx")).toBe(true);
    expect(third.endsWith(" (3).docx")).toBe(true);
    expect(second.length).toBeLessThanOrEqual(120 + ".docx".length);
    // A surrogate pair is not cut in half.
    const emoji = "a" + "😀".repeat(70);
    expect(uniqueFileName(emoji, "txt", used)).toMatch(/^a(?:\uD83D\uDE00)+\.txt$/u);
    expect(uniqueFileName(emoji, "txt", used)).toMatch(/^a(?:\uD83D\uDE00)+ \(2\)\.txt$/u);
    // One name for a Mac, whether "é" is one character or a letter and an accent.
    expect([uniqueFileName("René", "txt", used), uniqueFileName("Rene\u0301", "txt", used)]).toEqual(["René.txt", "René (2).txt"]);
  });
});

describe("clean reading version", () => {
  it("drops fillers, pauses and listening sounds and repairs capitals and punctuation", async () => {
    const t: Transcript = {
      ...nl,
      paragraphs: [
        {
          id: "c1",
          speaker: "S1",
          start: 0,
          end: 5,
          items: [
            { k: "w", t: "[eh],", s: 0, e: 0.3, c: 1, f: true },
            { k: "w", t: "welkom", s: 0.4, e: 0.8, c: 1 },
            { k: "w", t: "allemaal,", s: 0.9, e: 1.2, c: 1 },
            { k: "w", t: "[uhm].", s: 1.3, e: 1.6, c: 1, f: true },
            { k: "w", t: "[eh]", s: 1.7, e: 1.9, c: 1, f: true },
            { k: "w", t: "fijn.", s: 2.0, e: 2.3, c: 1 },
            { k: "b", sp: "S2", t: "ja", s: 2.4, e: 2.6 },
            { k: "p", s: 2.6, e: 5 },
            { k: "n", t: "[lacht]" },
          ],
        },
        { id: "c2", speaker: "S2", start: 6, end: 7, items: [{ k: "w", t: "[hm].", s: 6, e: 7, c: 1, f: true }] },
      ],
    };
    const out = await text(t, { clean: true, timestamps: false });
    expect(out).toContain("Anna: Welkom allemaal. Fijn. [lacht]\n");
    // A turn of only fillers disappears.
    expect(out).not.toContain("Bram:");
  });

  it("keeps subtitle cues apart at silences", async () => {
    const w = (t: string, s: number, f?: boolean): Item => ({ k: "w", t, s, e: s + 0.4, c: 1, ...(f ? { f } : {}) });
    const t: Transcript = {
      ...nl,
      paragraphs: [
        { id: "a", speaker: "S1", start: 0, end: 6, items: [w("Hallo.", 0), { k: "p", s: 0.4, e: 4 }, w("[uhm]", 4, true), w("Daar", 4.5), w("ben", 4.9), w("ik.", 5.3)] },
        // A turn of only a filler between two turns of Anna: clean drops it and joins hers.
        { id: "b", speaker: "S2", start: 6, end: 6.4, items: [w("[hm]", 6, true)] },
        { id: "c", speaker: "S1", start: 10, end: 11, items: [w("Goed.", 10)] },
      ],
    };
    const srt = await text(t, { format: "srt", clean: true });
    // Without the pause, "Daar ben ik." would show from 0:00, four seconds before it is said.
    expect(srt).toContain("00:00:00,000 --> 00:00:01,000\nAnna: Hallo.\n");
    expect(srt).toContain("00:00:04,500 --> 00:00:05,700\nDaar ben ik.\n");
    expect(srt).toContain("00:00:10,000 --> 00:00:11,000\nGoed.\n");
    expect(srt).not.toMatch(/\[(?:uhm|hm|stilte)/);
    const vtt = await text(t, { format: "vtt", clean: true });
    expect(vtt).toContain("00:00:04.500 --> 00:00:05.700\n<v Anna>Daar ben ik.\n");
    // The reading versions still leave the pauses out.
    expect(await text(t, { format: "txt", clean: true, timestamps: false })).toContain("Anna: Hallo. Daar ben ik. Goed.\n");
  });
});

describe("qda formats", () => {
  it("puts an f4 timestamp at the end of each turn for MAXQDA and ATLAS.ti", async () => {
    const { f4Stamp } = await import("./qda");
    expect(f4Stamp(83.47)).toBe("#00:01:23-5#");
    expect(f4Stamp(3723.04)).toBe("#01:02:03-0#");
    const result = await exportTranscript(nl, { ...base, format: "maxqda", offset: 450 });
    expect(result.extension).toBe("docx");
    const xml = strFromU8(unzipSync(result.bytes)["word/document.xml"]);
    // The first turn ends at 8.9 s; the trim starts at 7:30 in the original recording.
    expect(xml).toContain("#00:07:38-9#");
    expect(xml).toContain("#00:08:51-9#");
    expect(xml).not.toContain("Datum");
  });

  it("writes a single table with time span, speaker and content for NVivo", async () => {
    const result = await exportTranscript(nl, { ...base, format: "nvivo" });
    const xml = strFromU8(unzipSync(result.bytes)["word/document.xml"]);
    expect(xml.match(/<w:tbl>/g)).toHaveLength(1);
    expect(xml.match(/<w:tr>/g)?.length ?? xml.match(/<w:tr /g)?.length).toBe(3);
    for (const s of ["Tijdsduur", "Spreker", "Inhoud", "00:00:03 - 00:00:09", "Anna", "00:01:15 - 00:01:22"]) expect(xml).toContain(s);
  });
});

describe("vtt", () => {
  it("writes WebVTT with voice tags and escaped text", async () => {
    const out = await text(en, { format: "vtt" });
    expect(out.startsWith("WEBVTT\n\n00:00:00.000 --> ")).toBe(true);
    expect(out).toContain("<v Interviewer>One two three");
    expect(out).toContain("<v Sam>[laughs] Right");
  });
});

describe("qdpx", () => {
  it("builds a REFI-QDA project with sources, cases, variables, sets and codes", async () => {
    const { buildQdpx, transcriptText } = await import("./qdpx");
    const study: import("../lib/types").Study = {
      id: "s", name: "Werkdruk & zorg", createdAt: 0, updatedAt: 0, language: "nl" as const, glossary: [], pauseThreshold: 3,
      interviewer: "Sanne", interviewerLabel: "I", participantPrefix: "R", attributes: ["Functie", "Leeftijd"], tags: [],
      participants: [
        { id: "a", code: "R01", attributes: { Functie: "Verpleegkundige", Leeftijd: "" }, notes: "" },
        { id: "b", code: "R02", attributes: {}, notes: "" },
      ],
      notes: "Pilotfase",
      pseudonyms: [],
      keepTerms: [],
      voiceRecognition: false,
    };
    const project = (id: string, name: string, participantIds: string[], tags: string[]) =>
      ({ id, name, participantIds, tags, notes: id === "x" ? "Rustige omgeving" : "", interviewer: "Sanne" }) as unknown as import("../lib/types").Project;
    const bytes = buildQdpx(
      study,
      [
        { project: project("x", "Interview <1>", ["a"], ["Pilot"]), transcript: nl, date: "2026-03-05" },
        { project: project("y", "Interview 2", ["b"], ["Pilot", "Avond"]), transcript: en, date: "2026-03-06" },
      ],
      { uiLanguage: "nl", projectName: study.name, version: "0.1.0" },
    );
    const files = unzipSync(bytes);
    const xml = strFromU8(files["project.qde"]);
    const sources = Object.keys(files).filter((f) => f.startsWith("sources/"));
    expect(sources).toHaveLength(2);
    expect(xml).toContain('xmlns="urn:QDA-XML:project:1.0"');
    expect(xml).toContain('name="Werkdruk &amp; zorg"');
    expect(xml).toContain('name="Interview &lt;1&gt;"');
    expect(xml.match(/<Case /g)).toHaveLength(2);
    expect(xml.match(/<Set /g)).toHaveLength(2);
    expect(xml).toContain("<TextValue>Verpleegkundige</TextValue>");
    expect(xml).not.toContain("<TextValue></TextValue>");
    expect(xml).toContain("<DateValue>2026-03-05</DateValue>");
    // Annotations stay in the text, but are not codes (ATLAS.ti listed them next to the real ones),
    // and duration is no variable (ATLAS.ti makes a document group of every value).
    expect(xml).not.toContain("<CodeBook>");
    expect(xml).not.toContain("<PlainTextSelection");
    expect(xml).not.toContain("Duur");
    expect(xml).not.toContain("FloatValue");
    const { text: plain } = transcriptText(nl);
    expect(plain.startsWith("Anna: Dus [uhm], ik [lacht]")).toBe(true);

    // For schema validation outside the test run: QDPX_SAMPLE=<path> npx vitest run
    const sample = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.QDPX_SAMPLE;
    if (sample) {
      const fs = await import("node:fs");
      fs.writeFileSync(sample, bytes);
    }
  });
});

describe("qdpx codebook", () => {
  it("writes the study's codes and the passages coded with them", async () => {
    const { buildQdpx, transcriptText, codedRange } = await import("./qdpx");
    const study = {
      id: "s", name: "Codes", createdAt: 0, updatedAt: 0, language: "nl" as const, glossary: [], pauseThreshold: 3, interviewer: "",
      interviewerLabel: "I", participantPrefix: "R", attributes: [], tags: [], participants: [], notes: "", pseudonyms: [], keepTerms: [],
      voiceRecognition: false,
      codes: [
        { id: "c1", name: "Twijfel", description: "Aarzelen of onzeker zijn.", color: 2, memo: "Komt vaak terug." },
        { id: "c2", name: "Ongebruikt", description: "", color: 0, memo: "" },
      ],
    };
    const project = { id: "x", name: "Interview", participantIds: [], tags: [], notes: "", interviewer: "" } as unknown as import("../lib/types").Project;
    const codings = [
      { code: "c1", s: 3.2, e: 4.3, memo: "aarzelt" },
      // A code no longer in the codebook is left out.
      { code: "gone", s: 3.2, e: 4.3 },
    ];
    const bytes = buildQdpx(study, [{ project, transcript: nl, date: "2026-03-05", codings }], { uiLanguage: "nl", projectName: "Codes", version: "0.1.0" });
    const xml = strFromU8(unzipSync(bytes)["project.qde"]);
    expect(xml).toMatch(new RegExp(`<Code guid="[^"]+" name="Twijfel" isCodable="true" color="${CODE_COLORS[2]}"><Description>Aarzelen of onzeker zijn\.\n\nMemo: Komt vaak terug\.</Description>\n?</Code>`));
    expect(xml).toContain(`name="Ongebruikt" isCodable="true" color="${CODE_COLORS[0]}"/>`);
    const selection = xml.match(/<PlainTextSelection [^>]*name="Twijfel" startPosition="(\d+)" endPosition="(\d+)"[^>]*><Description>aarzelt<\/Description><Coding/);
    expect(selection).not.toBeNull();
    const { text, words } = transcriptText(nl);
    expect(Array.from(text).slice(Number(selection![1]), Number(selection![2])).join("")).toBe("Dus [uhm], ik");
    expect(xml.match(/<PlainTextSelection /g)).toHaveLength(1);
    expect(xml.match(/<Code /g)).toHaveLength(2);
    expect(codedRange(words, 500, 600)).toBeNull();
  });

  it("nests subcodes in their main code and names each coder", async () => {
    const { buildQdpx } = await import("./qdpx");
    const study = {
      id: "s", name: "Codes", createdAt: 0, updatedAt: 0, language: "nl" as const, glossary: [], pauseThreshold: 3, interviewer: "",
      interviewerLabel: "I", participantPrefix: "R", attributes: [], tags: [], participants: [], notes: "", pseudonyms: [], keepTerms: [],
      voiceRecognition: false,
      codes: [
        { id: "m", name: "Emoties", description: "", color: 0, memo: "" },
        { id: "s1", name: "Boosheid", description: "", color: 1, memo: "", parent: "m" },
      ],
    };
    const project = { id: "x", name: "Interview", participantIds: [], tags: [], notes: "", interviewer: "" } as unknown as import("../lib/types").Project;
    const bytes = buildQdpx(study, [{ project, transcript: nl, date: "2026-03-05", codings: [{ code: "s1", s: 3.2, e: 4.3 }, { code: "m", s: 3.2, e: 4.3, coder: "Bram" }] }], {
      uiLanguage: "nl", projectName: "Codes", version: "0.1.0", coderName: "Anna",
    });
    const xml = strFromU8(unzipSync(bytes)["project.qde"]);
    expect(xml).toMatch(new RegExp(`<Code guid="[^"]+" name="Emoties" isCodable="true" color="${CODE_COLORS[0]}">\n<Code guid="[^"]+" name="Boosheid" isCodable="true" color="${CODE_COLORS[1]}"/>\n</Code>`));
    const users = [...xml.matchAll(/<User guid="([^"]+)" name="([^"]+)"\/>/g)].map((m) => [m[2], m[1]]);
    expect(users.map((u) => u[0])).toEqual(["Anna", "Bram"]);
    expect(xml).toMatch(new RegExp(`name="Boosheid" startPosition="\\d+" endPosition="\\d+" creatingUser="${users[0][1]}"`));
    expect(xml).toMatch(new RegExp(`name="Emoties" startPosition="\\d+" endPosition="\\d+" creatingUser="${users[1][1]}"`));
  });
});

describe("pseudonymised export", () => {
  it("replaces names in the text, the speakers, the title and the file name", async () => {
    const rules = [{ find: "Anna", replace: "[R01]" }, { find: "Bram", replace: "[I]" }];
    const result = await exportTranscript(nl, { ...base, format: "txt", projectName: "Interview Anna", anonymize: rules });
    const out = new TextDecoder().decode(result.bytes);
    expect(result.fileName).toBe("Interview [R01].txt");
    expect(out.startsWith("Interview [R01]\n")).toBe(true);
    expect(out).toContain("Sprekers: [R01], [I]");
    expect(out).toContain("[R01] [0:03]: Dus [uhm], ik [lacht] [stilte 3.5s] ja. [[I]: hm-hm]");
    expect(out).not.toMatch(/Anna|Bram/);
  });

  it("cleans before pseudonymising so multi-word names across fillers are redacted and study meta is pseudonymised", async () => {
    const withFiller: Transcript = {
      version: 1,
      language: "nl",
      duration: 20,
      speakers: [{ id: "S1", name: "Anna" }],
      paragraphs: [
        {
          id: "p1",
          speaker: "S1",
          start: 1,
          end: 4,
          items: [
            { k: "n", t: "[lacht]", s: 1 },
            { k: "w", t: "[uhm]", s: 1.1, e: 1.4, c: 1, f: true },
            { k: "w", t: "jan", s: 1.5, e: 1.9, c: 1 },
            { k: "w", t: "[eh]", s: 2.0, e: 2.2, c: 1, f: true },
            { k: "w", t: "de", s: 2.3, e: 2.5, c: 1 },
            { k: "w", t: "Vries", s: 2.5, e: 3.0, c: 1 },
          ],
        },
      ],
    };
    const out = await text(withFiller, {
      format: "txt",
      clean: true,
      timestamps: false,
      meta: { study: "Kliniek Anna", participant: "Anna" },
      anonymize: [
        { find: "Jan de Vries", replace: "[naam 1]" },
        { find: "Anna", replace: "[R01]" },
      ],
    });
    expect(out).toContain("Studie: Kliniek [R01]");
    expect(out).toContain("Deelnemer: [R01]");
    expect(out).toContain("[lacht] [naam 1]");
    expect(out).not.toMatch(/Jan|Vries|Anna/i);
  });
});

describe("pause notation", () => {
  it("writes pauses in the Dresing & Pehl and Jefferson conventions", async () => {
    const { pauseText } = await import("./notation");
    expect([0.9, 1.6, 2.6, 3.4, 4.6].map((s) => pauseText(s, "dresing"))).toEqual(["(.)", "(..)", "(...)", "(...)", "(5)"]);
    expect(pauseText(3.47, "jefferson")).toBe("(3.5)");
    expect(await text(nl, { notation: "dresing", timestamps: false })).toContain("Anna: Dus [uhm], ik [lacht] (4) ja.");
    expect(await text(nl, { notation: "jefferson", timestamps: false })).toContain("ik [lacht] (3.5) ja.");
    // Subtitles still break at the pause instead of writing it.
    expect(await text(nl, { format: "srt", notation: "dresing" })).not.toContain("(...)");
  });

});

describe("srt/vtt edge cases", () => {
  it("keeps post-pause notes on the following cue and omits voice tags on single-speaker VTT", async () => {
    const solo: Transcript = {
      version: 1,
      language: "nl",
      duration: 10,
      speakers: [{ id: "S1", name: "Spreker 1" }],
      paragraphs: [
        {
          id: "p1",
          speaker: "S1",
          start: 0,
          end: 8,
          items: [
            { k: "w", t: "Eerst.", s: 0, e: 0.8, c: 1 },
            { k: "p", s: 0.8, e: 4.0 },
            { k: "n", t: "[lacht]", s: 4.1 },
            { k: "w", t: "Daarna.", s: 4.2, e: 5.0, c: 1 },
          ],
        },
      ],
    };
    const srt = await text(solo, { format: "srt" });
    expect(srt).toContain("Eerst.\n\n2\n");
    expect(srt).toContain("[lacht] Daarna.");
    const vtt = await text(solo, { format: "vtt" });
    expect(vtt).not.toContain("<v ");
    expect(vtt).toContain("[lacht] Daarna.");
  });
});

describe("qdc codebook", () => {
  it("writes the codebook alone as REFI-QDA Codebook 1.0, subcodes inside their main code", async () => {
    const { buildQdc } = await import("./qdpx");
    const { parseXml, child, children } = await import("../lib/xml");
    const codes = [
      { id: "m", name: "Werkdruk & tijd", description: "Te veel werk.", color: 2, memo: "Kernthema" },
      { id: "s", name: "Overuren", description: "", color: 2, memo: "", parent: "m" },
      { id: "o", name: "Steun", description: "", color: 0, memo: "" },
    ];
    const text = strFromU8(buildQdc(codes, "1.0.0"));
    expect(text.startsWith('<?xml version="1.0" encoding="utf-8"?>\n<CodeBook xmlns="urn:QDA-XML:codebook:1.0" origin="Polarity Transcribe 1.0.0">')).toBe(true);
    const root = parseXml(text);
    expect(root.name).toBe("CodeBook");
    const mains = children(child(root, "Codes"), "Code");
    expect(mains.map((c) => c.attrs.name)).toEqual(["Werkdruk & tijd", "Steun"]);
    for (const c of [...mains, ...children(mains[0], "Code")]) {
      expect(c.attrs.guid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      expect(c.attrs.isCodable).toBe("true");
      expect(c.attrs.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
    expect(child(mains[0], "Description")?.text).toBe("Te veel werk.\n\nMemo: Kernthema");
    expect(children(mains[0], "Code").map((c) => c.attrs.name)).toEqual(["Overuren"]);
  });
});
