// QA harness: a study with real-looking names planted in every free text field, and a search for
// them through everything that is written (container formats unpacked).
import { unzipSync } from "fflate";
import type { Code, Coding, Item, Project, ProjectExtras, Quote, Study, Transcript } from "@/lib/types";

/** Which rule list knows the name: the study's, or one interview's. */
export const NAMES = { study: "Sanne-Marie", a: "Bakker", b: "Kuipers", c: "Overmars", d: "Dekkers" };
const EVERY = Object.values(NAMES).join(" en ");
export const SECRET = /sanne|marie|bakker|kuipers|overmars|dekkers|vries|zorgpad/gi;

const w = (t: string, s: number, f = false): Item => ({ k: "w", t, s, e: s + 0.4, c: 1, ...(f ? { f: true } : {}) });

export function transcript(own: string): Transcript {
  return {
    version: 1,
    language: "nl",
    duration: 120,
    speakers: [
      { id: "S1", name: `Interviewer ${NAMES.study}` },
      { id: "S2", name: `Mevrouw ${own}` },
    ],
    paragraphs: [
      {
        id: "p1", speaker: "S1", start: 0, end: 8,
        items: [
          w("Dag", 0), w(`${own},`, 1), w("ik", 2), w("ben", 2.5), w(NAMES.study, 3), w("van", 4),
          { k: "n", t: `[${own} lacht]`, s: 4.5 },
          { k: "b", sp: "S2", t: `ja ${NAMES.study}`, s: 5, e: 5.4 },
          w("het", 6), w(`[${own}]`, 6.5, true), w("ziekenhuis.", 7),
        ],
      },
      {
        id: "p2", speaker: "S2", start: 10, end: 20,
        items: [
          w("Mijn", 10), w("arts", 10.5), w("Jan", 11), w("[uhm]", 11.5, true), { k: "p", s: 12, e: 14 }, w("de", 14),
          { k: "b", sp: "S1", t: "hm-hm", s: 14.5, e: 14.8 }, { k: "n", t: "[hoest]", s: 14.9 }, w("Vries,", 15), w(`${own}'s`, 16), w("huisarts,", 17), w("zei", 18), w(`(${own.toUpperCase()})`, 19), w("dat.", 19.5),
        ],
      },
    ],
  };
}

const source = (file: string) => ({ fileName: file, originalPath: `/Users/sanne/Opnames/${file}`, duration: 120, channels: 1, stereo: {} as never, trimStart: 0, trimEnd: 120, modifiedMs: 1_760_000_000_000 });

function project(id: string, own: string, more: Partial<Project> = {}): Project {
  return {
    id, name: `Interview ${own} en ${NAMES.study}`, createdAt: 1, updatedAt: 1, language: "nl", sources: [source(`${own} ${NAMES.study}.m4a`)] as never, splitStereo: null, speakerCount: 2,
    pauseThreshold: 1, verbatim: true, glossary: [own, NAMES.study], model: null, status: "ready", duration: 120, error: null, dir: `/x/${id}`, layout: "single",
    studyId: "study", participantIds: [`part-${id}`], interviewDate: "2026-03-05", interviewer: `${NAMES.study} (collega van ${own})`, tags: [`Familie ${EVERY}`], notes: `Afgesproken met ${own} en ${NAMES.study}.`,
    review: "checked", ...more,
  } as unknown as Project;
}

const code = (id: string, name: string, parent?: string): Code => ({ id, name, description: `Alles over ${EVERY}.`, color: 0, memo: `Idee van ${EVERY}.`, ...(parent ? { parent } : {}) });
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

