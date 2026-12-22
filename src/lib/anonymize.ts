// Pseudonymisation: replacing names and other identifying details.
//
// Rules are kept apart from the transcript and applied when exporting, so the transcript in the
// app stays complete (it can still be checked against the audio) while everything that leaves
// the app is pseudonymised. A study has one list for all its interviews; an interview can add
// its own rules. Matching is whole-word and case-insensitive, also across words ("Jan de
// Vries", also with a filler or pause between them), and the longest term wins.

import type { AnonymizeRule, Code, Item, Paragraph, Transcript } from "./types";

/**
 * What may stand between two words of a term: spaces, and between them any bracketed tokens: a
 * filler ("[uhm]", "[uhm],"), a pause tag, a note or a listening sound ("[Interviewer: ja]"; the
 * name in it can be a placeholder with brackets of its own). Text taken from the transcript as a
 * string (quotes, coded passages, fragments for a language model) holds them, so "Jan [uhm], de
 * Vries" must match "Jan de Vries" there as it does in the export.
 */
const TOKEN = "\\[(?:[^\\[\\]]|\\[[^\\[\\]]*\\])*\\][,.;:!?…]*";
const TOKENS = `(?:${TOKEN}\\s+)*`;
const GAP = `\\s+${TOKENS}`;

const plain = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A pattern for a piece of a term that also finds the ways of writing it that look the same: an
 * accented letter as one character or as a letter with a separate accent (macOS writes file names
 * the second way, and an interview is named after its file), and straight or typographic
 * apostrophes and hyphens (Word changes them while typing).
 */
const escapeRe = (s: string) =>
  Array.from(s.normalize("NFC"), (ch) => {
    if (/['’‘ʼ]/.test(ch)) return "['’‘ʼ]";
    if (/[-‐‑–]/.test(ch)) return "[-‐‑–]";
    const apart = ch.normalize("NFD");
    return apart === ch ? plain(ch) : `(?:${plain(ch)}|${plain(apart)})`;
  }).join("");

function escapeTerm(term: string, gap = GAP): string {
  return term.split(/\s+/).map(escapeRe).join(gap);
}

/** Around a whole word: no letter, digit or separate accent ("Rene" is not the start of "René"). */
const BEFORE = "(?<![\\p{L}\\p{N}\\p{M}])";
const AFTER = "(?![\\p{L}\\p{N}\\p{M}])";

/** The bracketed tokens a match skipped between the words of its term; they stay, after the pseudonym. */
function skipped(matched: string, core: string): string[] {
  const re = new RegExp(`^${core.split(/\s+/).map(escapeRe).join(`\\s+(${TOKENS})`)}$`, "iu");
  const gaps = re.exec(matched)?.slice(1) ?? [];
  return gaps.flatMap((gap) => gap.match(new RegExp(TOKEN, "gu")) ?? []);
}

/**
 * Regex that finds a term as a whole word, case-insensitively; null for an empty term. `gap` is
 * what may stand between its words (default: also a filler, pause, note or listening sound).
 */
export function wholeWord(term: string, gap = GAP): RegExp | null {
  const core = term.trim();
  if (!core) return null;
  return new RegExp(`${BEFORE}${escapeTerm(core, gap)}${AFTER}`, "giu");
}

interface CompiledRules {
  re: RegExp;
  lookup: (matched: string) => { index: number; core: string; replace: string } | undefined;
}

/**
 * Compile all rules into one longest-first regex so a single pass handles every rule and a
 * replacement string is never matched again by a later rule.
 */
function compileRules(rules: AnonymizeRule[]): CompiledRules | null {
  const entries = rules
    .map((rule, index) => ({ index, core: rule.find.trim(), replace: rule.replace }))
    .filter((e) => e.core.length > 0);
  if (entries.length === 0) return null;
  const byKey = new Map<string, { index: number; core: string; replace: string }>();
  const unique: { index: number; core: string; replace: string }[] = [];
  for (const e of entries) {
    const key = e.core.toLowerCase().replace(/\s+/g, " ");
    if (byKey.has(key)) continue;
    byKey.set(key, e);
    unique.push(e);
  }
  unique.sort((a, b) => b.core.length - a.core.length);
  const re = new RegExp(`${BEFORE}(?:${unique.map((e) => escapeTerm(e.core)).join("|")})${AFTER}`, "giu");
  return {
    re,
    lookup: (matched) => {
      const hit = byKey.get(matched.toLowerCase().replace(/\s+/g, " "));
      if (hit) return hit;
      return unique.find((e) => new RegExp(`^${escapeTerm(e.core)}$`, "iu").test(matched));
    },
  };
}

/** Interview rules first, then the study's; within that, longer terms first. Empty and duplicate terms are dropped. */
export function mergeRules(interview: AnonymizeRule[], study: AnonymizeRule[]): AnonymizeRule[] {
  const seen = new Set<string>();
  const out: AnonymizeRule[] = [];
  for (const r of [...interview, ...study]) {
    const key = r.find.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ find: r.find.trim(), replace: r.replace });
  }
  return out.sort((a, b) => b.find.length - a.find.length);
}

