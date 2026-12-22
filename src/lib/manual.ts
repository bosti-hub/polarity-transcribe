// Transcripts made outside the app: typed by hand, or exported and corrected in Word. They come
// in as an interview without audio (to read, edit and code), and can be linked to the recording
// later or straight away ("sync"): the app transcribes the recording as usual and then gives
// the researcher's own words the recogniser's times (see align.ts). The text stays the
// researcher's; only the times come from the recording.

import { unzipSync, strFromU8 } from "fflate";
import { alignWords, clockMap, timesFor, type Span } from "./align";
import { anonymizeText } from "./anonymize";
import { BRACKET, PAUSE_RE } from "./transcript";
import type { AnonymizeRule, Coding, Item, Language, Paragraph, Project, ProjectExtras, Speaker, Transcript } from "./types";
import { unescapeXml } from "./xml";

// ------------------------------------------------------------------ reading files

/** The cell of a table row that holds several turns ("I: …", "R: …"), after nothing but line numbers; -1 without one. */
function turnsCell(cells: string[]): number {
  const k = cells.findIndex((c) => (c.match(/^[^\s:][^:\n]{0,31}:\s/gm)?.length ?? 0) >= 2);
  return cells.slice(0, Math.max(0, k)).every((c) => /^[\d.\s]*$/.test(c)) ? k : -1;
}

/**
 * The paragraphs of a Word document as lines of text. Text that was deleted with track changes
 * is left out and inserted text is kept (as Word shows it with all changes accepted), and moved
 * text only at its new place; a table row becomes one line with its cells separated by tabs, or,
 * when it holds several turns (a transcript beside a column for codes), a line per paragraph. With
 * `skipStyles`, paragraphs in those paragraph styles (Word's style ids, lower case) are left out.
 */
export function docxParagraphs(bytes: Uint8Array, skipStyles?: Set<string>): string[] {
  // The package says which part is the text: Word for the web can name it "word/document2.xml".
  const rels = unzipSync(bytes, { filter: (f) => f.name === "_rels/.rels" })["_rels/.rels"];
  const main = rels && strFromU8(rels).match(/<Relationship\b[^>]*\/officeDocument"[^>]*>/)?.[0].match(/\bTarget="\/?([^"]+)"/)?.[1];
  const [xml] = Object.values(unzipSync(bytes, { filter: (f) => f.name === (main || "word/document.xml") }));
  if (!xml) throw new Error("not a Word document");
  // Word writes a text box twice: as a drawing and, for old versions, as a fallback.
  const doc = strFromU8(xml).replace(/<mc:Fallback\b[^>]*>[\s\S]*?<\/mc:Fallback>/g, "");
  const lines: string[] = [];
  let line = "";
  let cells: string[] | null = null;
  let cell = "";
  let style = "";
  // A text box stands inside the paragraph it is anchored to: its lines come after that paragraph.
  let anchor: string | null = null;
  const boxed: string[] = [];
  const push = () => {
    (anchor === null ? lines : boxed).push(line);
    line = "";
  };
  const tokens = /<(\/?)w:(pStyle|p|tr|tc|t|tab|noBreakHyphen|br|cr|delText|del|moveFrom|txbxContent)\b([^>]*?)(\/?)>|([^<]+)/g;
  let inText = false;
  let deleted = 0;
  for (const m of doc.matchAll(tokens)) {
    const [, close, tag, attrs, selfClose, text] = m;
    if (text !== undefined) {
      if (inText && deleted === 0) {
        if (cells) cell += unescapeXml(text);
        else line += unescapeXml(text);
      }
      continue;
    }
    const opening = !close && !selfClose;
    switch (tag) {
      case "t":
        inText = opening;
        break;
      case "delText":
        inText = false;
        break;
      // Deleted text, and the old place of moved text (its new place, w:moveTo, is kept like inserted text).
      case "del":
      case "moveFrom":
        if (!selfClose) deleted += close ? -1 : 1;
        break;
      case "tab":
        if (cells) cell += "\t";
        else line += "\t";
        break;
      case "noBreakHyphen":
        if (deleted > 0) break;
        if (cells) cell += "-";
        else line += "-";
        break;
      case "txbxContent":
        if (cells) break;
        if (opening) {
          anchor = line;
          line = "";
        } else if (close && anchor !== null) {
          line = anchor;
          anchor = null;
        }
        break;
      case "br":
      case "cr":
        if (cells) cell += " ";
        else push();
        break;
      case "pStyle":
        style = (attrs.match(/w:val="([^"]*)"/)?.[1] ?? "").toLowerCase();
        break;
      case "p":
        if (opening) style = "";
        if (close) {
          if (cells) cell += "\n";
          else {
            if (!skipStyles?.has(style)) push();
            line = "";
            if (anchor === null) lines.push(...boxed.splice(0));
          }
        }
        break;
      case "tr":
        if (opening) cells = [];
        else if (close && cells) {
          const k = turnsCell(cells);
          if (k >= 0) lines.push(...cells.slice(k).join("\n").split("\n"));
          else lines.push(cells.map((c) => c.replace(/\s*\n\s*/g, " ")).join("\t"));
          cells = null;
        }
        break;
      case "tc":
        if (opening) cell = "";
        else if (close && cells) cells.push(cell.trim());
        break;
    }
  }
  if (line) lines.push(line);
  return lines.map((l) => l.replace(/[  ]+/g, " ").trim());
}

/**
 * The text of a plain text file: UTF-8, UTF-16 when it says so with a byte order mark, or else
 * Windows-1252, which Word on Windows writes for "Plain text" and older editors for any text.
 */
function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Damaged UTF-8 still has most of its accented letters; read as UTF-8, Windows-1252 has none.
    const text = new TextDecoder("utf-8").decode(bytes);
    const lost = text.match(/\ufffd/g)?.length ?? 0;
    const read = text.match(/[^\x00-\x7f\ufffd]/g)?.length ?? 0;
    return read >= lost ? text : new TextDecoder("windows-1252").decode(bytes);
  }
}

