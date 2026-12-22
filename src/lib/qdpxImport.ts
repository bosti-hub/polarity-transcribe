// Reading a REFI-QDA project (.qdpx) back: the codebook and the coded passages of its text
// sources, made in ATLAS.ti, MAXQDA, NVivo, QualCoder or in this app. A source that is one of
// the study's interviews (exported from here, then coded elsewhere) gets its codings back on
// the transcript, placed by matching its words to the transcript's, so pseudonyms, a clean
// reading version or small edits do not get in the way. Other text sources can become new
// interviews without audio.

import { strFromU8, unzipSync } from "fflate";
import { alignWords, wordKey } from "./align";
import { CODE_COLORS, nameTaken, newCode, normalizeName } from "./coding";
import { manualTranscript, parseTurns } from "./manual";
import type { Code, Coding, InterviewLanguage, Transcript } from "./types";
import { child, children, parseXml, type XmlElement } from "./xml";

export interface QdaCode {
  guid: string;
  /** The code's name; below a subcode, the levels the app does not have go in front ("B / C"). */
  name: string;
  /** Guid of its main code, for a subcode (the app keeps one level of subcodes). */
  parent?: string;
  description: string;
  /** "#RRGGBB", if given. */
  color?: string;
}

export interface QdaSelection {
  /** Character positions in the source text (Unicode code points). */
  start: number;
  end: number;
  /** The codes applied to it, and by whom (a user's name), when known. */
  codes: { guid: string; coder?: string }[];
  memo: string;
}

export interface QdaSource {
  guid: string;
  name: string;
  text: string;
  selections: QdaSelection[];
}

export interface QdaProject {
  name: string;
  /** The program that wrote it. */
  origin: string;
  codes: QdaCode[];
  sources: QdaSource[];
  /** Sources that are not text (PDF, audio, video, pictures): not imported. */
  skipped: number;
  /** Names of the users who coded, in the order they appear. */
  coders: string[];
}

function decode(bytes: Uint8Array): string {
  return strFromU8(bytes).replace(/^﻿/, "");
}

/**
 * The codebook as main codes and subcodes. Deeper levels go under their main code, with the
 * levels in between in front of the name ("B / C" under "A").
 */
function flattenCodes(el: XmlElement | undefined, main: string | undefined, path: string, out: QdaCode[]) {
  for (const c of children(el, "Code")) {
    const own = (c.attrs.name ?? "").trim();
    const name = path && own ? `${path} / ${own}` : own || path;
    const guid = c.attrs.guid;
    if (guid && name) {
      out.push({
        guid,
        name,
        ...(main ? { parent: main } : {}),
        description: (child(c, "Description")?.text ?? "").trim(),
        ...(c.attrs.color ? { color: c.attrs.color } : {}),
      });
    }
    // Children of a main code are its subcodes; deeper ones stay under the same main code.
    if (main) flattenCodes(c, main, name, out);
    else flattenCodes(c, guid, "", out);
  }
}