/** The pseudonym, then whatever bracketed tokens the match skipped (pseudonymised in turn). */
function replacement(compiled: CompiledRules, matched: string, hit: { core: string; replace: string }, counts?: number[]): string {
  const kept = skipped(matched, hit.core).map((token) => replaceIn(compiled, token, counts));
  return [hit.replace, ...kept].filter(Boolean).join(" ");
}

function replaceIn(compiled: CompiledRules, text: string, counts?: number[]): string {
  return text.replace(compiled.re, (matched) => {
    const hit = compiled.lookup(matched);
    if (!hit) return matched;
    if (counts) counts[hit.index] = (counts[hit.index] ?? 0) + 1;
    return replacement(compiled, matched, hit, counts);
  });
}

/**
 * Replace in a plain string in one pass; adds the number of replacements per rule to `counts`.
 * A filler, pause, note or listening sound inside a name stays, after its pseudonym:
 * "Jan [uhm] de Vries" becomes "[naam 1] [uhm]".
 */
export function anonymizeText(text: string, rules: AnonymizeRule[], counts?: number[]): string {
  const compiled = compileRules(rules);
  if (!compiled) return text;
  return replaceIn(compiled, text, counts);
}

/** Stands where a text was cut; as a bracketed token, a match may skip it. */
const CUT = "[\u0000]";

/**
 * Replace in pieces of one text (a passage with the words before and after it, the fragments of a
 * turn): a name cut in two by the edge of a piece ("… van J." and "de Vries zei …") is replaced in
 * both. On its own, neither half would match the rule, and the half would stay as it is.
 */
export function anonymizePieces(pieces: string[], rules: AnonymizeRule[]): string[] {
  const compiled = compileRules(rules);
  if (!compiled) return pieces;
  return pieces
    .join(` ${CUT} `)
    .replace(compiled.re, (matched) => {
      const hit = compiled.lookup(matched);
      if (!hit) return matched;
      return replacement(compiled, matched, hit).replaceAll(CUT, () => [CUT, hit.replace].filter(Boolean).join(" "));
    })
    .split(CUT)
    .map((s) => s.trim());
}