export const study = (): Study =>
  ({
    id: "study", name: `Zorg rond ${EVERY}`, createdAt: 1, updatedAt: 1, language: "nl", glossary: [EVERY], pauseThreshold: 1, interviewer: `${EVERY}`, interviewerLabel: "Interviewer", participantPrefix: "R",
    attributes: [`Band met ${EVERY}`], tags: [`Familie ${EVERY}`],
    participants: ["a", "b", "c", "d"].map((id, i) => ({ id: `part-${id}`, code: `R0${i + 1}`, attributes: { [`Band met ${EVERY}`]: `buur van ${EVERY}` }, notes: `Kent ${EVERY}.` })),
    notes: `Studie met ${EVERY}.`, pseudonyms: [{ find: NAMES.study, replace: "[naam 1]" }], keepTerms: [], voiceRecognition: false, languageModel: true,
    codes: [code(ID(1), `Zorg voor ${EVERY}`), code(ID(2), `Ruzie met ${EVERY}`, ID(1))],
    codebookLog: [
      { at: 1_760_000_000_000, kind: "added", names: [`Zorg voor ${EVERY}`] },
      { at: 1_760_000_100_000, kind: "described", code: ID(1), names: [`Zorg voor ${EVERY}`], text: `Alles over ${EVERY}.` },
      { at: 1_760_000_200_000, kind: "checked", code: ID(1), names: [`Zorg voor ${EVERY}`, `Interview ${EVERY}`], to: "a" },
    ],
    customTags: [`[${EVERY} huilt]`], hiddenTags: [],
  }) as unknown as Study;

const coding = (id: string, c: string, s: number, e: number, own: string, coder?: string): Coding => ({ id, code: c, s, e, speaker: "S2", memo: `Over ${own} en ${NAMES.study}`, createdAt: 1, ...(coder ? { coder } : {}) });

export function extras(own: string): ProjectExtras {
  const quote: Quote = { id: "q", text: `arts Jan [uhm] [stilte 2.0s] de [Interviewer: hm-hm] [hoest] Vries, ${own}'s huisarts,`, s: 10.5, e: 17.4, speaker: "S2", note: `Mooi citaat van ${own} en ${NAMES.study}`, createdAt: 1 } as Quote;
  return {
    anonymize: [{ find: own, replace: `[naam ${own.length}${own[0]}]` }, { find: "Jan de Vries", replace: "[arts]" }],
    customTags: [`[${own} zucht]`], quotes: [quote],
    codings: [coding("c1", ID(1), 10, 19.9, own), coding("c2", ID(2), 10.5, 17.4, own), coding("c3", ID(1), 1, 7.4, own, "Codeur 2")],
  };
}

export const projects = () => [project("a", NAMES.a), project("b", NAMES.b), project("c", NAMES.c, { review: "todo" } as never), project("d", NAMES.d, { status: "processing" } as never)];
const OWN: Record<string, string> = { a: NAMES.a, b: NAMES.b, c: NAMES.c, d: NAMES.d };
export const transcriptOf = (id: string) => transcript(OWN[id]);
export const extrasOf = (id: string) => extras(OWN[id]);

// ------------------------------------------------------------------ searching what was written

export interface Written {
  path: string;
  bytes: Uint8Array | string;
}

const decode = (b: Uint8Array | string) => (typeof b === "string" ? b : new TextDecoder().decode(b));

/** Every planted name in the file: in its name, and in every part of it, with some text around it. */
export function leaks(files: Written[], secret = SECRET): string[] {
  const out: string[] = [];
  const look = (where: string, text: string) => {
    // Also as the reader sees it: without mark-up between the letters, entities decoded.
    for (const [how, s] of [["", text], [" (text)", text.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"')]] as const) {
      for (const m of s.normalize("NFC").matchAll(secret)) out.push(`${where}${how}: …${s.slice(Math.max(0, m.index - 50), m.index + 40).replace(/\s+/g, " ")}…`);
    }
  };
  const open = (where: string, bytes: Uint8Array | string) => {
    if (typeof bytes !== "string" && bytes[0] === 0x50 && bytes[1] === 0x4b) {
      for (const [name, part] of Object.entries(unzipSync(bytes))) {
        look(`${where}!entry name`, name);
        open(`${where}!${name}`, part);
      }
    } else look(where, decode(bytes));
  };
  for (const f of files) {
    look("file name", f.path);
    open(f.path, f.bytes);
  }
  return [...new Set(out)];
}

/** The leaks per place, short enough to read. */
export function summary(files: Written[]): string[] {
  const by = new Map<string, Set<string>>();
  for (const l of leaks(files)) {
    if (l.includes(" (text): ")) continue;
    const at = l.indexOf(": …");
    const where = l.slice(0, at).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "<guid>");
    const around = l.slice(at + 3).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "<guid>");
    if (!by.has(where)) by.set(where, new Set());
    by.get(where)!.add(around);
  }
  return [...by].map(([k, v]) => `${k}\n      ${[...v].slice(0, 14).join("\n      ")}${v.size > 14 ? `\n      (+${v.size - 14})` : ""}`);
}
