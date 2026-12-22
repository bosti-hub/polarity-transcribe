import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { buildQdc, buildQdpx, codeGuids } from "../export/qdpx";
import { anonymizeCodes, anonymizeTranscript } from "./anonymize";
import { codingsFrom, interviewFrom, mergeCodebook, nearestColor, placeSelections, readQdc, readQdpx, suggestInterview, withoutAnnotations } from "./qdpxImport";
import { unescapeXml } from "./xml";
import type { Code, Item, Project, Study, Transcript } from "./types";

const w = (t: string, s: number): Item => ({ k: "w", t, s, e: s + 0.4, c: 1 });
const transcript: Transcript = {
  version: 1,
  language: "nl",
  duration: 30,
  speakers: [
    { id: "S1", name: "Interviewer" },
    { id: "S2", name: "R01" },
  ],
  paragraphs: [
    { id: "a", speaker: "S1", start: 1, end: 3, items: [w("Hoe", 1), w("gaat", 1.5), w("het", 2), w("met", 2.5), w("Jan?", 3)] },
    {
      id: "b",
      speaker: "S2",
      start: 5,
      end: 9,
      items: [w("Jan", 5), w("is", 5.5), w("moe.", 6), { k: "n", t: "[zucht]", s: 6.5 }, w("Hij", 7), w("werkt", 7.5), w("te", 8), w("veel.", 8.5)],
    },
  ],
};

const study: Study = {
  id: "s",
  name: "Werkdruk",
  createdAt: 0,
  updatedAt: 0,
  language: "nl",
  glossary: [],
  pauseThreshold: 3,
  interviewer: "",
  interviewerLabel: "Interviewer",
  participantPrefix: "R",
  attributes: [],
  tags: [],
  participants: [],
  notes: "",
  pseudonyms: [{ find: "Jan", replace: "[naam 1]" }],
  keepTerms: [],
  voiceRecognition: false,
  codes: [
    { id: "c1", name: "Vermoeidheid", description: "Moe zijn", color: 2, memo: "" },
    { id: "c2", name: "Werkdruk", description: "", color: 0, memo: "" },
  ],
};
const project = { id: "p", name: "Interview R01", participantIds: [], tags: [], notes: "", interviewer: "" } as unknown as Project;