/** Replace in the words of a paragraph in one pass; a match across several words becomes one word. */
function anonymizeWords(items: Item[], rules: AnonymizeRule[], counts: number[]): Item[] {
  const compiled = compileRules(rules);
  if (!compiled) return items;
  // The non-filler word items joined by spaces, with where each one starts. Fillers are left
  // outside the word stream so multi-word names like "Jan [uhm] de Vries" still match and stay
  // pseudonymised, while the filler itself is kept right after the replaced word.
  const idx: number[] = [];
  const starts: number[] = [];
  let text = "";
  items.forEach((it, i) => {
    if (it.k !== "w" || it.f) return;
    if (text) text += " ";
    idx.push(i);
    starts.push(text.length);
    text += it.t;
  });
  const rawMatches = [...text.matchAll(compiled.re)];
  if (rawMatches.length === 0) return items;

  // Map each match to the word items it touches, grouping matches that share a word item (e.g. "Jan-Petra").
  type Group = { first: number; last: number; matches: { a: number; b: number; replace: string }[] };
  const groups: Group[] = [];
  for (const m of rawMatches) {
    const hit = compiled.lookup(m[0]);
    if (!hit) continue;
    const a = m.index;
    const b = a + m[0].length;
    let first = 0;
    let last = 0;
    starts.forEach((s, k) => {
      if (s <= a) first = k;
      if (s < b) last = k;
    });
    counts[hit.index] = (counts[hit.index] ?? 0) + 1;
    // A bracketed word the match skipped ("Jan [onverstaanbaar] de Vries") stays, after the pseudonym.
    const replace = replacement(compiled, m[0], hit, counts);
    const prev = groups[groups.length - 1];
    if (prev && first <= prev.last) {
      prev.last = Math.max(prev.last, last);
      prev.matches.push({ a, b, replace });
    } else {
      groups.push({ first, last, matches: [{ a, b, replace }] });
    }
  }
  if (groups.length === 0) return items;

  const out: Item[] = [];
  let cursor = 0;
  for (const g of groups) {
    const firstIdx = idx[g.first];
    const lastIdx = idx[g.last];
    for (let k = cursor; k < firstIdx; k++) out.push(items[k]);
    const firstItem = items[firstIdx] as Extract<Item, { k: "w" }>;
    const lastItem = items[lastIdx] as Extract<Item, { k: "w" }>;
    const spanEnd = starts[g.last] + lastItem.t.length;
    let t = "";
    let pos = starts[g.first];
    for (const m of g.matches) {
      t += text.slice(pos, m.a) + m.replace;
      pos = m.b;
    }
    t += text.slice(pos, spanEnd);
    const cleaned = t.replace(/\s+/g, " ").trim();
    if (cleaned) out.push({ k: "w", t: cleaned, s: firstItem.s, e: lastItem.e, c: 1 });
    // Anything non-word or filler between merged words stays after the merged word.
    for (let k = firstIdx + 1; k < lastIdx; k++) {
      const mid = items[k];
      if (mid.k !== "w" || mid.f) out.push(mid);
    }
    cursor = lastIdx + 1;
  }
  for (let k = cursor; k < items.length; k++) out.push(items[k]);
  return out;
}

/** Codes as an export shows them: the rules applied to their names, descriptions and memos (a code can be named after a person or place). */
export function anonymizeCodes<C extends Pick<Code, "name" | "description" | "memo">>(codes: C[], rules: AnonymizeRule[]): C[] {
  if (rules.length === 0) return codes;
  return codes.map((c) => ({ ...c, name: anonymizeText(c.name, rules), description: anonymizeText(c.description, rules), memo: anonymizeText(c.memo, rules) }));
}

export interface Anonymized {
  transcript: Transcript;
  /** Replacements per rule, in the order of `rules`. */
  counts: number[];
}

/** Apply the rules to the transcript's words, listening sounds, annotations and speaker names. */
export function anonymizeTranscript(t: Transcript, rules: AnonymizeRule[]): Anonymized {
  const counts = rules.map(() => 0);
  if (rules.length === 0) return { transcript: t, counts };
  const paragraphs: Paragraph[] = t.paragraphs.map((p) => {
    const items = anonymizeWords(p.items, rules, counts).map((it) => {
      if (it.k === "b") return { ...it, t: anonymizeText(it.t, rules, counts) };
      if (it.k === "n") return { ...it, t: anonymizeText(it.t, rules, counts) };
      // A filler stays out of the word stream above; its own text is checked too, in case a word
      // was saved as a filler.
      if (it.k === "w" && it.f) return { ...it, t: anonymizeText(it.t, rules, counts) };
      return it;
    });
    return { ...p, items };
  });
  const speakers = t.speakers.map((s) => ({ ...s, name: anonymizeText(s.name, rules, counts) }));
  return { transcript: { ...t, speakers, paragraphs }, counts };
}