/** The lines of a plain text file; of a Markdown file without the backslashes the app's export writes. */
export function textParagraphs(bytes: Uint8Array, markdown = false): string[] {
  return decodeText(bytes)
    .replace(/^﻿/, "")
    .split(/\r\n?|\n/)
    .map((l) => (markdown ? l.replace(/\\([\\`*_<>])/g, "$1") : l).replace(/[  ]+/g, " ").trim());
}

// ------------------------------------------------------------------ turns

export interface ManualTurn {
  /** The speaker as written ("I", "R02", "Interviewer"), or "" when the text has no speakers. */
  label: string;
  text: string;
  /** Time written at the turn, in seconds, if any. */
  time?: number;
  /** True when `time` came from a trailing f4/MAXQDA marker (#hh:mm:ss-x#), which marks the turn's end. */
  trailingTime?: boolean;
}

export interface ManualDoc {
  /** Lines before the first turn (title, date, participants): kept as the interview's notes. */
  header: string[];
  turns: ManualTurn[];
  /** Speakers in order of first appearance. */
  labels: string[];
}

/** "1:02:03", "02:03", "00:02:03.4" or "00:02:03-4" (f4 / MAXQDA) in seconds. */
export function parseTime(s: string): number | null {
  const m = s.trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,-](\d{1,3}))?$/);
  if (!m) return null;
  const frac = m[4] ? Number(`0.${m[4]}`) : 0;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + frac;
}

const TIME = String.raw`\d{1,2}:\d{2}(?::\d{2})?(?:[.,-]\d{1,3})?`;
/** A speaker label: a word or a few (a name, a code like "R02"), not a sentence. */
const LABEL = String.raw`[\p{L}\p{N}][\p{L}\p{N} ._'’()-]{0,30}?`;
const BRACKET_TIME = String.raw`(?:[\[(#]\s*(${TIME})\s*[\])#]|(${TIME}))`;

/** A time right after the colon, as in the app's Word export: "Anna: [0:03] text". */
const AFTER_COLON_TIME = String.raw`(?:[\[(]\s*(${TIME})\s*[\])]\s*)?`;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A speaker's name in a pattern, also with the backslashes of a Markdown export ("Jan\_Willem"). */
const namePattern = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((word) => [...word].map((ch) => (/[\\`*_<>]/.test(ch) ? "\\\\?" : "") + escapeRe(ch)).join(""))
    .join(String.raw`\s+`);
/** A label as compared: lower case, single spaces, without a Markdown export's backslashes. */
const labelKey = (label: string) => label.replace(/\\([\\`*_<>])/g, "$1").trim().replace(/\s+/g, " ").toLowerCase();

interface Patterns {
  /** "R02: text", "[00:01:23] I: text", "Speaker 1 [0:22]: text", "I: [0:22] text", "I: text #00:01:23-4#". */
  labelled: RegExp;
  /** Markdown export format: "**Anna** *(0:03)*: text" or "**Anna**: text". */
  md: RegExp;
  /** Names of the speakers known beforehand (`labelKey`): a label even when long or written once. */
  known: Set<string>;
}

/** The patterns of speaker labels; `names` (the speakers of an interview) are labels whatever they look like. */
function patterns(names: string[] = []): Patterns {
  const known = names.map((n) => n.trim()).filter(Boolean);
  const alternatives = [...known].sort((a, b) => b.length - a.length).map(namePattern);
  const label = alternatives.length ? `(?:${alternatives.join("|")}|${LABEL})` : LABEL;
  const mdLabel = alternatives.length ? `(?:${alternatives.join("|")}|[^*]{1,40})` : "[^*]{1,40}";
  return {
    labelled: new RegExp(String.raw`^(?:${BRACKET_TIME}\s+)?(${label})\s*(?:${BRACKET_TIME}\s*)?:\s*${AFTER_COLON_TIME}(.*)$`, "iu"),
    md: new RegExp(String.raw`^\*\*(${mdLabel})\*\*\s*(?:[*_(]*\(?(${TIME})\)?[*_)]*\s*)?:\s*${AFTER_COLON_TIME}(.*)$`, "iu"),
    known: new Set(known.map(labelKey)),
  };
}
/** A time on its own at the end of a turn (f4, MAXQDA). */
const TRAILING_TIME = new RegExp(String.raw`\s*#\s*(${TIME})\s*#\s*$`);
/** A timespan cell like "00:00:03 - 00:00:12" (NVivo docx export). */
const TIMESPAN_CELL = new RegExp(String.raw`^[\[(#]?\s*(${TIME})\s*[-–—]\s*${TIME}\s*[\])#]?$`);
/** A time at the start of a line without a speaker: "[0:02] ", "(0:02) ", "*(0:02)* " (Markdown export), "#00:00:02-0# ". */
const LEADING_TIME = new RegExp(String.raw`^(?:[*_]*[\[(]\s*(${TIME})\s*[\])][*_]*|#\s*(${TIME})\s*#)\s*`);
/** A turn number at the start of a line ("12. "). */
const TURN_NUMBER = /^(\d+)\.\s+/;

interface Candidate {
  label: string;
  text: string;
  time?: number;
  trailingTime?: boolean;
}

function parseCellTime(cell: string): number | null {
  const span = cell.match(TIMESPAN_CELL);
  if (span) return parseTime(span[1]);
  return parseTime(cell.replace(/^[\[(#]|[\])#]$/g, ""));
}

function candidate(line: string, pats: Patterns): Candidate | null {
  // A table row or tab-separated line: [turn#,] [time/timespan,] speaker, text.
  if (line.includes("\t")) {
    let cells = line.split("\t").map((c) => c.trim());
    if (cells.length >= 3 && /^\d+\.?$/.test(cells[0])) cells = cells.slice(1);
    const time = cells.length >= 3 ? parseCellTime(cells[0]) : null;
    const rest = time !== null ? cells.slice(1) : cells;
    if (rest.length >= 2 && rest[0] && (rest[0].length <= 32 || pats.known.has(labelKey(rest[0].replace(/:$/, "")))) && !/[.?!]$/.test(rest[0])) {
      return { label: rest[0].replace(/:$/, ""), text: rest.slice(1).join(" ").trim(), ...(time !== null ? { time } : {}) };
    }
  }
  // A label of a few words, or the name of a known speaker.
  const fits = (label: string) => label.split(/\s+/).length <= 4 || pats.known.has(labelKey(label));
  // Optional turn number prefix ("1. Anna [0:03]: …" or "1. **Anna** *(0:03)*: …").
  const stripped = line.replace(/^\d+\.\s+/, "");
  const md = stripped.match(pats.md);
  if (md) {
    const label = md[1].replace(/\\([\\`*_<>])/g, "$1").trim();
    if (fits(label)) {
      let text = md[4];
      let time = md[2] || md[3] ? parseTime(md[2] ?? md[3]) : null;
      let trailingTime = false;
      const trailing = text.match(TRAILING_TIME);
      if (trailing) {
        text = text.slice(0, trailing.index);
        if (time === null) {
          time = parseTime(trailing[1]);
          trailingTime = time !== null;
        }
      }
      return { label, text: text.trim(), ...(time !== null ? { time } : {}), ...(trailingTime ? { trailingTime: true } : {}) };
    }
  }
  const m = stripped.match(pats.labelled);
  if (!m) return null;
  const label = m[3].trim();
  if (!fits(label)) return null;
  const at = m[1] ?? m[2] ?? m[4] ?? m[5] ?? m[6];
  let text = m[7];
  let time = at ? parseTime(at) : null;
  let trailingTime = false;
  const trailing = text.match(TRAILING_TIME);
  if (trailing) {
    text = text.slice(0, trailing.index);
    if (time === null) {
      time = parseTime(trailing[1]);
      trailingTime = time !== null;
    }
  }
  return { label, text: text.trim(), ...(time !== null ? { time } : {}), ...(trailingTime ? { trailingTime: true } : {}) };
}

/**
 * A line without a speaker label: its text, and the time written at its start or end. A turn
 * number ("3. ") goes when the lines are `numbered` (an export numbered by turn) or when a time
 * follows it; otherwise it stays, as in a numbered list.
 */
function plainTurn(line: string, numbered: boolean): Omit<ManualTurn, "label"> {
  let text = line;
  const number = text.match(TURN_NUMBER);
  if (number && (numbered || LEADING_TIME.test(text.slice(number[0].length)))) text = text.slice(number[0].length);
  let time: number | null = null;
  let trailingTime = false;
  const leading = text.match(LEADING_TIME);
  if (leading) {
    time = parseTime(leading[1] ?? leading[2]);
    text = text.slice(leading[0].length);
  }
  const trailing = text.match(TRAILING_TIME);
  if (trailing) {
    text = text.slice(0, trailing.index);
    if (time === null) {
      time = parseTime(trailing[1]);
      trailingTime = time !== null;
    }
  }
  return { text: text.trim(), ...(time !== null ? { time } : {}), ...(trailingTime ? { trailingTime: true } : {}) };
}

/**
 * Whether lines are numbered by turn, as in an export: most of them (two in three) start with a
 * number, and the numbers go up. A numbered list in a text is a few lines among many.
 */
function numberedByTurn(lines: string[]): boolean {
  const numbers = lines.map((l) => l.match(TURN_NUMBER)?.[1]).filter((n): n is string => n !== undefined).map(Number);
  return numbers.length > 0 && numbers.length * 3 >= lines.length * 2 && numbers.every((n, i) => i === 0 || n > numbers[i - 1]);
}

/** Labels that look like a speaker code ("I", "R02", "P3", "Interviewer", "Spreker 2"). */
const CODE_LIKE = /^(?:[A-Z]{1,3}\s?\d{0,3}|(?:interviewer|interviewster|respondent|participant|deelnemer|spreker|speaker|moderator|onderzoeker)\s*\d{0,3})$/i;

/**
 * The turns of a transcript. A speaker label is a short name before a colon at the start of a
 * line that occurs at least twice, so "Interviewer: Tristan" in a heading or "Ik zei: …" in the
 * text is not taken for one; after the first turn, a label that looks like a speaker code
 * ("R02") or has a time counts even once. The names of an interview's `speakers` (reading a
 * corrected version back in) are labels wherever they stand before a colon, however long or
 * rare. Lines without a label belong to the speaker before them; lines before the first turn are
 * the header.
 */
export function parseTurns(input: string[], speakers: string[] = []): ManualDoc {
  // A turn number and a tab before the text (the app's Word export, numbered by paragraph).
  const lines = input.map((l) => l.replace(/^\d+\.?\t(?=[^\t]*$)/, ""));
  const pats = patterns(speakers);
  const found = lines.map((l) => (l ? candidate(l, pats) : null));
  const counts = new Map<string, number>();
  for (const c of found) if (c) counts.set(labelKey(c.label), (counts.get(labelKey(c.label)) ?? 0) + 1);
  const accepted = new Set([...counts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([l]) => l));
  // A short text where each speaker speaks once: labels that look like speaker codes.
  if (accepted.size === 0 && found.filter((c) => c && CODE_LIKE.test(c.label)).length >= 2) {
    for (const c of found) if (c && CODE_LIKE.test(c.label)) accepted.add(labelKey(c.label));
  }
  // The interview's own speakers, even when they speak once.
  for (const c of found) if (c && pats.known.has(labelKey(c.label))) accepted.add(labelKey(c.label));
  const first = found.findIndex((c) => c && accepted.has(labelKey(c.label)));
  if (first >= 0) {
    found.forEach((c, i) => {
      if (i > first && c && (CODE_LIKE.test(c.label) || c.time !== undefined) && accepted.size < 12) {
        accepted.add(labelKey(c.label));
      }
    });
  }

  const labelled = (i: number) => !!found[i] && accepted.has(labelKey(found[i]!.label));
  const start = lines.findIndex((_, i) => labelled(i));
  // Lines that are text without a label (not the header): numbered by turn, as in a single speaker's export?
  const numbered = numberedByTurn(lines.filter((l, i) => l && !labelled(i) && (accepted.size === 0 || i > start)));

  const header: string[] = [];
  const turns: ManualTurn[] = [];
  const labels: string[] = [];
  const names = new Map<string, string>();
  lines.forEach((line, i) => {
    const c = found[i];
    if (c && labelled(i)) {
      const key = labelKey(c.label);
      if (!names.has(key)) {
        names.set(key, c.label);
        labels.push(c.label);
      }
      turns.push({
        label: names.get(key)!,
        text: c.text,
        ...(c.time !== undefined ? { time: c.time } : {}),
        ...(c.trailingTime ? { trailingTime: true } : {}),
      });
      return;
    }
    if (!line) return;
    if (accepted.size > 0 && turns.length === 0) {
      header.push(line);
      return;
    }
    if (accepted.size === 0) {
      // No speakers at all (a lecture, or a text without labels): one paragraph per line.
      turns.push({ label: "", ...plainTurn(line, numbered) });
      return;
    }
    // A new paragraph of the same speaker.
    turns.push({ label: turns[turns.length - 1].label, ...plainTurn(line, numbered) });
  });
  return { header, turns: turns.filter((t) => t.text || t.label), labels };
}

// ------------------------------------------------------------------ the transcript

/** Speaking pace for text without times: about 170 words a minute. */
const PACE = 0.35;
/** Silence between turns, for text without times. */
const TURN_GAP = 0.6;

interface Piece {
  item: Item;
  /** A word to align by (words and fillers). */
  word: boolean;
}

/** Words of a turn as items: words, fillers ("[uhm]"), annotations ("[lacht]"), pauses and listening sounds. */
/** Annotations written in brackets, in Dutch and English (the app's own and other common ones). */
const ANNOTATIONS = new Set([
  "lacht", "lachen", "gelach", "zucht", "zuchten", "emotioneel", "stilte", "onverstaanbaar", "onhoorbaar", "pauze", "huilt",
  "kucht", "hoest", "door elkaar", "laughs", "laughter", "laughing", "sighs", "emotional", "silence", "inaudible", "unclear",
  "crosstalk", "pause", "cries", "coughs",
]);

/** Hesitation fillers in brackets (e.g. "[uhm]", "[eh]", "[u-huh]", "[mm-hmm]", "[ähm]"). */
const FILLER_RE = /^(?:[euäöa]+h*m*|[hm]+(?:-[hm]+)?|u-?h[au]h?|m-?hm+|er+m?|euhm?|ähm?)$/i;

const PIECE_RE = new RegExp(`${BRACKET}[^\\s[]*|\\S+`, "g");
/** A bracketed part, the punctuation right after it, and what is glued to that ("[lacht]maar"). */
const PIECE_PARTS = new RegExp(`^(${BRACKET})([.,;:!?…]*)(.*)$`);

function pieces(text: string, speakerOf: (label: string) => string | null): Piece[] {
  const out: Piece[] = [];
  // A silence or listening sound has no text outside its brackets: punctuation after it goes to the text before it.
  const punctuate = (punct: string) => {
    const before = punct ? [...out].reverse().find((p) => p.item.k === "w" || p.item.k === "n") : undefined;
    if (before && "t" in before.item) before.item.t += punct;
  };
  for (const m of text.matchAll(PIECE_RE)) {
    const token = m[0];
    // Times written in the text ("#00:01:23-4#", "[12:31]", "00:12:31") are not words; "12:30" in a sentence is.
    if (/^(?:[#[(]\s*\d{1,2}:\d{2}(?::\d{2})?(?:[.,-]\d{1,3})?\s*[#\])]|\d{1,2}:\d{2}:\d{2}(?:[.,-]\d{1,3})?)[.,]?$/.test(token)) continue;
    const [, bracket, punct, glued] = PIECE_PARTS.exec(token) ?? [];
    if (!bracket) {
      out.push({ item: { k: "w", t: token, s: 0, e: 0, c: 1 }, word: true });
      continue;
    }
    // Text written against a tag is a word of its own, not part of it.
    const rest = () => {
      if (glued) out.push({ item: { k: "w", t: glued, s: 0, e: 0, c: 1 }, word: true });
    };
    const inner = bracket.slice(1, -1).trim();
    const pause = `[${inner}]`.match(PAUSE_RE);
    if (pause) {
      punctuate(punct);
      out.push({ item: { k: "p", s: 0, e: Number(pause[1]) }, word: false });
      rest();
      continue;
    }
    const said = inner.match(/^([^:]{1,80}):\s*(.+)$/);
    const sp = said ? speakerOf(said[1].trim()) : null;
    if (said && sp) {
      punctuate(punct);
      out.push({ item: { k: "b", sp, t: said[2].trim(), s: 0, e: 0 }, word: false });
      rest();
      continue;
    }
    const lower = inner.toLowerCase();
    // A known annotation, or a description of several words ("[spreekt over haar moeder]").
    if (ANNOTATIONS.has(lower) || ANNOTATIONS.has(lower.split(/\s+/)[0]) || lower.split(/\s+/).length > 2) {
      out.push({ item: { k: "n", t: `[${inner}]${punct}` }, word: false });
      rest();
      continue;
    }
    // Only mark genuine hesitation fillers as `f: true` so pseudonym placeholders like "[naam 1]"
    // or "[ziekenhuis]" stay ordinary words and are never stripped by Clean Reading export.
    if (FILLER_RE.test(lower)) {
      out.push({ item: { k: "w", t: bracket + punct, s: 0, e: 0, c: 1, f: true }, word: true });
      rest();
      continue;
    }
    out.push({ item: { k: "w", t: token, s: 0, e: 0, c: 1 }, word: true });
  }
  return out;
}

/**
 * A transcript from the turns of a document. Without audio the times are made up from a usual
 * speaking pace (or taken from times written at the turns), so codings and quotes have a place;
 * linking the audio later replaces them.
 */
export function manualTranscript(doc: ManualDoc, language: string, tagLanguage?: Language): Transcript {
  const lang: Language = tagLanguage ?? (language === "nl" ? "nl" : "en");
  const speakers: Speaker[] = doc.labels.length
    ? doc.labels.map((name, i) => ({ id: `S${i + 1}`, name }))
    : [{ id: "S1", name: lang === "nl" ? "Spreker 1" : "Speaker 1" }];
  const idOf = new Map(speakers.map((s) => [s.name.toLowerCase(), s.id]));
  const speakerOf = (label: string) => idOf.get(label.toLowerCase()) ?? null;
  const timed = doc.turns.filter((t) => t.time !== undefined).length >= Math.max(2, doc.turns.length / 2);

  const paragraphs: Paragraph[] = [];
  let clock = 0;
  doc.turns.forEach((turn, i) => {
    const items = pieces(turn.text, speakerOf);
    if (items.length === 0) return;
    // A trailing #hh:mm:ss-x# marker (f4/MAXQDA) gives the turn's end, not its start.
    const startTime = !turn.trailingTime ? turn.time : undefined;
    const endTime = turn.trailingTime ? turn.time : undefined;
    let at = timed && startTime !== undefined ? Math.max(startTime, clock) : clock;
    const nextStart = timed ? doc.turns.slice(i + 1).find((t) => t.time !== undefined && !t.trailingTime)?.time : undefined;
    const targetEnd = timed ? (endTime ?? nextStart) : undefined;
    const words = items.filter((p) => p.word).length || 1;
    // With times in the text, the words fill the turn up to the end/next time (at most at a slow pace).
    const pace = targetEnd !== undefined && targetEnd > at ? Math.min(PACE * 2, Math.max(0.1, (targetEnd - at - (endTime !== undefined ? 0 : TURN_GAP)) / words)) : PACE;
    const start = at;
    for (const { item } of items) {
      if (item.k === "w" || item.k === "b") {
        item.s = at;
        item.e = at + pace * 0.9;
        at += pace;
      } else if (item.k === "p") {
        const length = item.e;
        item.s = at;
        item.e = at + length;
        at += length;
      } else {
        item.s = at;
      }
    }
    const end = Math.max(start, endTime !== undefined && timed ? Math.max(at - pace * 0.1, endTime) : at - pace * 0.1);
    paragraphs.push({ id: `m${paragraphs.length + 1}`, speaker: speakerOf(turn.label) ?? speakers[0].id, start, end, items: items.map((p) => p.item) });
    clock = timed ? (endTime !== undefined ? Math.max(at, endTime) : at) : at + TURN_GAP;
  });
  return {
    version: 1,
    language,
    ...(tagLanguage ? { tagLanguage } : {}),
    duration: Math.ceil(clock),
    speakers,
    paragraphs,
  };
}

// ------------------------------------------------------------------ linking to the audio

export interface Synced {
  transcript: Transcript;
  /** Moves a time on the old clock (made-up times) to the recording's. */
  remap: (t: number) => number;
  /** Words found in the recogniser's text, and all words. */
  matched: number;
  words: number;
  /**
   * Stretches of the recording with speech that the typed text leaves out (at least 30 seconds
   * and 40 recognised words). They are reported, never added: the text stays the researcher's.
   */
  missing: Span[];
}

/** Gaps of the typed text in the recording: long runs of recognised words between two found words. */
function leftOut(match: Int32Array, theirs: Span[]): Span[] {
  const out: Span[] = [];
  const found = Array.from(match).filter((j) => j >= 0);
  const edges = [-1, ...found, theirs.length];
  for (let k = 1; k < edges.length; k++) {
    const a = edges[k - 1];
    const b = edges[k];
    if (b - a - 1 < 40) continue;
    // From the last found word (or the first recognised one) to the next (or the last recognised one).
    const s = a >= 0 ? theirs[a].e : theirs[0].s;
    const e = b < theirs.length ? theirs[b].s : theirs[theirs.length - 1].e;
    if (e - s >= 30) out.push({ s, e });
  }
  return out;
}

interface WordRef {
  p: number;
  i: number;
  text: string;
  s: number;
  e: number;
  first: boolean;
  filler: boolean;
  /** Duration of written silences immediately preceding this word (seconds). */
  pauseBefore: number;
}

/** Word and filler items in document order, with where they are. */
function wordItems(t: Pick<Transcript, "paragraphs">): WordRef[] {
  const out: WordRef[] = [];
  let pause = 0;
  t.paragraphs.forEach((para, p) => {
    let first = true;
    para.items.forEach((it, i) => {
      if (it.k === "p") {
        pause += Math.max(0, it.e - it.s);
        return;
      }
      if (it.k !== "w") return;
      out.push({ p, i, text: it.t, s: it.s, e: it.e, first, filler: !!it.f, pauseBefore: pause });
      pause = 0;
      first = false;
    });
  });
  return out;
}

/**
 * The researcher's transcript with the recording's times: its words are matched to the
 * recogniser's (`asr`), words without a match get a share of the time around them, and
 * annotations, pauses and listening sounds follow the words next to them.
 */
export function syncTranscript(manual: Transcript, asr: Transcript): Synced {
  return syncWords(manual, asr);
}

/**
 * `syncTranscript`, with the match of each typed word among the recogniser's words (or -1). Those are
 * compared in time order, or, with `inTextOrder`, as they stand in the text: a corrected version has
 * the order of the text it was made from, where people who talk at the same time each have their own
 * turn. In time order their words alternate, so half of them would find no match.
 */
function syncWords(manual: Transcript, asr: Transcript, inTextOrder = false): Synced & { match: Int32Array; theirs: WordRef[] } {
  const mine = wordItems(manual);
  const theirs = inTextOrder ? wordItems(asr) : wordItems(asr).sort((a, b) => a.s - b.s);
  const match = alignWords(
    mine.map((w) => w.text),
    theirs.map((w) => w.text),
  );
  const times: Span[] = timesFor(
    mine.map((w) => w.text),
    match,
    theirs.map((w) => ({ s: w.s, e: w.e })),
    undefined,
    mine.map((w) => w.first),
    mine.map((w) => w.pauseBefore),
  );
  const next: Paragraph[] = manual.paragraphs.map((p) => ({ ...p, items: p.items.map((it) => ({ ...it })) }));
  mine.forEach((w, k) => {
    const it = next[w.p].items[w.i] as Extract<Item, { k: "w" }>;
    it.s = round(times[k].s);
    it.e = round(Math.max(times[k].s, times[k].e));
  });
  const remap = clockMap(
    mine.map((w) => ({ s: w.s, e: w.e })),
    times,
  );
  const measured = asr.paragraphs.flatMap((p) => p.items.filter((it): it is Extract<Item, { k: "p" }> => it.k === "p"));
  // Everything else sits between the words around it (or on the remapped clock for word-less turns).
  for (const p of next) {
    const mappedStart = round(remap(p.start));
    const origDurs = p.items.map((it) => (it.k === "p" ? Math.max(0, it.e - it.s) : 0));
    // Place silences first so annotations and backchannels next to them land on the right side.
    p.items.forEach((it, i) => {
      if (it.k !== "p") return;
      const origDur = origDurs[i];
      const before = lastWordEnd(p.items, i);
      const after = nextWordStart(p.items, i);
      if (before === null && after !== null) {
        // Leading silence(s) before the turn's first word: end at that word, preserving duration.
        let later = 0;
        for (let k = i + 1; k < p.items.length && p.items[k].k !== "w"; k++) later += origDurs[k];
        const end = round(Math.max(0, after - later));
        const start = round(Math.max(0, end - origDur));
        it.s = start;
        it.e = round(Math.max(end, start + origDur));
      } else if (before !== null && after !== null) {
        // Silence(s) between two words of the same turn: the written length, after the word before.
        let earlier = 0;
        for (let k = i - 1; k >= 0 && p.items[k].k !== "w"; k--) earlier += origDurs[k];
        it.s = round(before + earlier);
        it.e = round(it.s + origDur);
      } else {
        // Trailing silence(s) after the last word, or a word-less turn.
        let earlier = 0;
        for (let k = i - 1; k >= 0 && p.items[k].k !== "w"; k--) earlier += origDurs[k];
        const base = before ?? mappedStart;
        it.s = round(base + earlier);
        it.e = round(it.s + origDur);
      }
      // Silences are measured on the audio, so they rarely fill the room between two words exactly:
      // one of the same written length right here is the same silence and keeps its measured times.
      const same = measured
        .filter((m) => Math.abs(m.e - m.s - origDur) <= 0.051 && Math.abs(m.s - it.s) <= 1)
        .sort((x, y) => Math.abs(x.s - it.s) - Math.abs(y.s - it.s))[0];
      if (same) {
        it.s = same.s;
        it.e = same.e;
      }
    });
    p.items.forEach((it, i) => {
      if (it.k === "w" || it.k === "p") return;
      const before = lastTime(p.items, i);
      const after = nextTime(p.items, i);
      if (it.k === "n") it.s = before ?? after ?? mappedStart;
      else {
        const at = before ?? after ?? mappedStart;
        it.s = at;
        it.e = round(at + 0.3);
      }
    });
    const timedItems = p.items.filter((it): it is Extract<Item, { s: number }> => "s" in it && typeof it.s === "number");
    if (timedItems.length) {
      p.start = round(Math.min(...timedItems.map((x) => x.s)));
      p.end = round(Math.max(...timedItems.map((x) => ("e" in x && typeof x.e === "number" ? x.e : x.s))));
    } else {
      p.start = mappedStart;
      p.end = Math.max(mappedStart, round(remap(p.end)));
    }
  }
  let matched = 0;
  for (const j of match) if (j >= 0) matched++;
  return {
    // The researcher's paragraphs and words, with new times only.
    transcript: { ...manual, duration: Math.max(asr.duration, ...next.map((p) => p.end)), paragraphs: next },
    remap,
    matched,
    words: mine.length,
    missing: leftOut(
      match,
      theirs.map((w) => ({ s: w.s, e: w.e })),
    ),
    match,
    theirs,
  };
}

function round(x: number): number {
  return Math.round(x * 1000) / 1000;
}

function lastWordEnd(items: Item[], i: number): number | null {
  for (let k = i - 1; k >= 0; k--) {
    const it = items[k];
    if (it.k === "w") return it.e;
  }
  return null;
}

function nextWordStart(items: Item[], i: number): number | null {
  for (let k = i + 1; k < items.length; k++) {
    const it = items[k];
    if (it.k === "w") return it.s;
  }
  return null;
}

function lastTime(items: Item[], i: number): number | null {
  for (let k = i - 1; k >= 0; k--) {
    const it = items[k];
    if (it.k === "w" || it.k === "p") return it.e;
  }
  return null;
}

function nextTime(items: Item[], i: number): number | null {
  for (let k = i + 1; k < items.length; k++) {
    const it = items[k];
    if (it.k === "w" || it.k === "p") return it.s;
  }
  return null;
}

/** The file kinds that can be read as a transcript. */
export const TRANSCRIPT_EXTENSIONS = ["docx", "txt", "md"];

/** A transcript file's lines, by its extension; of a Word file without the paragraphs in `skipStyles`. */
export function readTranscriptFile(name: string, bytes: Uint8Array, skipStyles?: Set<string>): string[] {
  const file = name.toLowerCase();
  return file.endsWith(".docx") ? docxParagraphs(bytes, skipStyles) : textParagraphs(bytes, file.endsWith(".md"));
}

/** Codings, quotes, proposals and packages moved to the recording's clock after linking. */
export function remapExtras(extras: ProjectExtras, f: (t: number) => number): ProjectExtras {
  const span = <T extends { s: number; e: number }>(x: T): T => {
    const s = f(x.s);
    return { ...x, s, e: Math.max(s, f(x.e)) };
  };
  return {
    ...extras,
    quotes: extras.quotes?.map(span),
    codings: extras.codings?.map(span),
    proposals: extras.proposals?.map(span),
    rounds: extras.rounds?.map((r) => ({ ...r, fragments: r.fragments.map(span) })),
    reviewedUntil: extras.reviewedUntil != null ? f(extras.reviewedUntil) : extras.reviewedUntil,
  };
}

/** Whether an interview has a recording (an imported transcript may have none). */
export function hasAudio(project: Pick<Project, "sources">): boolean {
  return project.sources.some((s) => s !== null);
}

// ------------------------------------------------------------------ a corrected version

/** Paragraph styles of the header of the app's own Word export (Word's style ids, lower case). */
export const EXPORT_HEADER_STYLES = new Set(["title", "titel", "metadata"]);

/** Labels of the details in the app's own export header, in Dutch and English. */
const HEADER_LABEL = /^(?:studie|deelnemer|datum|interviewer|duur|sprekers|taal|study|participant|date|duration|speakers|language)\s*:/i;
/** Details every export header has: the date and the duration. */
const HEADER_ALWAYS = /^(?:datum|date|duur|duration)\s*:/i;
/** The last detail of an export header: the language. */
const HEADER_LAST = /^(?:taal|language)\s*:/i;

/**
 * The lines without the header of the app's own export (a title, then "Datum: …", "Duur: …" and
 * the other details; in Markdown "- **Datum:** …"), so "Interviewer: Anna" there is not taken for
 * a turn. Only a header with a date or duration is dropped: a text that starts with a turn stays whole.
 * A line that starts with the name of one of the interview's `speakers` ("Interviewer: Goedemorgen")
 * is only header between other details, never at its end, and nothing after the language is header.
 */
export function dropExportHeader(lines: string[], speakers: string[] = []): string[] {
  const pats = patterns(speakers);
  const isTurn = (line: string) => {
    const c = candidate(line, pats);
    return !!c && pats.known.has(labelKey(c.label));
  };
  let last = -1;
  let started = false;
  let always = false;
  let seen = 0;
  for (let i = 0; i < lines.length && seen < 12; i++) {
    const line = lines[i].replace(/^#+\s*|^[-*]\s+/, "").replace(/\*\*/g, "");
    if (!line) continue;
    seen++;
    if (!HEADER_LABEL.test(line)) {
      if (started) break;
      continue;
    }
    started = true;
    if (isTurn(line)) continue;
    last = i;
    if (HEADER_ALWAYS.test(line)) always = true;
    if (HEADER_LAST.test(line)) break;
  }
  return always ? lines.slice(last + 1) : lines;
}

/** The bracketed placeholders of the rules ("[naam 1]", by lower case) and the terms each stands for. */
function placeholderTerms(rules: AnonymizeRule[]): Map<string, { placeholder: string; terms: string[] }> {
  const out = new Map<string, { placeholder: string; terms: string[] }>();
  for (const r of rules) {
    const placeholder = r.replace.trim();
    const term = r.find.trim().replace(/\s+/g, " ");
    if (!/^\[.+\]$/.test(placeholder) || !term) continue;
    const entry = out.get(placeholder.toLowerCase()) ?? { placeholder, terms: [] };
    if (!entry.terms.some((t) => t.toLowerCase() === term.toLowerCase())) entry.terms.push(term);
    out.set(placeholder.toLowerCase(), entry);
  }
  return out;
}

/**
 * Pseudonyms of an export put back: a placeholder like "[naam 2]" becomes the name it stands for,
 * so the interview keeps the real text and exports keep pseudonymising it. Only placeholders that
 * stand for one term: one shared on purpose ("[datum]" for every date, "[naam 1]" for Anna and
 * Anna de Vries) does not say which, so it stays (`resyncTranscript` looks it up in the current text).
 */
export function restorePseudonyms(lines: string[], rules: AnonymizeRule[]): string[] {
  const back = new Map<string, string>();
  for (const [key, { terms }] of placeholderTerms(rules)) if (terms.length === 1) back.set(key, terms[0]);
  if (back.size === 0) return lines;
  const re = new RegExp([...back.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join("|"), "gi");
  return lines.map((l) => l.replace(re, (m) => back.get(m.toLowerCase()) ?? m));
}

/**
 * Shared placeholders put back from the current text, where it is sure: between the found words
 * around the placeholder, the current text holds exactly one term that the rules turn into that
 * placeholder (as pseudonymising finds them: the longest term first), the placeholder is there only
 * once, and that stretch is about as long as the typed one. The term's words get their times.
 * Otherwise the placeholder stays: a wrong name or date in the transcript is worse than a
 * placeholder the researcher is told about.
 */
function restoreShared(paragraphs: Paragraph[], rules: AnonymizeRule[], shared: Set<string>, match: Int32Array, theirs: WordRef[]): void {
  if (shared.size === 0) return;
  const inToken = new RegExp([...shared].sort((a, b) => b.length - a.length).map(escapeRe).join("|"), "gi");
  const placeholderOf = new Map<string, string>();
  for (const r of rules) {
    const term = r.find.trim().replace(/\s+/g, " ").toLowerCase();
    if (term && !placeholderOf.has(term)) placeholderOf.set(term, r.replace.trim().toLowerCase());
  }
  const alternatives = [...placeholderOf.keys()].sort((a, b) => b.length - a.length).map((t) => t.split(" ").map(escapeRe).join(String.raw`\s+`));
  const termRe = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${alternatives.join("|")})(?![\p{L}\p{N}])`, "giu");
  const mine = wordItems({ paragraphs });
  const swaps = new Map<string, Item[]>();
  mine.forEach((w, k) => {
    const found = [...w.text.matchAll(inToken)];
    if (found.length !== 1) return;
    const key = found[0][0].toLowerCase();
    const at = found[0].index ?? 0;
    // The found words around it, and the placeholder only once between them.
    let a = k - 1;
    while (a >= 0 && match[a] < 0) a--;
    let b = k + 1;
    while (b < mine.length && match[b] < 0) b++;
    if (mine.slice(a + 1, b).some((x) => x !== w && x.text.toLowerCase().includes(key))) return;
    const from = a >= 0 ? match[a] + 1 : 0;
    const to = b < mine.length ? match[b] : theirs.length;
    if (to - from > b - a - 1 + 10) return;
    // The current words there (fillers left out, as when pseudonymising) and the terms in them.
    const words = theirs.slice(from, to).filter((x) => !x.filler);
    const starts: number[] = [];
    let text = "";
    for (const x of words) {
      if (text) text += " ";
      starts.push(text.length);
      text += x.text;
    }
    const hits = [...text.matchAll(termRe)].filter((m) => placeholderOf.get(m[0].toLowerCase().replace(/\s+/g, " ")) === key);
    if (hits.length !== 1) return;
    const hitAt = hits[0].index ?? 0;
    let first = 0;
    let last = 0;
    starts.forEach((s, j) => {
      if (s <= hitAt) first = j;
      if (s < hitAt + hits[0][0].length) last = j;
    });
    const span = words.slice(first, last + 1);
    // The real words in place of the placeholder; punctuation around it stays.
    const real = (w.text.slice(0, at) + hits[0][0] + w.text.slice(at + key.length)).split(/\s+/).filter(Boolean);
    const s0 = span[0].s;
    const e0 = span[span.length - 1].e;
    swaps.set(
      `${w.p}:${w.i}`,
      real.map((t, j) => {
        const time = real.length === span.length ? span[j] : { s: s0 + ((e0 - s0) * j) / real.length, e: s0 + ((e0 - s0) * (j + 1)) / real.length };
        return { k: "w", t, s: round(time.s), e: round(time.e), c: 1 };
      }),
    );
  });
  paragraphs.forEach((para, p) => {
    const put = para.items.flatMap((_, i) => swaps.get(`${p}:${i}`) ?? []);
    if (put.length === 0) return;
    para.items = para.items.flatMap((it, i) => swaps.get(`${p}:${i}`) ?? [it]);
    para.start = Math.min(para.start, ...put.map((it) => (it.k === "w" ? it.s : para.start)));
    para.end = Math.max(para.end, ...put.map((it) => (it.k === "w" ? it.e : para.end)));
  });
}

/** How often each shared placeholder is still in the text. */
function placeholdersLeft(paragraphs: Paragraph[], shared: Map<string, { placeholder: string }>): { placeholder: string; n: number }[] {
  const text = paragraphs.map((p) => p.items.map((it) => ("t" in it ? it.t : "")).join(" ")).join("\n").toLowerCase();
  return [...shared]
    .map(([key, { placeholder }]) => ({ placeholder, n: text.split(key).length - 1 }))
    .filter((x) => x.n > 0);
}

export interface Resync {
  /** The corrected text with the interview's times and speakers. */
  transcript: Transcript;
  /** Words found in the interview's current text, and all words. */
  matched: number;
  words: number;
  /** Stretches of the current text the corrected one leaves out (a cut start or end, say). */
  missing: Span[];
  /** Labels that became new speakers (no speaker of that name, nor one that said those words). */
  newSpeakers: string[];
  /** Codings that no longer fall on any text. */
  orphaned: number;
  turns: number;
  /** Lines before the first turn, not read in: a title or a note, or a turn the reader could not tell for one. */
  notRead: string[];
  /** Shared placeholders ("[datum]") that could not be put back with certainty and stay in the text, with how often. */
  placeholders: { placeholder: string; n: number }[];
}

/** The speaker of the turn at a time (the nearest turn when the time falls between two). */
function speakerAt(paragraphs: Paragraph[], t: number): string | null {
  let best: Paragraph | null = null;
  let gap = Infinity;
  for (const p of paragraphs) {
    const d = t < p.start ? p.start - t : t > p.end ? t - p.end : 0;
    if (d < gap) {
      gap = d;
      best = p;
      if (d === 0) break;
    }
  }
  return best?.speaker ?? null;
}

function majority(votes: Map<string, number>, taken?: Set<string>): string | null {
  let best: string | null = null;
  let n = 0;
  for (const [id, c] of votes) if (c > n && !taken?.has(id)) [best, n] = [id, c];
  return best;
}

/**
 * A corrected version of an interview (exported, corrected in Word, read back in) in place of its
 * current text: the corrected text leads, its words get the times of the current text by aligning
 * the two, and its speakers are the interview's own: by name, else whoever said those words.
 * A line that starts with the name of one of the interview's speakers and a colon is that
 * speaker's turn. Codings, quotes and the rest stay on their times, so they stay on the same passages.
 * Placeholders of a pseudonymised export become the real text again (with the pseudonym `rules`):
 * see `restorePseudonyms` and `restoreShared`.
 */
export function resyncTranscript(lines: string[], current: Transcript, codings: Coding[] = [], rules: AnonymizeRule[] = []): Resync {
  const shared = new Map([...placeholderTerms(rules)].filter(([, x]) => x.terms.length > 1));
  const names = current.speakers.map((s) => s.name);
  // A speaker whose name the export shows as a shared placeholder ("[naam 1]" for Anna): that
  // label is theirs, when no other speaker's name looks the same in the export.
  const aliases = new Map<string, string>();
  if (shared.size > 0) {
    const shown = names.map((n) => restorePseudonyms([anonymizeText(n, rules)], rules)[0]);
    shown.forEach((label, k) => {
      const key = labelKey(label);
      if (names.some((n) => labelKey(n) === key) || shown.filter((x) => labelKey(x) === key).length > 1) return;
      aliases.set(key, names[k]);
    });
  }
  const parsed = parseTurns(restorePseudonyms(lines, rules), [...names, ...aliases.keys()]);
  const rename = (label: string) => aliases.get(labelKey(label)) ?? label;
  const doc: ManualDoc = {
    header: parsed.header,
    turns: parsed.turns.map((t) => ({ ...t, label: rename(t.label) })),
    labels: [...new Map(parsed.labels.map((l) => [labelKey(rename(l)), rename(l)])).values()],
  };
  if (doc.turns.length === 0) throw new Error("no text");
  const manual = manualTranscript(doc, current.language, current.tagLanguage);
  const synced = syncWords(manual, current, true);
  const paragraphs = synced.transcript.paragraphs;
  restoreShared(paragraphs, rules, new Set(shared.keys()), synced.match, synced.theirs);

  // Who said the words of each of the document's speakers, by the current text.
  const votes = new Map<string, Map<string, number>>();
  const vote = (key: string, p: Paragraph) => {
    const v = votes.get(key) ?? new Map<string, number>();
    for (const it of p.items) {
      if (it.k !== "w") continue;
      const sp = speakerAt(current.paragraphs, (it.s + it.e) / 2);
      if (sp) v.set(sp, (v.get(sp) ?? 0) + 1);
    }
    votes.set(key, v);
  };

  const speakers = current.speakers.map((s) => ({ ...s }));
  const map = new Map<string, string>();
  const newSpeakers: string[] = [];
  if (doc.labels.length === 0) {
    // No speakers written: each paragraph keeps whoever said it.
    paragraphs.forEach((p, i) => vote(String(i), p));
  } else {
    paragraphs.forEach((p) => vote(p.speaker, p));
    const byName = new Map(current.speakers.map((s) => [s.name.trim().toLowerCase(), s.id]));
    const taken = new Set<string>();
    for (const s of manual.speakers) {
      const id = byName.get(s.name.trim().toLowerCase());
      if (id) {
        map.set(s.id, id);
        taken.add(id);
      }
    }
    for (const s of manual.speakers) {
      if (map.has(s.id)) continue;
      const id = majority(votes.get(s.id) ?? new Map(), taken);
      if (id) {
        map.set(s.id, id);
        taken.add(id);
        continue;
      }
      let n = speakers.length + 1;
      while (speakers.some((x) => x.id === `S${n}`)) n++;
      speakers.push({ id: `S${n}`, name: s.name });
      map.set(s.id, `S${n}`);
      newSpeakers.push(s.name);
    }
  }
  const fallback = current.speakers[0]?.id ?? "S1";
  const next: Paragraph[] = paragraphs.map((p, i) => {
    const speaker = doc.labels.length === 0 ? (majority(votes.get(String(i)) ?? new Map()) ?? fallback) : (map.get(p.speaker) ?? fallback);
    return {
      ...p,
      id: `c${i + 1}`,
      speaker,
      items: p.items.map((it) => (it.k === "b" ? { ...it, sp: map.get(it.sp) ?? it.sp } : it)),
    };
  });
  const orphaned = codings.filter((c) => !next.some((p) => p.start < c.e && p.end > c.s)).length;
  return {
    transcript: { ...current, duration: Math.max(current.duration, synced.transcript.duration), speakers, paragraphs: next },
    matched: synced.matched,
    words: synced.words,
    missing: synced.missing,
    newSpeakers,
    orphaned,
    turns: next.length,
    notRead: doc.header,
    placeholders: placeholdersLeft(next, shared),
  };
}