describe("reading a REFI-QDA project back", () => {
  it("leaves out the annotation codes that older exports of this app wrote", () => {
    const text = "Anna: Dus [lacht] ik ben moe.";
    const old = {
      name: "Oud",
      origin: "Polarity Transcribe 0.1.4",
      codes: [
        { guid: "g-lacht", name: "lacht", description: "" },
        { guid: "g-moe", name: "Vermoeidheid", description: "" },
      ],
      sources: [
        {
          guid: "s",
          name: "Interview",
          text,
          selections: [
            { start: 10, end: 17, codes: [{ guid: "g-lacht" }], memo: "" },
            { start: 18, end: 29, codes: [{ guid: "g-moe" }], memo: "" },
          ],
        },
      ],
      skipped: 0,
      coders: [],
    };
    expect(Array.from(text).slice(10, 17).join("")).toBe("[lacht]");
    const qda = withoutAnnotations(old);
    expect(qda.codes.map((c) => c.name)).toEqual(["Vermoeidheid"]);
    expect(qda.sources[0].selections.map((x) => x.codes[0].guid)).toEqual(["g-moe"]);
  });

  it("gets back the codes and passages this app exported, also from a pseudonymised text", () => {
    const codings = [
      { code: "c1", s: 5, e: 6.4, memo: "moe" },
      { code: "c2", s: 7, e: 8.9 },
    ];
    const exported = anonymizeTranscript(transcript, study.pseudonyms).transcript;
    const bytes = buildQdpx(study, [{ project, transcript: exported, date: "2026-12-01", codings }], { uiLanguage: "nl", projectName: "Werkdruk", version: "0.2.0" });
    const raw = readQdpx(bytes);
    // The annotation [zucht] is in the text only, not a code (older exports had it as one).
    expect(raw.codes.map((c) => c.name)).toEqual(["Vermoeidheid", "Werkdruk"]);
    const qda = withoutAnnotations(raw);
    expect(qda.name).toBe("Werkdruk");
    expect(qda.codes.map((c) => c.name)).toEqual(["Vermoeidheid", "Werkdruk"]);
    expect(qda.sources).toHaveLength(1);
    const source = qda.sources[0];
    expect(source.text.startsWith("Interviewer: Hoe gaat het met [naam 1]?")).toBe(true);
    // Placed on the original (not pseudonymised) transcript, by the words.
    const coded = source.selections;
    expect(coded).toHaveLength(2);
    const { places, found } = placeSelections(source.text, coded, transcript);
    // The pseudonyms and the annotation are not in the transcript's words; the rest is.
    expect(found).toBeGreaterThan(0.6);
    expect(places).toEqual([
      { s: 5, e: 6.4, speaker: "S2" },
      { s: 7, e: 8.9, speaker: "S2" },
    ]);
    // A passage from another text is not placed on words it does not have.
    const other = "Interviewer: Hoe gaat het met Jan?\nR01: Het weer is vandaag erg mooi en zonnig buiten.";
    const at = Array.from(other).length;
    expect(placeSelections(other, [{ start: at - 45, end: at }], transcript).places).toEqual([null]);
    // Same names: the study's own codes are reused, nothing is added twice.
    const merged = mergeCodebook(study.codes!, qda.codes);
    expect(merged.added).toBe(0);
    expect(merged.idFor.get(qda.codes[0].guid)).toBe("c1");
    const { codings: back } = codingsFrom(coded, places, merged.idFor, []);
    expect(back.map((c) => [c.code, c.s, c.e, c.memo])).toEqual([
      ["c1", 5, 6.4, "moe"],
      ["c2", 7, 8.9, ""],
    ]);
    // Imported again: nothing new.
    expect(codingsFrom(coded, places, merged.idFor, back).codings).toEqual([]);
  });

  it("reads nested codes, text inside the project file, and skips other sources", () => {
    const qde = `<?xml version="1.0" encoding="utf-8"?>
<Project xmlns="urn:QDA-XML:project:1.0" name="Uit MAXQDA" origin="MAXQDA 2024">
  <CodeBook><Codes>
    <Code guid="g1" name="Emoties" isCodable="false" color="#ff0000"><Description>Gevoelens</Description>
      <Code guid="g2" name="Boosheid" isCodable="true" color="#be185d">
        <Code guid="g3" name="Woede" isCodable="true"/>
      </Code>
    </Code>
  </Codes></CodeBook>
  <Users><User guid="u1" name="Anna"/><User guid="u2" name="Bram"/></Users>
  <Sources>
    <TextSource guid="t1" name="Interview R01">
      <PlainTextContent>R01: Ik word boos &amp; moe.</PlainTextContent>
      <PlainTextSelection guid="x" startPosition="5" endPosition="18" creatingUser="u1"><Description>boos</Description><Coding guid="y"><CodeRef targetGUID="g2"/></Coding><Coding guid="z" creatingUser="u2"><CodeRef targetGUID="g3"/></Coding></PlainTextSelection>
    </TextSource>
    <PDFSource guid="p1" name="Artikel" path="relative://a.pdf"/>
  </Sources>
</Project>`;
    const qda = readQdpx(zipSync({ "project.qde": strToU8(qde) }));
    expect(qda.origin).toBe("MAXQDA 2024");
    // One level of subcodes: a deeper code goes under the main code, with the level between in front.
    expect(qda.codes).toEqual([
      { guid: "g1", name: "Emoties", description: "Gevoelens", color: "#ff0000" },
      { guid: "g2", name: "Boosheid", parent: "g1", description: "", color: "#be185d" },
      { guid: "g3", name: "Boosheid / Woede", parent: "g1", description: "" },
    ]);
    expect(qda.coders).toEqual(["Anna", "Bram"]);
    expect(qda.skipped).toBe(1);
    expect(qda.sources[0].text).toBe("R01: Ik word boos & moe.");
    expect(qda.sources[0].selections).toEqual([
      {
        start: 5,
        end: 18,
        codes: [
          { guid: "g2", coder: "Anna" },
          { guid: "g3", coder: "Bram" },
        ],
        memo: "boos",
      },
    ]);
    // Into an empty codebook: the main code first, its subcodes under it.
    const merged = mergeCodebook([], qda.codes);
    const [main, sub, deeper] = merged.codes;
    expect([main.name, sub.name, sub.parent, deeper.name, deeper.parent]).toEqual(["Emoties", "Boosheid", main.id, "Boosheid / Woede", main.id]);
    // Anna is the researcher here; Bram's coding stays his.
    const place = { s: 1, e: 2, speaker: "S2" };
    const { codings } = codingsFrom(qda.sources[0].selections, [place], merged.idFor, [], (name) => (name === "Anna" ? undefined : name));
    expect(codings.map((c) => [c.code, c.coder])).toEqual([
      [sub.id, undefined],
      [deeper.id, "Bram"],
    ]);
    expect(nearestColor("#be185d", 0)).toBe(3);
    expect(nearestColor(undefined, 5)).toBe(5);
  });

  it("tells which interview a source is", () => {
    const other: Transcript = { ...transcript, paragraphs: [{ id: "z", speaker: "S1", start: 0, end: 2, items: [w("Iets", 0), w("heel", 0.5), w("anders.", 1)] }] };
    const source = { guid: "t", name: "Ander naam", text: "R01: Jan is moe. Hij werkt te veel.", selections: [] };
    expect(suggestInterview(source, [{ id: "x", name: "Iets", transcript: other }, { id: "p", name: "Interview R01", transcript }])).toEqual({ id: "p", found: 1 });
    expect(suggestInterview(source, [{ id: "x", name: "Iets", transcript: other }])).toBeNull();
  });

  it("refuses a file that is not a REFI-QDA project", () => {
    expect(() => readQdpx(zipSync({ "a.txt": strToU8("x") }))).toThrow(/REFI-QDA/);
    expect(() => readQdc(strToU8("<Project/>"), "x")).toThrow(/codebook/);
  });

  it("keeps a code's description when it has one", () => {
    const own: Code[] = [{ id: "c", name: "Steun", description: "Eigen", color: 1, memo: "" }];
    const merged = mergeCodebook(own, [{ guid: "g", name: "steun", description: "Anders" }]);
    expect(merged.codes).toEqual(own);
  });

  it("leaves out-of-range numeric XML entities intact instead of throwing", () => {
    expect(unescapeXml("a &#38; &#x2014; &#xFFFFFF; &#99999999; &#xD800;")).toBe("a & — &#xFFFFFF; &#99999999; &#xD800;");
  });

  it("handles sources/ prefixes, percent-encoded paths, CRLF line endings, and deduplicates self codings when coderName is set", () => {
    const qde =
      '<?xml version="1.0" encoding="utf-8"?>\r\n' +
      '<Project xmlns="urn:QDA-XML:project:1.0" name="Test">\r\n' +
      '  <CodeBook><Codes><Code guid="g1" name="Thema" isCodable="true"/></Codes></CodeBook>\r\n' +
      '  <Users><User guid="u1" name="Anna"/></Users>\r\n' +
      '  <Sources>\r\n' +
      '    <TextSource guid="t1" name="Interview 1" plainTextPath="internal://sources/My%20Interview.txt">\r\n' +
      '      <PlainTextSelection guid="x" startPosition="0" endPosition="5" creatingUser="u1"><Coding guid="y"><CodeRef targetGUID="g1"/></Coding></PlainTextSelection>\r\n' +
      '    </TextSource>\r\n' +
      '  </Sources>\r\n' +
      '</Project>\r\n';
    const bytes = zipSync({
      "project.qde": strToU8(qde),
      "sources/My Interview.txt": strToU8("Hallo wereld\r\ntweede regel"),
      // Unreferenced binary asset should be skipped without issue.
      "sources/huge.mp4": new Uint8Array([0, 1, 2, 3]),
    });
    const qda = readQdpx(bytes);
    expect(qda.sources).toHaveLength(1);
    expect(qda.sources[0].text).toBe("Hallo wereld\ntweede regel");
    const merged = mergeCodebook([], qda.codes);
    const id = merged.idFor.get("g1")!;
    // Existing coding has coder: "Anna", imported coding maps to undefined (or "Anna") with me = "Anna": no duplicate.
    const existing = [{ id: "e1", code: id, s: 1.0, e: 1.02, speaker: "S1", memo: "", createdAt: 0, coder: "Anna" }];
    const { codings } = codingsFrom(qda.sources[0].selections, [{ s: 1.0, e: 1.02, speaker: "S1" }], merged.idFor, existing, () => undefined, "Anna");
    expect(codings).toEqual([]);
  });
});