/**
 * When the pseudonymised words are spoken between `from` and `to` (seconds on the transcript
 * timeline): one span per match, from the first matched word's start to the last one's end,
 * merged where they touch. Used to beep them out of audio fragments.
 */
/** The least time a name takes to say, per character: a match with less has the wrong time (typed). */
const NAME_SECONDS_PER_CHARACTER = 0.05;

export function pseudonymSpans(t: Pick<Transcript, "paragraphs">, rules: AnonymizeRule[], from: number, to: number): [number, number][] {
  const res = rules.map((r) => wholeWord(r.find)).filter((re): re is RegExp => re !== null);
  if (res.length === 0) return [];
  const spans: [number, number][] = [];
  for (const p of t.paragraphs) {
    if (p.end < from || p.start > to) continue;
    // The words joined by spaces, with where each one starts (as the export matches them).
    const words: { s: number; e: number; at: number; len: number }[] = [];
    let text = "";
    for (const it of p.items) {
      if (it.k === "b" || (it.k === "w" && it.f)) {
        // A listening sound or a filler is short: beep all of it when it holds a name.
        if (res.some((re) => new RegExp(re.source, re.flags).test(it.t))) spans.push([it.s, it.e]);
        continue;
      }
      if (it.k !== "w" || it.f) continue;
      if (text) text += " ";
      words.push({ s: it.s, e: it.e, at: text.length, len: it.t.length });
      text += it.t;
    }
    for (const re of res) {
      for (const m of text.matchAll(re)) {
        const a = m.index;
        const b = a + m[0].length;
        const first = words.findIndex((w) => w.at < b && w.at + w.len > a);
        if (first < 0) continue;
        let last = first;
        while (last + 1 < words.length && words[last + 1].at < b) last++;
        let s = words[first].s;
        let e = words[last].e;
        // A name typed over other words keeps only the first one's time, and one typed where
        // nothing was recognised has none: too short to be said in, so the beep covers the gap
        // up to the words around it (at most 4 s each way), where it was said. Words typed
        // together with it start at the same moment and say no more about where that is: they are
        // passed over, or a name in a typed phrase would get no beep.
        let before = first - 1;
        while (before >= 0 && words[before].s === words[first].s) before--;
        let after = last + 1;
        while (after < words.length && words[after].s === words[last].s) after++;
        const together = before < first - 1 || after > last + 1;
        if (together || e - s < NAME_SECONDS_PER_CHARACTER * m[0].length) {
          s = Math.min(s, Math.max(before >= 0 ? words[before].e : p.start, s - 4));
          e = Math.max(e, Math.min(after < words.length ? words[after].s : p.end, e + 4));
        }
        spans.push([s, e]);
      }
    }
  }
  const inside = spans.filter(([s, e]) => e > from && s < to).sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const [s, e] of inside) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

// ------------------------------------------------------------------ the pseudonymisation check

/**
 * What a detail is: a name (a capitalised word in the middle of a sentence), a term from the
 * study's names list, or something recognised by its form (dates, numbers, addresses).
 */
export type DetailKind =
  | "name"
  | "term"
  | "date"
  | "year"
  | "number"
  | "postcode"
  | "email"
  | "phone";

/** A term the pseudonymisation check asks about. */
export interface Detail {
  term: string;
  kind: DetailKind;
  /** Occurrences the export would still leave as they are (whole words, outside existing rules). */
  count: number;
  /** Paragraph and character offset of the first occurrence: the check goes through in order. */
  first: [number, number];
  /** Where besides the text it is still shown, as named in `OutsideText.where` (a speaker's name, the title). */
  outside?: string[];
}

/** Text that exports or packages show besides the transcript: a speaker's name, the title, notes, memos, codes. */
export interface OutsideText {
  text: string;
  /** Where it is, as shown to the researcher ("speaker name", "title"). */
  where: string;
}

