// REFI-QDA project exchange (.qdpx): one file with a whole study, readable by ATLAS.ti,
// MAXQDA, NVivo, QDA Miner, Quirkos, QualCoder and others.
//
// The file is a zip with project.qde (QDA-XML 1.0, see the official Project.xsd of 18 March
// 2019) and the transcripts as plain text in sources/. What goes in:
// - every interview as a text source, with its notes as description and its details as
//   document variables (participant, date, interviewer);
// - every participant as a case with the participant attributes as case variables;
// - every interview tag as a set (document group) of the interviews that carry it;
// - the study's codebook (codes with their description and memo, each code's id as its GUID) and
//   the passages coded with them, each from its first to its last word.
//
// Annotations such as [lacht] stay in the text but are not codes: ATLAS.ti showed them as codes
// next to the researcher's own ("laughs", "short pause"), which cluttered the codebook. Duration
// is not a variable either: ATLAS.ti turns every variable value into a document group.
//
// The transcripts are text only: the analysis programs do not reliably keep the link between
// a transcript and its audio through this format. For that, export with timestamps instead.

import { strToU8, zipSync } from "fflate";
import type { Code, Language, Project, Study, Transcript } from "../lib/types";
import { itemText, speakerName } from "../lib/transcript";
import { codeColor, codeTree } from "../lib/coding";

export interface QdpxInterview {
  project: Project;
  transcript: Transcript;
  /** Interview date as YYYY-MM-DD. */
  date: string;
  /** Passages coded with codes of the codebook (transcript time). */
  codings?: QdpxCoding[];
}

export interface QdpxCoding {
  /** Id of the code. */
  code: string;
  s: number;
  e: number;
  memo?: string;
  /** Who coded it; missing = the researcher exporting. */
  coder?: string;
}

const LABELS: Record<Language, { participant: string; date: string; interviewer: string }> = {
  nl: { participant: "Deelnemer", date: "Datum", interviewer: "Interviewer" },
  en: { participant: "Participant", date: "Date", interviewer: "Interviewer" },
};

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Characters XML 1.0 does not allow.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
}

function guid(): string {
  return crypto.randomUUID();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Each code's GUID in the file: its own id, which the app makes as a UUID, so a fellow coder's
 * copy (whose codes came from such a file) recognises the code even when its name was
 * pseudonymised or changed. A fresh one for an id that is not a UUID or is in the file already.
 */
export function codeGuids(book: Code[]): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const c of book) {
    let g = UUID.test(c.id) ? c.id.toLowerCase() : guid();
    if (used.has(g)) g = guid();
    used.add(g);
    out.set(c.id, g);
  }
  return out;
}

/** Length in characters as QDA programs count them (code points). */
const len = (s: string) => Array.from(s).length;

/** Where a spoken word is in the text, and the middle of its time. */
interface Placed {
  start: number;
  end: number;
  mid: number;
}

/** The transcript as plain text ("Speaker: text" per turn), and where each word is. */
export function transcriptText(t: Transcript): { text: string; words: Placed[] } {
  const parts: string[] = [];
  let offset = 0;
  const push = (chunk: string) => {
    parts.push(chunk);
    offset += len(chunk);
  };
  const words: Placed[] = [];
  t.paragraphs.forEach((p, i) => {
    if (i > 0) push("\n\n");
    push(`${speakerName(t, p.speaker)}: `);
    p.items.forEach((item, k) => {
      if (k > 0) push(" ");
      const piece = itemText(item, t);
      const start = offset;
      const pieceLen = len(piece);
      if (item.k === "w" || item.k === "b") words.push({ start, end: start + pieceLen, mid: (item.s + item.e) / 2 });
      parts.push(piece);
      offset += pieceLen;
    });
  });
  parts.push("\n");
  return { text: parts.join(""), words };
}

/** A coded passage as a text selection: from its first word to its last (by time). */
export function codedRange(words: Placed[], s: number, e: number): { start: number; end: number } | null {
  const inside = words.filter((w) => w.mid >= s - 0.01 && w.mid <= e + 0.01);
  if (inside.length === 0) return null;
  return { start: Math.min(...inside.map((w) => w.start)), end: Math.max(...inside.map((w) => w.end)) };
}