/** Normalise an internal REFI-QDA path or zip entry key to a lowercase relative path. */
function normalizeInternalPath(raw: string): string {
  let s = raw.replace(/^internal:\/\//i, "").replace(/\\/g, "/");
  try {
    s = decodeURIComponent(s);
  } catch {
    // Keep raw path if percent-encoding is malformed.
  }
  return s.replace(/^\/+/, "").replace(/^sources\//i, "").toLowerCase();
}

/**
 * Where a position in a text file with Windows line ends is once each "\r\n" is "\n". The standard
 * counts the characters of the file, so such a line end is two (MAXQDA, NVivo); ATLAS.ti and
 * QualCoder count it as one. The reading that puts more selections on whole words is taken; when
 * they do equally well, what the program is known to do.
 */
function linePositions(file: string, spans: { start: number; end: number }[], origin: string): (p: number) => number {
  const chars = Array.from(file);
  const plain: string[] = [];
  /** For each position in the file, the one in the plain text. */
  const at = new Int32Array(chars.length + 1);
  chars.forEach((c, i) => {
    at[i] = plain.length;
    if (c !== "\r" || chars[i + 1] !== "\n") plain.push(c);
  });
  at[chars.length] = plain.length;
  const inWord = (i: number) => /[\p{L}\p{N}]/u.test(plain[i] ?? "");
  const edge = (p: number) => !(inWord(p - 1) && inWord(p));
  const inFile = (p: number) => at[Math.max(0, Math.min(chars.length, p))];
  const asIs = (p: number) => p;
  const fit = (f: (p: number) => number) => spans.filter((s) => edge(f(s.start)) && edge(f(s.end))).length;
  const more = fit(inFile) - fit(asIs);
  return more > 0 || (more === 0 && !/atlas|qualcoder/i.test(origin)) ? inFile : asIs;
}

/** The codebook and the text sources with their coded passages. */
export function readQdpx(bytes: Uint8Array): QdaProject {
  // Pass 1: unzip only the project XML so huge embedded audio/video/PDF sources are never unpacked into RAM.
  const qdeFiles = unzipSync(bytes, { filter: (f) => f.name.toLowerCase().endsWith(".qde") });
  const qdeName = Object.keys(qdeFiles)[0];
  if (!qdeName) throw new Error("project.qde not found: not a REFI-QDA project");
  const project = parseXml(decode(qdeFiles[qdeName]));
  if (project.name !== "Project") throw new Error("not a REFI-QDA project");

  const sourceEls = child(project, "Sources")?.children ?? [];
  const wanted = new Set<string>();
  for (const s of sourceEls) {
    if (s.name !== "TextSource" || child(s, "PlainTextContent") !== undefined) continue;
    const p = s.attrs.plainTextPath ?? "";
    if (!p.toLowerCase().startsWith("internal://")) continue;
    const norm = normalizeInternalPath(p);
    wanted.add(norm);
    const base = norm.split("/").pop();
    if (base) wanted.add(base);
  }
  // Pass 2: unzip only the referenced plain-text files.
  const textFiles =
    wanted.size > 0
      ? unzipSync(bytes, {
          filter: (f) => {
            const norm = normalizeInternalPath(f.name);
            const base = norm.split("/").pop() ?? "";
            return wanted.has(norm) || wanted.has(base);
          },
        })
      : {};
  const byNorm = new Map<string, Uint8Array>();
  const byBase = new Map<string, Uint8Array>();
  for (const [entry, data] of Object.entries(textFiles)) {
    const norm = normalizeInternalPath(entry);
    byNorm.set(norm, data);
    const base = norm.split("/").pop();
    if (base && !byBase.has(base)) byBase.set(base, data);
  }

  const codes: QdaCode[] = [];
  flattenCodes(child(child(project, "CodeBook"), "Codes"), undefined, "", codes);
  const users = new Map(children(child(project, "Users"), "User").map((u) => [u.attrs.guid ?? "", (u.attrs.name ?? "").trim()]));
  const coders: string[] = [];

  const sources: QdaSource[] = [];
  let skipped = 0;
  for (const s of sourceEls) {
    if (s.name !== "TextSource") {
      skipped++;
      continue;
    }
    let text = child(s, "PlainTextContent")?.text;
    let file = "";
    const path = s.attrs.plainTextPath ?? "";
    if (text === undefined && path.toLowerCase().startsWith("internal://")) {
      const norm = normalizeInternalPath(path);
      const base = norm.split("/").pop() ?? "";
      const raw = byNorm.get(norm) ?? byBase.get(base);
      if (raw) {
        file = decode(raw);
        text = file.replace(/\r\n?/g, "\n");
      }
    }
    if (text === undefined) {
      skipped++;
      continue;
    }
    const selections: QdaSelection[] = [];
    for (const sel of children(s, "PlainTextSelection")) {
      const start = Number(sel.attrs.startPosition);
      const end = Number(sel.attrs.endPosition);
      const refs: { guid: string; coder?: string }[] = [];
      for (const coding of children(sel, "Coding")) {
        const target = child(coding, "CodeRef")?.attrs.targetGUID;
        if (!target) continue;
        const coder = users.get(coding.attrs.creatingUser ?? "") || users.get(sel.attrs.creatingUser ?? "") || undefined;
        if (coder && !coders.includes(coder)) coders.push(coder);
        refs.push({ guid: target, ...(coder ? { coder } : {}) });
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || refs.length === 0) continue;
      selections.push({ start, end, codes: refs, memo: (child(sel, "Description")?.text ?? "").trim() });
    }
    if (file.includes("\r\n")) {
      const at = linePositions(file, selections, project.attrs.origin ?? "");
      for (const sel of selections) [sel.start, sel.end] = [at(sel.start), at(sel.end)];
    }
    sources.push({ guid: s.attrs.guid ?? "", name: s.attrs.name ?? "", text, selections });
  }
  return { name: project.attrs.name ?? "", origin: project.attrs.origin ?? "", codes, sources, skipped, coders };
}

/** Reads a REFI-QDA codebook (.qdc): only codes, as a project without texts. `name`: of the file. */
export function readQdc(bytes: Uint8Array, name: string): QdaProject {
  const book = parseXml(decode(bytes));
  if (book.name !== "CodeBook") throw new Error("not a REFI-QDA codebook");
  const codes: QdaCode[] = [];
  flattenCodes(child(book, "Codes"), undefined, "", codes);
  return { name, origin: book.attrs.origin ?? "", codes, sources: [], skipped: 0, coders: [] };
}

/**
 * Leaves out the codes that only mark annotations such as "[lacht]" (as this app exports them):
 * they are already in the text, and do not belong in the codebook.
 */
export function withoutAnnotations(project: QdaProject): QdaProject {
  const name = new Map(project.codes.map((c) => [c.guid, c.name.toLowerCase()]));
  const used = new Map<string, boolean>();
  for (const s of project.sources) {
    const chars = Array.from(s.text);
    for (const sel of s.selections) {
      const picked = chars.slice(sel.start, sel.end).join("").trim().toLowerCase();
      for (const { guid: g } of sel.codes) {
        const isAnnotation = picked === `[${name.get(g)}]`;
        used.set(g, (used.get(g) ?? true) && isAnnotation);
      }
    }
  }
  const drop = new Set([...used].filter(([, only]) => only).map(([g]) => g));
  if (drop.size === 0) return project;
  return {
    ...project,
    codes: project.codes.filter((c) => !drop.has(c.guid)),
    sources: project.sources.map((s) => ({
      ...s,
      selections: s.selections.map((sel) => ({ ...sel, codes: sel.codes.filter((c) => !drop.has(c.guid)) })).filter((sel) => sel.codes.length > 0),
    })),
  };
}

// ------------------------------------------------------------------ placing passages

/**
 * The words of a text with where each starts and ends (in code points), leaving out a speaker's
 * name with a colon at the start of a line ("Interviewer: …"), which is not spoken. `tag`: it is
 * in square brackets, as silences, listening sounds and annotations are ("[stilte 3.5s]").
 */
function tokens(text: string, speakers: string[]): { word: string; start: number; end: number; tag: boolean }[] {
  const chars = Array.from(text);
  const labels = speakers.filter(Boolean).map((s) => `${s.toLowerCase()}:`);
  const out: { word: string; start: number; end: number; tag: boolean }[] = [];
  let inTag = false;
  let start = -1;
  let lineStart = true;
  for (let i = 0; i <= chars.length; i++) {
    if (lineStart && i < chars.length && !/\s/.test(chars[i])) {
      const rest = chars.slice(i, i + 40).join("").toLowerCase();
      const label = labels.find((l) => rest.startsWith(l));
      if (label) i += Array.from(label).length;
      lineStart = false;
      if (i >= chars.length) break;
    }
    const space = i === chars.length || /\s/.test(chars[i]);
    if (space && start >= 0) {
      const word = chars.slice(start, i).join("");
      out.push({ word, start, end: i, tag: inTag || word.startsWith("[") });
      if (/[[\]]/.test(word)) inTag = word.lastIndexOf("[") > word.lastIndexOf("]");
      start = -1;
    } else if (!space && start < 0) start = i;
    if (i < chars.length && chars[i] === "\n") {
      lineStart = true;
      inTag = false;
    }
  }
  return out;
}

export interface Placed {
  s: number;
  e: number;
  speaker: string;
}

/**
 * Where each selection of a source text is in a transcript: the source's words are matched to
 * the transcript's, and a selection runs from its first matched word to its last. Also how much
 * of the source's text was found (to tell which interview a source is).
 */
export function placeSelections(text: string, selections: Pick<QdaSelection, "start" | "end">[], transcript: Transcript): { places: (Placed | null)[]; found: number } {
  const src = tokens(text, transcript.speakers.map((s) => s.name));
  const words: { t: string; s: number; e: number; speaker: string; para: number }[] = [];
  transcript.paragraphs.forEach((p, para) => {
    for (const it of p.items) if (it.k === "w") words.push({ t: it.t, s: it.s, e: it.e, speaker: p.speaker, para });
  });
  const match = alignWords(
    src.map((w) => w.word),
    words.map((w) => w.t),
  );
  let counted = 0;
  let hit = 0;
  src.forEach((w, i) => {
    if (!wordKey(w.word) || w.word.endsWith(":")) return;
    counted++;
    if (match[i] >= 0) hit++;
  });
  const places = selections.map((sel) => {
    const inside = src.map((_, i) => i).filter((i) => src[i].end > sel.start && src[i].start < sel.end);
    if (inside.length === 0) return null;
    // Too little of the passage found in this transcript (another interview, or rewritten): not
    // placed rather than placed on words it may not be. Silences and annotations are no words of
    // the transcript, so they do not count against it.
    const countable = inside.filter((i) => match[i] >= 0 || (wordKey(src[i].word) && !src[i].word.endsWith(":") && !src[i].tag));
    if (!countable.length || countable.filter((i) => match[i] >= 0).length < countable.length / 2) return null;
    const a = inside[0];
    const b = inside[inside.length - 1];
    let first = -1;
    let last = -1;
    for (const i of inside) {
      if (match[i] < 0) continue;
      if (first < 0) first = match[i];
      last = match[i];
    }
    // Words at the edges that were not found (a pseudonym, a typo): as many of the transcript's
    // words next to the found ones, within the same turn and not past a found word outside.
    const before = [...match.slice(0, a)].reverse().find((j) => j >= 0) ?? -1;
    const after = match.slice(b + 1).find((j) => j >= 0) ?? words.length;
    if (first < 0) return null;
    const lead = inside.findIndex((i) => match[i] >= 0);
    const trail = inside.length - 1 - inside.findLastIndex((i) => match[i] >= 0);
    for (let k = 0; k < lead && first - 1 > before && words[first - 1].para === words[first].para; k++) first--;
    for (let k = 0; k < trail && last + 1 < after && words[last + 1].para === words[last].para; k++) last++;
    if (first > last || first >= words.length) return null;
    // Found words far apart: the passage would cover much more than it had.
    if (last - first + 1 > 2 * inside.length + 10) return null;
    return { s: words[first].s, e: Math.max(words[first].s, words[last].e), speaker: words[first].speaker };
  });
  return { places, found: counted ? hit / counted : 0 };
}

// ------------------------------------------------------------------ codebook and codings

/** The palette colour closest to "#RRGGBB". */
export function nearestColor(hex: string | undefined, fallback: number): number {
  const m = hex?.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return fallback;
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, b] = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  let best = fallback;
  let dist = Infinity;
  CODE_COLORS.forEach((c, i) => {
    const [cr, cg, cb] = rgb(c);
    const d = (cr - r) ** 2 + (cg - g) ** 2 + (cb - b) ** 2;
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}

/** A GUID as compared: lowercase, without braces. */
const guidKey = (g: string) => g.trim().replace(/^\{|\}$/g, "").toLowerCase();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The project's codes taken into a codebook. A code whose GUID is the id of a code is that code:
 * this app writes its code ids as GUIDs, so a fellow coder's codes are found even when their names
 * were pseudonymised or renamed. Otherwise a code with the same name (under the same main code) is
 * the same code. A new code keeps its GUID as id, so the next exchange finds it by GUID. Main
 * codes first, so subcodes can find theirs.
 */
export function mergeCodebook(existing: Code[], incoming: QdaCode[]): { codes: Code[]; idFor: Map<string, string>; added: number } {
  const codes = [...existing];
  const idFor = new Map<string, string>();
  let added = 0;
  // By GUID first, so a code found by its GUID is not taken as well by another code's name.
  const claimed = new Set<string>();
  for (const q of incoming) {
    const same = existing.find((c) => guidKey(c.id) === guidKey(q.guid));
    if (same && !claimed.has(same.id)) {
      idFor.set(q.guid, same.id);
      claimed.add(same.id);
    }
  }
  const describe = (id: string, description: string) => {
    const i = codes.findIndex((c) => c.id === id);
    if (i >= 0 && !codes[i].description && description) codes[i] = { ...codes[i], description };
  };
  const ordered = [...incoming.filter((q) => !q.parent), ...incoming.filter((q) => q.parent)];
  for (const q of ordered) {
    const known = idFor.get(q.guid);
    if (known) {
      describe(known, q.description);
      continue;
    }
    // Under its main code, when that is a main code here too (one level of subcodes).
    const mapped = q.parent ? idFor.get(q.parent) : undefined;
    const parent = mapped && codes.some((c) => c.id === mapped && !c.parent) ? mapped : undefined;
    const sameName = (name: string) => normalizeName(name) === normalizeName(q.name) && (normalizeName(name) !== "" || name.trim() === q.name.trim());
    const same = codes.find((c) => !claimed.has(c.id) && sameName(c.name) && (c.parent || undefined) === parent);
    if (same) {
      idFor.set(q.guid, same.id);
      describe(same.id, q.description);
      continue;
    }
    // A subcode takes a shade of its main code's colour; a main code the nearest of the palette.
    // A name a code found by its GUID has here already gets a number: it is another code.
    let name = q.name;
    for (let n = 2; nameTaken(codes, name, parent); n++) name = `${q.name} (${n})`;
    const made = newCode(name, codes, parent);
    const own = guidKey(q.guid);
    if (UUID.test(own) && !codes.some((c) => guidKey(c.id) === own)) made.id = own;
    made.description = q.description;
    if (!parent) made.color = nearestColor(q.color, made.color);
    codes.push(made);
    idFor.set(q.guid, made.id);
    added++;
  }
  return { codes, idFor, added };
}

/**
 * The selections as codings, leaving out what the same coder already coded with the same code
 * there. `coderFor` turns a user's name from the file into the coder to store (undefined = the
 * researcher using this copy of the app).
 */
export function codingsFrom(
  selections: QdaSelection[],
  places: (Placed | null)[],
  idFor: Map<string, string>,
  existing: Coding[],
  coderFor: (name?: string) => string | undefined = () => undefined,
  me?: string,
): { codings: Coding[]; unplaced: number } {
  const out: Coding[] = [];
  let unplaced = 0;
  const selfName = me?.trim() || "";
  const sameCoder = (a?: string, b?: string) => {
    const na = a?.trim() || "";
    const nb = b?.trim() || "";
    const fa = selfName && na === selfName ? "" : na;
    const fb = selfName && nb === selfName ? "" : nb;
    return fa === fb;
  };
  selections.forEach((sel, i) => {
    const at = places[i];
    if (!at) {
      unplaced += sel.codes.length;
      return;
    }
    for (const ref of sel.codes) {
      const code = idFor.get(ref.guid);
      if (!code) continue;
      const coder = coderFor(ref.coder);
      const clash = [...existing, ...out].some(
        (c) =>
          c.code === code &&
          sameCoder(c.coder, coder) &&
          ((Math.abs(c.s - at.s) < 0.5 && Math.abs(c.e - at.e) < 0.5) ||
            (Math.min(c.e, at.e) - Math.max(c.s, at.s) > 0.05 && Math.abs(c.s - at.s) < 1)),
      );
      if (clash) continue;
      out.push({ id: crypto.randomUUID(), code, s: at.s, e: at.e, speaker: at.speaker, memo: sel.memo, createdAt: Date.now(), ...(coder ? { coder } : {}) });
    }
  });
  return { codings: out, unplaced };
}

/** The different words of each transcript, kept because every source is compared with it. */
const vocabularies = new WeakMap<Transcript, Set<string>>();
function vocabulary(t: Transcript): Set<string> {
  let words = vocabularies.get(t);
  if (!words) {
    words = new Set(t.paragraphs.flatMap((p) => p.items.flatMap((it) => (it.k === "w" ? [wordKey(it.t)] : []))));
    vocabularies.set(t, words);
  }
  return words;
}

/** Found this well, it is that interview: no need to compare the text with the others. */
const SURE = 0.9;

/**
 * The interview a source most likely is: by its name, else by how much of its text is found.
 * Matching two texts of an hour takes a quarter of a second, so the interviews with most of the
 * source's different words come first, a sure one ends the search, and one that lacks more than
 * half of them (and has another name) is not matched at all.
 */
export function suggestInterview(source: QdaSource, candidates: { id: string; name: string; transcript: Transcript }[]): { id: string; found: number } | null {
  const key = normalizeName(source.name);
  const words = [...new Set(source.text.split(/\s+/).map(wordKey))].filter(Boolean);
  const ranked = candidates
    .map((c) => ({ c, share: words.filter((x) => vocabulary(c.transcript).has(x)).length }))
    .sort((a, b) => b.share - a.share);
  let best: { id: string; found: number } | null = null;
  for (const { c, share } of ranked) {
    if (best && best.found >= SURE) break;
    const named = key !== "" && normalizeName(c.name) === key;
    if (!named && share < words.length / 2) continue;
    const found = placeSelections(source.text, [], c.transcript).found;
    if ((named && found >= 0.3) || found >= 0.6) {
      if (!best || found > best.found) best = { id: c.id, found };
    }
  }
  return best;
}

/** A text source as a new interview without audio; the lines before its first turn go into the notes, after `intro`. */
export function interviewFrom(source: QdaSource, language: InterviewLanguage, intro: string): { transcript: Transcript; notes: string } {
  const doc = parseTurns(source.text.split(/\r?\n/));
  return { transcript: manualTranscript(doc, language), notes: [intro, ...doc.header].join("\n") };
}