/** Words for a role, not a name, in a speaker's name ("Interviewer", "Spreker 2", "Moeder"). */
const ROLES = new Set([
  "interviewer", "interviewster", "interviewee", "geïnterviewde", "respondent", "participant", "deelnemer", "deelneemster",
  "spreker", "spreekster", "speaker", "moderator", "onderzoeker", "onderzoekster", "researcher", "student", "docent", "teacher",
  "leerling", "ouder", "parent", "moeder", "vader", "mother", "father", "partner", "patiënt", "patient", "arts", "doctor",
  "verpleegkundige", "nurse", "cliënt", "client", "persoon", "person", "man", "vrouw", "woman", "kind", "child", "onbekend",
  "unknown", "groep", "group", "allen", "sprecher", "sprecherin", "teilnehmer", "teilnehmerin", "befragter", "befragte",
  "interviewerin", "locuteur", "locutrice", "intervenant", "intervenante", "enquêteur", "enquêtrice", "hablante",
  "entrevistador", "entrevistadora", "entrevistado", "entrevistada",
]);

const MONTHS = [
  "januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december",
  "january", "february", "march", "may", "june", "july", "august", "october",
];
const DAYS = ["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
/** Capitalised words that are not identifying on their own. */
const NOT_NAMES = new Set([
  "ik", "i", "oké", "ok", "okay", "nederland", "nederlands", "engels", "english", "dutch", "god", "corona", "covid", "tv",
  // Discourse words the recogniser often capitalises after a pause.
  "ja", "nee", "nou", "oh", "ah", "dus", "en", "maar", "want", "dan", "als", "of", "je", "jij", "wij", "we", "ze", "zij", "hij",
  "het", "de", "een", "dat", "die", "wat", "hoe", "waarom", "wel", "niet", "ook", "echt", "goed", "precies", "klopt", "zeker",
  "inderdaad", "yes", "no", "so", "and", "but", "well", "right", "yeah", "sure",
  // Interjections that stand alone, capitalised, after a pause.
  "alright", "allright", "cheers", "goh", "mmh", "mm", "hm", "prima", "jazeker", "kijk", "vertel", "zeg", "blablabla", "hallo",
  "hoi", "doei", "sorry", "super", "top", "mooi", "nice", "cool", "bedankt", "dankjewel", "thanks", "hey", "hè", "joh", "tja",
]);
const PARTICLES = new Set(["de", "van", "der", "den", "ter", "ten", "te", "het", "la", "le", "von", "da", "di", "du"]);

/** "Vries" yes; "ik", "NL" and "I" no. */
const isCapitalised = (w: string) => /^\p{Lu}\p{M}*\p{Ll}/u.test(w);
const bare = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, "");

/** A term as the check compares it: whatever its case, spacing or the way its accents are stored. */
const keyOf = (term: string) => term.normalize("NFC").toLowerCase().replace(/\s+/g, " ");

/** The text of each paragraph as the check reads it: its words, without fillers. */
export function detailTexts(t: Pick<Transcript, "paragraphs">): string[] {
  return t.paragraphs.map((p) =>
    p.items
      .filter((it): it is Extract<Item, { k: "w" }> => it.k === "w" && !it.f)
      .map((it) => it.t)
      .join(" "),
  );
}