/** The codebook as QDA-XML <Code> elements: main codes with their subcodes inside, the memo after the description. */
function codeElements(book: Code[], guids: Map<string, string>, out: string[]) {
  const writeCode = (c: Code) => {
    const about = [c.description.trim(), c.memo.trim() && `Memo: ${c.memo.trim()}`].filter(Boolean).join("\n\n");
    const subs = book.filter((x) => x.parent === c.id);
    const open = `<Code guid="${guids.get(c.id)}" name="${esc(c.name)}" isCodable="true" color="${codeColor(c)}"`;
    if (!about && subs.length === 0) {
      out.push(`${open}/>`);
      return;
    }
    out.push(`${open}>${about ? `<Description>${esc(about)}</Description>` : ""}`);
    subs.forEach(writeCode);
    out.push("</Code>");
  };
  for (const { code } of codeTree(book)) if (!code.parent || !book.some((x) => x.id === code.parent)) writeCode(code);
}

/**
 * The codebook alone as a REFI-QDA codebook (.qdc, Codebook.xsd 1.0): codes, subcodes,
 * descriptions with the memo, and colours. ATLAS.ti, MAXQDA and NVivo read it into a project that
 * is already open, where a whole .qdpx can only be opened as a new project.
 */
export function buildQdc(book: Code[], version: string): Uint8Array {
  const out = ['<?xml version="1.0" encoding="utf-8"?>', `<CodeBook xmlns="urn:QDA-XML:codebook:1.0" origin="Polarity Transcribe ${esc(version)}">`, "<Codes>"];
  codeElements(book, codeGuids(book), out);
  out.push("</Codes>", "</CodeBook>");
  return strToU8(out.join("\n") + "\n");
}