describe("exchanging coding work with a fellow coder", () => {
  const A = "6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f";
  const B = "0a1b2c3d-4e5f-4a6b-9c7d-8e9f0a1b2c3d";
  const rules = [{ find: "Erasmus MC", replace: "[ziekenhuis]" }];
  const book: Code[] = [
    { id: A, name: "Contact met Erasmus MC", description: "Over het ziekenhuis Erasmus MC", color: 0, memo: "" },
    { id: B, name: "Werkdruk", description: "", color: 1, memo: "" },
  ];
  // Coder A's export, pseudonymised (as by default): the code names too.
  const exported = () =>
    readQdpx(
      buildQdpx({ ...study, pseudonyms: rules, codes: anonymizeCodes(book, rules) }, [{ project, transcript, date: "2026-12-01", codings: [{ code: A, s: 5, e: 6.4 }, { code: B, s: 7, e: 8.9 }] }], {
        uiLanguage: "nl",
        projectName: "Werkdruk",
        version: "1.0.0",
      }),
    );

  it("writes each code's own id as its GUID, unique in the file", () => {
    const qda = exported();
    expect(qda.codes.map((c) => [c.guid, c.name])).toEqual([
      [A, "Contact met [ziekenhuis]"],
      [B, "Werkdruk"],
    ]);
    // An id that is not a UUID, or one twice, gets a GUID of its own.
    const guids = codeGuids([...book, { ...book[0], id: "c1" }, { ...book[0], id: A.toUpperCase() }]);
    const all = [...guids.values()];
    expect(new Set(all).size).toBe(4);
    expect(guids.get(A)).toBe(A);
    expect(guids.get("c1")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it("finds a pseudonymised code by its GUID: no second code, the codings on the right one", () => {
    const qda = exported();
    const merged = mergeCodebook(book, qda.codes);
    expect(merged.added).toBe(0);
    expect(merged.codes).toEqual(book);
    expect(qda.codes.map((c) => merged.idFor.get(c.guid))).toEqual([A, B]);
  });

  it("still finds codes by name in a study whose codes have other ids, and keeps a new code's GUID as its id", () => {
    const other: Code[] = [{ id: "c9", name: "Werkdruk", description: "", color: 3, memo: "" }];
    const merged = mergeCodebook(other, exported().codes);
    expect(merged.idFor.get(B)).toBe("c9");
    expect(merged.added).toBe(1);
    const made = merged.codes.find((c) => c.name === "Contact met [ziekenhuis]")!;
    expect(made.id).toBe(A);
    // The next exchange finds it by its GUID, also after the sender renamed it.
    const again = mergeCodebook(merged.codes, [{ guid: A, name: "Contact met het ziekenhuis", description: "" }]);
    expect([again.added, again.idFor.get(A)]).toEqual([0, A]);
  });

  it("does not take a code found by its GUID for another code with its name", () => {
    // The sender renamed A and made a new code with A's old name: two codes, not one.
    const C = "11111111-2222-4333-8444-555555555555";
    const merged = mergeCodebook(book, [
      { guid: A, name: "Contact met een ziekenhuis", description: "" },
      { guid: C, name: "Contact met Erasmus MC", description: "" },
    ]);
    expect(merged.idFor.get(A)).toBe(A);
    expect(merged.idFor.get(C)).toBe(C);
    expect(merged.codes.find((c) => c.id === C)?.name).toBe("Contact met Erasmus MC (2)");
  });
});

it("never guesses an absent short passage from neighbouring matches", () => {
  const text = "Ik ben blij met de uitslag.";
  const items = text.replace("blij", "boos").split(" ").map((word, i) => w(word, i));
  const target = { ...transcript, paragraphs: [{ ...transcript.paragraphs[0], items }] };
  expect(placeSelections(text, [{ start: 7, end: 11 }], target).places).toEqual([null]);
  expect(placeSelections(text, [{ start: 3, end: 6 }], target).places[0]).not.toBeNull();
});

describe("files of other programs", () => {
  const text = "Interviewer: Hoe gaat het met Jan?\r\n\r\nR01: Jan is moe. [zucht] 😀 Hij werkt te veel.\r\n";
  /** A project with one text with Windows line ends, "te veel." coded, counted in the file or in the text with "\n" only. */
  const made = (origin: string, counted: string) => {
    const start = Array.from(counted.slice(0, counted.indexOf("te veel."))).length;
    const qde = `<Project xmlns="urn:QDA-XML:project:1.0" name="P" origin="${origin}"><CodeBook><Codes><Code guid="g" name="Druk" isCodable="true"/></Codes></CodeBook><Sources><TextSource guid="t" name="R01" plainTextPath="internal://t.txt"><PlainTextSelection guid="x" startPosition="${start}" endPosition="${start + 8}"><Coding guid="y"><CodeRef targetGUID="g"/></Coding></PlainTextSelection></TextSource></Sources></Project>`;
    const [source] = readQdpx(zipSync({ "project.qde": strToU8(qde), "Sources/T.txt": strToU8("\ufeff" + text) })).sources;
    const [sel] = source.selections;
    return Array.from(source.text).slice(sel.start, sel.end).join("");
  };

  it("finds the coded words in a text with Windows line ends, however the program counts a line end", () => {
    // The standard counts the characters of the file, so "\r\n" is two (MAXQDA, NVivo).
    expect(made("MAXQDA 2024", text)).toBe("te veel.");
    // ATLAS.ti and QualCoder count it as one.
    expect(made("ATLAS.ti Win 24", text.replace(/\r\n/g, "\n"))).toBe("te veel.");
    expect(made("", text.replace(/\r\n/g, "\n"))).toBe("te veel.");
  });

  it("puts a passage back that is mostly silences, sounds and other annotations", () => {
    const t: Transcript = {
      ...transcript,
      paragraphs: [{ id: "b", speaker: "S2", start: 5, end: 20, items: [w("Tja.", 5), { k: "p", s: 6, e: 10 }, { k: "n", t: "[zucht]", s: 10 }, { k: "b", sp: "S1", t: "hm-hm", s: 10, e: 10.3 }, w("Moeilijk.", 11), w("Heel", 12), w("moeilijk.", 13)] }],
    };
    const bytes = buildQdpx(study, [{ project, transcript: t, date: "2026-12-01", codings: [{ code: "c1", s: 5, e: 11.4 }] }], { uiLanguage: "nl", projectName: "P", version: "" });
    const [source] = readQdpx(bytes).sources;
    expect(placeSelections(source.text, source.selections, t).places).toEqual([{ s: 5, e: 11.4, speaker: "S2" }]);
  });

  it("keeps the lines before the first turn when a document becomes a new interview", () => {
    const { transcript: t, notes } = interviewFrom({ guid: "t", name: "x", text: "Veldnotities\nHet regende.\nI: Hallo?\nR: Dag.\nI: Goed?\nR: Ja.", selections: [] }, "nl", "Uit P");
    expect(t.paragraphs).toHaveLength(4);
    expect(notes).toBe("Uit P\nVeldnotities\nHet regende.");
  });

  it("does not compare a text with every interview of the study when one fits", () => {
    const words = (n: number, seed: number) => Array.from({ length: n }, (_, i) => `w${((i * 7919 + seed * 104729) % 997).toString(36)}${(i * seed) % 13}`);
    const candidates = Array.from({ length: 12 }, (_, k) => ({ id: `i${k}`, name: "", transcript: { ...transcript, paragraphs: [{ id: "a", speaker: "S1", start: 0, end: 9, items: words(3000, k + 1).map((x, i) => w(x, i)) }] } }));
    let read = 0;
    // Aligning reads the speakers' names, so this counts the interviews it was compared with.
    const counted = candidates.map((c) => ({ ...c, transcript: Object.defineProperty({ ...c.transcript }, "speakers", { get: () => (read++, []) }) as Transcript }));
    expect(suggestInterview({ guid: "t", name: "", text: words(3000, 12).join(" "), selections: [] }, counted)).toEqual({ id: "i11", found: 1 });
    expect(read).toBe(1);
  });
});

describe("a codebook on its own (.qdc)", () => {
  it("comes back as it was exported", () => {
    const code = (id: string, name: string, parent = ""): Code => ({ id, name, description: `Over ${name} & <meer>`, color: 3, memo: "", parent }) as Code;
    const book = [code("a", "Werkdruk"), code("b", "Nachtdienst", "a"), code("c", "Waardering")];
    const read = readQdc(buildQdc(book, "1.0.1"), "Mijn codeboek");
    expect([read.name, read.sources, read.coders]).toEqual(["Mijn codeboek", [], []]);
    const merged = mergeCodebook([code("z", "waardering")], withoutAnnotations(read).codes);
    // The one that was there already is not doubled.
    expect(merged.added).toBe(2);
    expect(merged.codes.map((c) => c.name)).toEqual(["waardering", "Werkdruk", "Nachtdienst"]);
    expect(merged.codes[2].parent).toBe(merged.codes[1].id);
    expect(merged.codes[1].description).toBe("Over Werkdruk & <meer>");
  });

  it("reads one from another program, with a byte order mark and deeper levels", () => {
    const xml = '\ufeff<?xml version="1.0" encoding="utf-8"?><CodeBook xmlns="urn:QDA-XML:codebook:1.0" origin="ATLAS.ti"><Codes><Code guid="1" name="A" isCodable="true"><Description>x</Description><Code guid="2" name="B" isCodable="true"><Code guid="3" name="C" isCodable="true"/></Code></Code></Codes><Sets/></CodeBook>';
    const read = readQdc(strToU8(xml), "x");
    expect(read.origin).toBe("ATLAS.ti");
    expect(read.codes.map((c) => [c.name, c.parent])).toEqual([["A", undefined], ["B", "1"], ["B / C", "1"]]);
  });
});