/** Details recognised by their form, with where they start in `text`. */
function patternDetails(text: string): { term: string; kind: DetailKind; at: number }[] {
  const out: { term: string; kind: DetailKind; at: number }[] = [];
  // Blank matched spans (keeping character offsets) so inner digits are not reported twice.
  let rest = text;
  const take = (re: RegExp, kind: DetailKind) => {
    rest = rest.replace(re, (...args) => {
      const match = args[0] as string;
      const at = args[args.length - 2] as number;
      out.push({ term: match, kind, at });
      return " ".repeat(match.length);
    });
  };
  take(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "email");
  // International (+31, +32, +44, …) and Dutch/Belgian national (9–10 digits starting with 0) phone numbers.
  take(/(?<!\d)\+[1-9]\d{0,2}(?:\s?\(0\))?(?:[\s./-]?\d){7,12}(?!\d)/g, "phone");
  take(/(?<!\d)0[1-9](?:[\s./-]?\d){7,8}(?!\d)/g, "phone");
  // Dutch (3512 JE), prefixed European (B-3000, BE-2000, D-10115), UK (SW1A 1AA), and spoken Belgian/international postcodes.
  take(/\b[1-9]\d{3}\s?[A-Z]{2}\b/g, "postcode");
  take(/\b(?:BE?|DE?|AT?|CH)-\d{4,5}\b/g, "postcode");
  take(/\b[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}\b/g, "postcode");
  take(/(?<=\b(?:postcode|postnummer|zip(?:\s+code)?|PLZ)(?:\s+is)?\s+)\d{4,5}\b/gi, "postcode");
  const monthRe = new RegExp(`\\b\\d{1,2}\\s+(?:${MONTHS.join("|")})(?:\\s+\\d{4})?\\b`, "gi");
  take(monthRe, "date");
  take(/\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/g, "date");
  // Years outside the dates found above.
  take(/\b(?:19|20)\d{2}\b/g, "year");
  // Long numbers (file or client numbers); a full stop after it may end the sentence.
  take(/(?<![\d.,])\d{5,}(?![\d,]|[.]\d)/g, "number");
  return out;
}

/**
 * Words that come before a noun in German, where every noun has a capital: a capitalised word
 * right after one of these, or after one and an adjective, is a noun and not a name.
 */
const GERMAN_DETERMINERS = new Set(
  (
    "der die das den dem des ein eine einen einem einer eines kein keine keinen keinem keiner keines " +
    "mein meine meinen meinem meiner dein deine deinen deinem deiner sein seine seinen seinem seiner " +
    "ihr ihre ihren ihrem ihrer unser unsere unseren unserem unserer euer eure euren eurem eurer " +
    "dieser diese dieses diesen diesem jeder jede jedes jeden jedem alle allen viele vielen welche welcher " +
    "manche einige mehrere wenige im am zum zur vom beim ins ans aufs fürs ums"
  ).split(" "),
);