export function buildQdpx(
  study: Study | null,
  interviews: QdpxInterview[],
  options: { uiLanguage: Language; projectName: string; version: string; coderName?: string },
): Uint8Array {
  const L = LABELS[options.uiLanguage];
  const now = new Date().toISOString();
  const user = guid();
  // One user per coder, so another program (or a fellow coder's copy of this app) can tell them apart.
  const me = options.coderName?.trim() || study?.interviewer || "Polarity Transcribe";
  const users = new Map<string, string>([[me, user]]);
  for (const iv of interviews) for (const c of iv.codings ?? []) if (c.coder && !users.has(c.coder)) users.set(c.coder, guid());
  const userOf = (coder?: string) => users.get(coder || me) ?? user;
  const files: Record<string, Uint8Array> = {};

  // ---- the codebook and the texts
  const book: Code[] = study?.codes ?? [];
  const bookGuids = codeGuids(book);
  const prepared = interviews.map((iv) => {
    const { text, words } = transcriptText(iv.transcript);
    const coded = (iv.codings ?? [])
      .filter((c) => bookGuids.has(c.code))
      .map((c) => ({ ...c, range: codedRange(words, c.s, c.e) }))
      .filter((c): c is QdpxCoding & { range: { start: number; end: number } } => c.range !== null);
    const sourceGuid = guid();
    files[`sources/${sourceGuid}.txt`] = strToU8(text);
    return { iv, sourceGuid, coded };
  });

  // ---- variables
  const v = { participant: guid(), date: guid(), interviewer: guid() };
  const attributes = (study?.attributes ?? []).map((name) => ({ name, guid: guid() }));

  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="utf-8"?>');
  out.push(
    `<Project xmlns="urn:QDA-XML:project:1.0" name="${esc(options.projectName)}" origin="Polarity Transcribe ${esc(options.version)}" creatingUserGUID="${user}" creationDateTime="${now}" modifyingUserGUID="${user}" modifiedDateTime="${now}">`,
  );
  out.push(`<Users>${[...users].map(([name, g]) => `<User guid="${g}" name="${esc(name)}"/>`).join("")}</Users>`);

  if (book.length > 0) {
    out.push("<CodeBook><Codes>");
    codeElements(book, bookGuids, out);
    out.push("</Codes></CodeBook>");
  }

  out.push("<Variables>");
  out.push(`<Variable guid="${v.participant}" name="${esc(L.participant)}" typeOfVariable="Text"/>`);
  out.push(`<Variable guid="${v.date}" name="${esc(L.date)}" typeOfVariable="Date"/>`);
  out.push(`<Variable guid="${v.interviewer}" name="${esc(L.interviewer)}" typeOfVariable="Text"/>`);
  for (const a of attributes) out.push(`<Variable guid="${a.guid}" name="${esc(a.name)}" typeOfVariable="Text"/>`);
  out.push("</Variables>");

  // ---- cases: the participants who took part in at least one exported interview
  const participants = (study?.participants ?? []).filter((p) => prepared.some((x) => x.iv.project.participantIds.includes(p.id)));
  if (participants.length > 0) {
    out.push("<Cases>");
    for (const p of participants) {
      out.push(`<Case guid="${guid()}" name="${esc(p.code)}">`);
      if (p.notes.trim()) out.push(`<Description>${esc(p.notes)}</Description>`);
      for (const a of attributes) {
        const value = p.attributes[a.name]?.trim();
        if (value) out.push(`<VariableValue><VariableRef targetGUID="${a.guid}"/><TextValue>${esc(value)}</TextValue></VariableValue>`);
      }
      for (const x of prepared.filter((x) => x.iv.project.participantIds.includes(p.id))) out.push(`<SourceRef targetGUID="${x.sourceGuid}"/>`);
      out.push("</Case>");
    }
    out.push("</Cases>");
  }

  // ---- sources
  if (prepared.length > 0) {
    out.push("<Sources>");
    for (const { iv, sourceGuid, coded } of prepared) {
      const project = iv.project;
      out.push(
        `<TextSource guid="${sourceGuid}" name="${esc(project.name)}" plainTextPath="internal://${sourceGuid}.txt" creatingUser="${user}" creationDateTime="${now}">`,
      );
      if (project.notes.trim()) out.push(`<Description>${esc(project.notes)}</Description>`);
      for (const c of coded) {
        const name = book.find((b) => b.id === c.code)?.name ?? "";
        const by = userOf(c.coder);
        out.push(
          `<PlainTextSelection guid="${guid()}" name="${esc(name)}" startPosition="${c.range.start}" endPosition="${c.range.end}" creatingUser="${by}" creationDateTime="${now}">` +
            (c.memo?.trim() ? `<Description>${esc(c.memo.trim())}</Description>` : "") +
            `<Coding guid="${guid()}" creatingUser="${by}" creationDateTime="${now}"><CodeRef targetGUID="${bookGuids.get(c.code)}"/></Coding>` +
            "</PlainTextSelection>",
        );
      }
      const codes = project.participantIds
        .map((id) => study?.participants.find((p) => p.id === id)?.code)
        .filter(Boolean)
        .join(", ");
      if (codes) out.push(`<VariableValue><VariableRef targetGUID="${v.participant}"/><TextValue>${esc(codes)}</TextValue></VariableValue>`);
      out.push(`<VariableValue><VariableRef targetGUID="${v.date}"/><DateValue>${iv.date}</DateValue></VariableValue>`);
      if (project.interviewer.trim()) {
        out.push(`<VariableValue><VariableRef targetGUID="${v.interviewer}"/><TextValue>${esc(project.interviewer)}</TextValue></VariableValue>`);
      }
      out.push("</TextSource>");
    }
    out.push("</Sources>");
  }

  // ---- sets: one per interview tag
  const tags = [...new Set(prepared.flatMap((x) => x.iv.project.tags))].sort((a, b) => a.localeCompare(b));
  if (tags.length > 0) {
    out.push("<Sets>");
    for (const tag of tags) {
      out.push(`<Set guid="${guid()}" name="${esc(tag)}">`);
      for (const x of prepared.filter((x) => x.iv.project.tags.includes(tag))) out.push(`<MemberSource targetGUID="${x.sourceGuid}"/>`);
      out.push("</Set>");
    }
    out.push("</Sets>");
  }

  if (study?.notes.trim()) out.push(`<Description>${esc(study.notes)}</Description>`);
  out.push("</Project>");

  files["project.qde"] = strToU8(out.join("\n"));
  return zipSync(files, { level: 6 });
}