/** Capitalised words that do not start a sentence, with particles ("Jan de Vries"). */
function capitalisedNames(
  text: string,
  ordinary: (w: string) => boolean,
  determiners: Set<string> | null = null,
  /** A name as a whole (a speaker's): its first word counts too. */
  whole = false,
): { term: string; at: number }[] {
  const out: { term: string; at: number }[] = [];
  const words = [...text.matchAll(/\S+/g)];
  const lowerAt = (k: number) => (k >= 0 ? bare(words[k][0]).toLowerCase() : "");
  const afterDeterminer = (i: number) =>
    !!determiners && (determiners.has(lowerAt(i - 1)) || (determiners.has(lowerAt(i - 2)) && /^\p{Ll}/u.test(bare(words[i - 1][0]))));
  for (let i = 0; i < words.length; i++) {
    const sentenceStart = whole ? false : i === 0 || /[.?!:"]$/.test(words[i - 1][0]);
    const w = bare(words[i][0]);
    if (!w || sentenceStart || !isCapitalised(w) || ordinary(w) || afterDeterminer(i)) continue;
    const parts = [w];
    let j = i + 1;
    while (j < words.length && !/[,.?!;:]$/.test(words[j - 1][0])) {
      const nw = bare(words[j][0]);
      if (PARTICLES.has(nw) && j + 1 < words.length && isCapitalised(bare(words[j + 1][0]))) {
        parts.push(nw, bare(words[j + 1][0]));
        j += 2;
      } else if (isCapitalised(nw) && !ordinary(nw)) {
        parts.push(nw);
        j++;
      } else break;
    }
    out.push({ term: parts.join(" "), at: (words[i].index ?? 0) + words[i][0].indexOf(w) });
    i = j - 1;
  }
  return out;
}

/**
 * The terms the pseudonymisation check goes through, in the order they first occur: names
 * (capitalised words in the middle of a sentence), terms from the study's names list, and dates,
 * numbers and addresses recognised by their form. Leaves out what the export already replaces
 * (`rules`) and what was checked and kept (`keep`).
 *
 * A small name-finding language model (GLiNER) was tried for this in November 2026: on a 2h21
 * Dutch interview it found no real name that this rule missed, so it was left out.
 */
export function findDetails(
  t: Pick<Transcript, "paragraphs"> & Partial<Pick<Transcript, "language" | "speakers">>,
  opts: {
    glossary: string[];
    rules: AnonymizeRule[];
    keep: string[];
    /** What exports also show besides the text: the title, notes, memos, codes. */
    outside?: OutsideText[];
    /** The speakers' names are read too (each a name as a whole), shown as being in this place. */
    speakerWhere?: string;
  },
): Detail[] {
  const texts = detailTexts(t);
  // The speakers who speak are named in every export's labels, so a name there counts even when
  // it is never said; and the title, notes, memos and codes go out with the rules applied as well.
  const outside: (OutsideText & { whole?: boolean })[] = [
    ...(opts.speakerWhere && t.speakers
      ? t.speakers
          .filter((s) => t.paragraphs.some((p) => p.speaker === s.id || p.items.some((it) => it.k === "b" && it.sp === s.id)))
          .map((s) => ({ text: s.name, where: opts.speakerWhere!, whole: true }))
      : []),
    ...(opts.outside ?? []),
  ].filter((o) => o.text.trim());
  // Also inspect inline backchannels and researcher notes separately so they never break multi-word
  // names in the main text.
  const extras: { text: string; para: number }[] = [];
  t.paragraphs.forEach((p, i) => {
    for (const it of p.items) {
      if (it.k === "b" && it.t.trim()) extras.push({ text: it.t, para: i });
      else if (it.k === "n" && it.t.trim()) extras.push({ text: it.t.replace(/^\[|\]$/g, ""), para: i });
      // A filler's text too, in case a word was saved as a filler.
      else if (it.k === "w" && it.f && it.t.trim()) extras.push({ text: it.t, para: i });
    }
  });
  const allTexts = [...texts, ...extras.map((e) => e.text)];
  // How often each word is written with and without a capital in the middle of a sentence: a
  // word mostly written in lower case is an ordinary word ("Vader" at the start of a sentence).
  const lower = new Map<string, number>();
  const upper = new Map<string, number>();
  for (const text of texts) {
    let start = true;
    for (const raw of text.split(/\s+/)) {
      const w = bare(raw);
      if (w && (/^\p{Ll}/u.test(w) || !start)) {
        const map = /^\p{Ll}/u.test(w) ? lower : upper;
        map.set(w.toLowerCase(), (map.get(w.toLowerCase()) ?? 0) + 1);
      }
      if (raw) start = /[.?!:"]$/.test(raw);
    }
  }
  const ordinary = (w: string) => {
    const k = w.toLowerCase();
    return NOT_NAMES.has(k) || MONTHS.includes(k) || DAYS.includes(k) || (lower.get(k) ?? 0) > (upper.get(k) ?? 0);
  };

  const items = new Map<string, { term: string; weight: Map<DetailKind, number>; first: [number, number] }>();
  const add = (term: string, kind: DetailKind, weight: number, para: number, at: number) => {
    const key = keyOf(term);
    let d = items.get(key);
    if (!d) {
      d = { term, weight: new Map(), first: [para, at] };
      items.set(key, d);
    } else if (para < d.first[0] || (para === d.first[0] && at < d.first[1])) {
      d.first = [para, at];
    }
    d.weight.set(kind, (d.weight.get(kind) ?? 0) + weight);
  };

  const determiners = t.language === "de" ? GERMAN_DETERMINERS : null;
  texts.forEach((text, i) => {
    for (const n of capitalisedNames(text, ordinary, determiners)) add(n.term, "name", 1, i, n.at);
    for (const p of patternDetails(text)) add(p.term, p.kind, 1, i, p.at);
  });
  for (const ex of extras) {
    for (const n of capitalisedNames(ex.text, ordinary, determiners)) add(n.term, "name", 1, ex.para, Number.MAX_SAFE_INTEGER);
    for (const p of patternDetails(ex.text)) add(p.term, p.kind, 1, ex.para, Number.MAX_SAFE_INTEGER);
  }
  // Outside the text first: the check starts with what every export shows.
  const role = (w: string) => ordinary(w) || ROLES.has(w.toLowerCase());
  outside.forEach((o, k) => {
    const names = o.whole ? capitalisedNames(o.text, role, null, true) : capitalisedNames(o.text, ordinary, determiners);
    for (const n of names) add(n.term, "name", 1, -1, k);
    for (const p of patternDetails(o.text)) add(p.term, p.kind, 1, -1, k);
  });
  for (const term of opts.glossary) {
    const re = wholeWord(term);
    if (!re) continue;
    texts.forEach((text, i) => {
      const m = new RegExp(re.source, re.flags).exec(text);
      if (m) add(term.trim(), "term", 0.5, i, m.index);
    });
    for (const ex of extras) {
      const m = new RegExp(re.source, re.flags).exec(ex.text);
      if (m) add(term.trim(), "term", 0.5, ex.para, Number.MAX_SAFE_INTEGER);
    }
    outside.forEach((o, k) => {
      if (new RegExp(re.source, re.flags).test(o.text)) add(term.trim(), "term", 0.5, -1, k);
    });
  }

  // Count what the export would still leave visible: the text with the current rules applied.
  const rules = mergeRules(opts.rules, []);
  const remaining = allTexts.map((text) => anonymizeText(text, rules));
  const remainingOutside = outside.map((o) => ({ where: o.where, text: anonymizeText(o.text, rules) }));
  const keep = new Set(opts.keep.map((k) => keyOf(k.trim())));
  const out: Detail[] = [];
  for (const [key, d] of items) {
    if (keep.has(key)) continue;
    const re = wholeWord(d.term);
    if (!re) continue;
    const count = remaining.reduce((n, text) => n + (text.match(re)?.length ?? 0), 0);
    const where = [...new Set(remainingOutside.filter((o) => o.text.match(re)).map((o) => o.where))];
    if (count === 0 && where.length === 0) continue;
    // The kind with the most evidence.
    const kind = [...d.weight.entries()].sort((a, b) => b[1] - a[1])[0][0];
    out.push({ term: d.term, kind, count, first: d.first, ...(where.length ? { outside: where } : {}) });
  }
  return out.sort((a, b) => a.first[0] - b.first[0] || a.first[1] - b.first[1]);
}

const PLACEHOLDER: Record<DetailKind, { nl: string; en: string; numbered: boolean }> = {
  name: { nl: "naam", en: "name", numbered: true },
  term: { nl: "naam", en: "name", numbered: true },
  date: { nl: "datum", en: "date", numbered: false },
  year: { nl: "jaar", en: "year", numbered: false },
  number: { nl: "nummer", en: "number", numbered: false },
  postcode: { nl: "postcode", en: "postcode", numbered: false },
  email: { nl: "e-mailadres", en: "email address", numbered: false },
  phone: { nl: "telefoonnummer", en: "phone number", numbered: false },
};

/**
 * A suggested pseudonym for a detail, in the interview language. Numbered ones continue the
 * numbering already in `rules`: with "[naam 1]" and "[naam 2]" taken, a name gets "[naam 3]".
 */
export function placeholderFor(kind: DetailKind, lang: "nl" | "en", rules: AnonymizeRule[] = []): string {
  const p = PLACEHOLDER[kind];
  const word = p[lang];
  if (!p.numbered) return `[${word}]`;
  const re = new RegExp(`^\\[${word} (\\d+)\\]$`, "i");
  const used = rules.map((r) => Number(re.exec(r.replace.trim())?.[1] ?? 0));
  return `[${word} ${Math.max(0, ...used) + 1}]`;
}

