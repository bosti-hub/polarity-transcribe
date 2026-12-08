// Coding: a codebook, passages coded with its codes, and help from a language model of the
// researcher's choice.
//
// The language model is never called by the app. The app makes a package (a prompt and the
// pseudonymised transcript cut into numbered fragments); the researcher pastes it into whatever
// chat they are allowed to use (their university's Copilot, ChatGPT, Claude, …) and pastes the
// answer back. The answer names fragments by number, never by quoting them, so the app looks the
// text up itself and a model cannot slip in a misquote. Everything read back is a proposal the
// researcher accepts or rejects.
//
// Tested in December 2026 on 15 minutes of an interview with a small local model and two larger
// ones (docs/research/2026-12-coding-editor-copilot.md, section 5): every line was readable and
// no model invented a fragment number, but a small model codes about half as much.

import type { Code, Coding, Language, Paragraph, Proposal, Round, RoundFragment, Transcript } from "./types";
import { formatCsv } from "./csv";
import { formatClock, itemText, speakerName } from "./transcript";

// ------------------------------------------------------------------ codebook

/** Code colours: readable as text on light and dark backgrounds, and as a tint behind text. */
export const CODE_COLORS = ["#4F46E5", "#0F766E", "#B45309", "#BE185D", "#2563EB", "#7C3AED", "#15803D", "#C2410C", "#0E7490", "#A16207"];

export function codeColor(code: Pick<Code, "color"> | undefined): string {
  return CODE_COLORS[(code?.color ?? 0) % CODE_COLORS.length];
}

/** The colour used least so far, so new codes look different from the ones before. */
export function nextColor(codes: Code[]): number {
  const used = CODE_COLORS.map((_, i) => codes.filter((c) => c.color % CODE_COLORS.length === i).length);
  return used.indexOf(Math.min(...used));
}

/**
 * The colour each new code a model proposed will get when it is accepted, so its proposals can
 * already be shown in that colour. Keyed by the normalised name; assigned in the order the
 * proposals appear in the transcript, each one the colour used least so far.
 */
export function proposalColors(codes: Code[], proposals: Proposal[]): Map<string, number> {
  const out = new Map<string, number>();
  const virtual = [...codes];
  for (const p of [...proposals].sort((a, b) => a.s - b.s || a.n - b.n)) {
    if (p.code || !p.newCode) continue;
    const key = normalizeName(p.newCode);
    if (!key || out.has(key)) continue;
    const color = nextColor(virtual);
    out.set(key, color);
    virtual.push({ id: key, name: p.newCode, description: "", color, memo: "" });
  }
  return out;
}

/** A name compared loosely: no accents, case, punctuation or "NIEUW:" in front. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/^\s*(?:nieuw|new)\s*[:\-–]\s*/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** A code's name as shown with its main code in front ("Emoties / Boosheid") for a subcode. */
export function codeLabel(code: Code, codes: Code[]): string {
  const parent = code.parent ? codes.find((c) => c.id === code.parent) : undefined;
  return parent ? `${parent.name} / ${code.name}` : code.name;
}

/** The codebook in display order: each main code followed by its subcodes. */
export function codeTree(codes: Code[]): { code: Code; sub: boolean }[] {
  const ids = new Set(codes.map((c) => c.id));
  const main = codes.filter((c) => !c.parent || !ids.has(c.parent));
  return main.flatMap((m) => [{ code: m, sub: false }, ...codes.filter((c) => c.parent === m.id).map((code) => ({ code, sub: true }))]);
}

/** The code a name from a model's answer means, if any (a subcode by its own name or with its main code). */
export function matchCode(name: string, codes: Code[]): Code | null {
  const explicitNew = /^\s*(?:nieuw|new)\s*[:\-–]\s*/i.test(name);
  const key = normalizeName(name);
  if (!key) return null;
  const keys = codes.map((c) => ({ c, label: normalizeName(codeLabel(c, codes)), own: normalizeName(c.name) }));
  const byLabel = keys.find((k) => k.label === key);
  if (byLabel) return byLabel.c;
  const byName = keys.filter((k) => k.own === key);
  if (byName.length === 1) return byName[0].c;
  // Never collapse an explicit "NEW: ..." proposal or a hierarchical "Parent / Child" name onto
  // an unrelated prefix match (e.g. "NEW: Emoties / Schaamte" must stay a new subcode, not "Emoties").
  if (explicitNew || /\//.test(name)) return null;
  // "Emotionele last (EMO)" or "Emotionele": one code that the name starts with, or the reverse.
  const near = keys.filter(({ label: k }) => k && (key.startsWith(`${k} `) || k.startsWith(`${key} `)));
  return near.length === 1 ? near[0].c : null;
}

/** A name as a model wrote it, tidied up for a new code: no "NIEUW:", no shouting. */
export function tidyName(name: string): string {
  let n = name.replace(/^\s*(?:nieuw|new)\s*[:\-–]\s*/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  if (n.length > 3 && n === n.toUpperCase()) n = n.charAt(0) + n.slice(1).toLowerCase();
  return n.slice(0, 80);
}

export function newCode(name: string, codes: Code[]): Code {
  return { id: crypto.randomUUID(), name: name.trim(), description: "", color: nextColor(codes), memo: "" };
}

// ------------------------------------------------------------------ fragments

/** A numbered piece of the transcript in a package: a turn, or part of a long one. */
export interface Fragment extends RoundFragment {
  text: string;
}

/** Turns longer than this are cut at a sentence end. */
const LONG_TURN = 90;
/** Aim of a piece of a long turn, in words. */
const PIECE = 60;
/** Cut a long turn even without a sentence end after this many words. */
const HARD_CUT = 130;

/**
 * The transcript as numbered fragments: one per turn, long turns cut at sentence ends into
 * pieces of about 60 words, so a code lands on the passage it is about.
 */
export function buildFragments(t: Transcript): Fragment[] {
  const out: Fragment[] = [];
  for (const p of t.paragraphs) {
    for (const piece of pieces(p)) {
      const timed = piece.filter((it) => it.k !== "n" || it.s !== undefined) as (Paragraph["items"][number] & { s?: number; e?: number })[];
      const text = piece
        .map((it) => itemText(it, t))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (!text) continue;
      const s = timed.find((it) => it.s !== undefined)?.s ?? p.start;
      const last = [...timed].reverse().find((it) => it.s !== undefined);
      const e = last ? (last.e ?? last.s ?? p.end) : p.end;
      out.push({ n: out.length + 1, s, e: Math.max(e, s), speaker: p.speaker, text });
    }
  }
  return out;
}

function pieces(p: Paragraph): Paragraph["items"][] {
  const words = p.items.filter((it) => it.k === "w").length;
  if (words <= LONG_TURN) return [p.items];
  const out: Paragraph["items"][] = [];
  let current: Paragraph["items"] = [];
  let count = 0;
  let left = words;
  for (const it of p.items) {
    current.push(it);
    if (it.k !== "w") continue;
    count++;
    left--;
    const sentenceEnd = /[.?!…]["”’)]*$/.test(it.t);
    if (left >= 15 && ((count >= PIECE && sentenceEnd) || count >= HARD_CUT)) {
      out.push(current);
      current = [];
      count = 0;
    }
  }
  if (current.length) out.push(current);
  return out;
}

/**
 * The fragments in parts of about `minutes` each (first and last fragment number), or one part
 * when `minutes` is null. A short last part joins the one before.
 */
export function splitParts(fragments: Fragment[], minutes: number | null): [number, number][] {
  if (fragments.length === 0) return [];
  if (!minutes) return [[fragments[0].n, fragments[fragments.length - 1].n]];
  const limit = minutes * 60;
  const parts: [number, number][] = [];
  let start = fragments[0];
  let prev = fragments[0];
  for (const f of fragments.slice(1)) {
    if (f.s - start.s >= limit) {
      parts.push([start.n, prev.n]);
      start = f;
    }
    prev = f;
  }
  parts.push([start.n, prev.n]);
  if (parts.length > 1) {
    const [from] = parts[parts.length - 1];
    const lastStart = fragments.find((f) => f.n === from)!.s;
    if (prev.e - lastStart < limit / 4) {
      parts.pop();
      parts[parts.length - 1][1] = prev.n;
    }
  }
  return parts;
}

/** "F007": numbers as wide as the highest one (at least two digits), so they sort. */
export function fragmentLabel(n: number, total: number): string {
  return `F${String(n).padStart(Math.max(2, String(total).length), "0")}`;
}

// ------------------------------------------------------------------ the package

export interface PackageOptions {
  lang: Language;
  codes: Code[];
  /** Names of the speakers whose words are coded, and of the others (as in the package). */
  coded: string[];
  others: string[];
  /** The research question or other context, in the researcher's words. */
  context: string;
  /** How many parts the transcript is sent in. */
  parts: number;
}

const P = {
  nl: {
    intro:
      "Je helpt bij een kwalitatieve analyse van een onderzoeksinterview. Je krijgt een gepseudonimiseerd transcript. Elk fragment begint met een nummer, zoals F012.",
    context: "Over het onderzoek:",
    task: (coded: string, others: string) =>
      `Taak: ken codes uit het codeboek hieronder toe aan de uitspraken van ${coded}.${others ? ` Codeer geen uitspraken van ${others}.` : ""}`,
    open: (coded: string, others: string) =>
      `Taak: stel codes voor bij de uitspraken van ${coded} (open coderen).${others ? ` Codeer geen uitspraken van ${others}.` : ""} Gebruik korte, beschrijvende codenamen van één tot vier woorden, gebruik dezelfde naam voor hetzelfde idee, en hoogstens 12 verschillende codes.`,
    parts: (n: number) => `Het transcript komt in ${n} delen. Codeer elk deel zodra je het krijgt, met dezelfde regels, en gebruik dezelfde codenamen.`,
    codebook: "Codeboek:",
    noDescription: "(geen beschrijving)",
    rules: "Regels:",
    r1: "Gebruik alleen fragmentnummers die in het transcript staan. Citeer of herschrijf geen tekst uit het transcript.",
    r2: "Een fragment mag meer dan één code krijgen: schrijf dan één regel per code.",
    r3: "Sla fragmenten zonder passende code over.",
    r4: "Past iets belangrijks bij geen enkele code, schrijf dan NIEUW: gevolgd door een voorstel voor de codenaam (hoogstens 3 keer per deel).",
    r5: "Antwoord met één codeblok en niets anders. Elke regel heeft precies deze vorm:",
    example: (code: string) => `F012 | ${code} | reden in hoogstens 12 woorden`,
    exampleOpen: "codenaam",
    r6: "Sluit af met de regel: EINDE",
    and: "en",
    header: "Transcript (gepseudonimiseerd)",
    part: (i: number, n: number, a: string, b: string, from: string, to: string) =>
      `Deel ${i} van ${n}: fragmenten ${a} tot en met ${b} (${from} tot ${to})`,
    whole: (a: string, b: string) => `Fragmenten ${a} tot en met ${b}`,
    divider: (i: number, n: number) => (n > 1 ? `--- TRANSCRIPT, DEEL ${i} VAN ${n} ---` : "--- TRANSCRIPT ---"),
  },
  en: {
    intro:
      "You are helping with a qualitative analysis of a research interview. You get a pseudonymised transcript. Each fragment starts with a number, such as F012.",
    context: "About the research:",
    task: (coded: string, others: string) =>
      `Task: assign codes from the codebook below to what ${coded} says.${others ? ` Do not code what ${others} says.` : ""}`,
    open: (coded: string, others: string) =>
      `Task: propose codes for what ${coded} says (open coding).${others ? ` Do not code what ${others} says.` : ""} Use short, descriptive code names of one to four words, use the same name for the same idea, and at most 12 different codes.`,
    parts: (n: number) => `The transcript comes in ${n} parts. Code each part as soon as you get it, with the same rules and the same code names.`,
    codebook: "Codebook:",
    noDescription: "(no description)",
    rules: "Rules:",
    r1: "Only use fragment numbers that are in the transcript. Do not quote or rewrite text from the transcript.",
    r2: "A fragment may get more than one code: then write one line per code.",
    r3: "Skip fragments that no code fits.",
    r4: "If something important fits no code, write NEW: followed by a proposed code name (at most 3 times per part).",
    r5: "Answer with one code block and nothing else. Every line has exactly this form:",
    example: (code: string) => `F012 | ${code} | reason in at most 12 words`,
    exampleOpen: "code name",
    r6: "End with the line: END",
    and: "and",
    header: "Transcript (pseudonymised)",
    part: (i: number, n: number, a: string, b: string, from: string, to: string) => `Part ${i} of ${n}: fragments ${a} to ${b} (${from} to ${to})`,
    whole: (a: string, b: string) => `Fragments ${a} to ${b}`,
    divider: (i: number, n: number) => (n > 1 ? `--- TRANSCRIPT, PART ${i} OF ${n} ---` : "--- TRANSCRIPT ---"),
  },
};

function list(names: string[], and: string): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`;
}

/** A code name as it can stand in a line of the answer (no "|", one line). */
function safe(s: string): string {
  return s.replace(/[|\r\n]+/g, " / ").replace(/\s+/g, " ").trim();
}

/** The instructions for the model: the task, the codebook (or open coding) and the answer format. */
export function buildPrompt(o: PackageOptions): string {
  const L = P[o.lang];
  const coded = list(o.coded, L.and);
  const others = list(o.others, L.and);
  const lines = [L.intro, ""];
  if (o.context.trim()) lines.push(`${L.context} ${o.context.trim().replace(/\s+/g, " ")}`, "");
  if (o.codes.length > 0) {
    lines.push(L.task(coded, others));
    if (o.parts > 1) lines.push(L.parts(o.parts));
    lines.push("", L.codebook);
    // Subcodes with their main code in front, so the model can tell them apart.
    for (const { code } of codeTree(o.codes)) lines.push(`${safe(codeLabel(code, o.codes))} – ${code.description.trim().replace(/\s+/g, " ") || L.noDescription}`);
    lines.push("", L.rules, `1. ${L.r1}`, `2. ${L.r2}`, `3. ${L.r3}`, `4. ${L.r4}`, `5. ${L.r5}`, L.example(safe(codeLabel(codeTree(o.codes)[0].code, o.codes))), `6. ${L.r6}`);
  } else {
    lines.push(L.open(coded, others));
    if (o.parts > 1) lines.push(L.parts(o.parts));
    lines.push("", L.rules, `1. ${L.r1}`, `2. ${L.r2}`, `3. ${L.r3}`, `4. ${L.r5}`, L.example(L.exampleOpen), `5. ${L.r6}`);
  }
  return lines.join("\n");
}

/** One part of the transcript as text: a header, then one line per fragment. */
export function partText(
  fragments: Fragment[],
  part: [number, number],
  index: number,
  count: number,
  names: (speaker: string) => string,
  lang: Language,
): string {
  const L = P[lang];
  const total = fragments.length ? fragments[fragments.length - 1].n : 0;
  const inPart = fragments.filter((f) => f.n >= part[0] && f.n <= part[1]);
  const a = fragmentLabel(part[0], total);
  const b = fragmentLabel(part[1], total);
  const head =
    count > 1 && inPart.length
      ? L.part(index + 1, count, a, b, formatClock(inPart[0].s), formatClock(inPart[inPart.length - 1].e))
      : L.whole(a, b);
  const lines = [L.header, head, ""];
  for (const f of inPart) lines.push(`${fragmentLabel(f.n, total)} [${formatClock(f.s)}] ${names(f.speaker)}: ${f.text}`);
  return lines.join("\n") + "\n";
}

/** Prompt and part together, to paste as one message. */
export function pasteText(prompt: string, part: string, index: number, count: number, lang: Language): string {
  return `${prompt}\n\n${P[lang].divider(index + 1, count)}\n${part}`;
}

/** Speaker names in a package: the pseudonymised names, or the id if a name is missing. */
export function packageNames(t: Transcript): (id: string) => string {
  return (id) => speakerName(t, id) || id;
}

/** The round to remember for these fragments: the last one if it has the same fragments. */
export function roundFor(fragments: Fragment[], parts: [number, number][], speakers: string[], rounds: Round[]): { round: Round; isNew: boolean } {
  const last = rounds[rounds.length - 1];
  const same =
    last &&
    last.fragments.length === fragments.length &&
    last.fragments.every((f, i) => f.n === fragments[i].n && Math.abs(f.s - fragments[i].s) < 0.01 && Math.abs(f.e - fragments[i].e) < 0.01) &&
    JSON.stringify(last.parts) === JSON.stringify(parts) &&
    JSON.stringify([...last.speakers].sort()) === JSON.stringify([...speakers].sort());
  if (same) return { round: last, isNew: false };
  return {
    round: {
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      fragments: fragments.map(({ n, s, e, speaker }) => ({ n, s, e, speaker })),
      parts,
      speakers,
    },
    isNew: true,
  };
}

/** Rounds kept per interview. */
export const KEEP_ROUNDS = 3;

// ------------------------------------------------------------------ reading the answer back

export interface AnswerLine {
  n: number;
  code: string;
  reason: string;
  /** The line as it was pasted. */
  raw: string;
}

/** Lines that hold no answer: code fences, END, table rules and headers, empty lines. */
function ignorable(s: string): boolean {
  if (!s) return true;
  if (/^`{3,}/.test(s)) return true;
  if (/^(?:einde|end)\.?$/i.test(s)) return true;
  if (/^\|?[\s:|-]+\|?$/.test(s) && s.includes("-")) return true;
  return false;
}

/** Every "F12", "F12, F13" and "F12–F14" in a field. */
function fragmentNumbers(field: string): number[] {
  const out: number[] = [];
  const re = /F\s*0*(\d{1,4})(?:\s*(?:-|–|—|t\/m|to|tot)\s*F?\s*0*(\d{1,4}))?/gi;
  for (const m of field.matchAll(re)) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (b >= a && b - a <= 30) for (let n = a; n <= b; n++) out.push(n);
    else out.push(a);
  }
  return out;
}

/**
 * The model's answer as lines of fragment, code and reason. Lenient: a markdown table, bullets,
 * semicolons or tabs instead of bars, several fragments in one line and text around the code
 * block are all read; what cannot be read is returned apart.
 */
export function parseAnswer(text: string): { lines: AnswerLine[]; unread: string[]; ended: boolean } {
  const lines: AnswerLine[] = [];
  const unread: string[] = [];
  let ended = false;
  for (const rawLine of text.split(/\r?\n/)) {
    let s = rawLine.trim();
    if (/^(?:einde|end)\.?$/i.test(s)) ended = true;
    if (ignorable(s)) continue;
    s = s
      .replace(/^(?:[-*•]|\d+[.)])\s+/, "")
      .replace(/^\|\s*/, "")
      .replace(/\s*\|$/, "")
      .replace(/\*\*/g, "");
    let fields: string[];
    if (s.includes("|")) fields = s.split("|");
    else if (s.includes(";")) fields = s.split(";");
    else if (s.includes("\t")) fields = s.split("\t");
    else fields = s.split(/\s+[–—-]\s+|:\s+/);
    fields = fields.map((f) => f.trim());
    const numbers = fields.length >= 2 ? fragmentNumbers(fields[0]) : [];
    // The fragment field holds nothing but numbers (a header such as "Fragment | Code" does not).
    const onlyNumbers = fields.length >= 2 && fields[0].replace(/F\s*\d+|[\s,;&+\-–—]|t\/m|to|tot|en|and/gi, "") === "";
    if (numbers.length === 0 || !onlyNumbers || !fields[1]) {
      unread.push(rawLine.trim());
      continue;
    }
    const code = fields[1].replace(/^["'`]+|["'`]+$/g, "").trim();
    const reason = fields.slice(2).join(" | ").trim();
    for (const n of numbers) lines.push({ n, code, reason, raw: rawLine.trim() });
  }
  return { lines, unread, ended };
}

export type ProblemKind = "unread" | "unknownFragment" | "notCoded";

export interface Problem {
  kind: ProblemKind;
  line: string;
}

export interface ReadAnswer {
  /** New proposals: the codes for fragments that are not proposed or coded yet. */
  proposals: Proposal[];
  /** Lines left out, and why. */
  problems: Problem[];
  /** Lines that repeat a proposal or a coding already there. */
  known: number;
  /** Per part of the round: whether the answer covers it. */
  covered: boolean[];
  /** Names of new codes proposed, with how many fragments each. */
  newCodes: { name: string; count: number }[];
  /** Whether the answer ended with END, as asked (else it may have been cut off). */
  ended: boolean;
}

/** Whether two time spans overlap by more than a moment. */
function overlaps(a: { s: number; e: number }, b: { s: number; e: number }): boolean {
  return Math.min(a.e, b.e) - Math.max(a.s, b.s) > 0.05;
}

/**
 * The answer checked against the round it belongs to: fragments that exist and belong to a
 * speaker that was to be coded, with each code matched to the codebook (or a new code).
 */
export function readAnswer(text: string, round: Round, codes: Code[], existing: { codings: Coding[]; proposals: Proposal[] }): ReadAnswer {
  const parsed = parseAnswer(text);
  const byN = new Map(round.fragments.map((f) => [f.n, f]));
  const problems: Problem[] = parsed.unread.map((line) => ({ kind: "unread" as const, line }));
  const proposals: Proposal[] = [];
  const seen = new Set<string>();
  const covered = round.parts.map(() => false);
  let known = 0;
  for (const l of parsed.lines) {
    const f = byN.get(l.n);
    if (!f) {
      problems.push({ kind: "unknownFragment", line: l.raw });
      continue;
    }
    round.parts.forEach(([a, b], i) => {
      if (l.n >= a && l.n <= b) covered[i] = true;
    });
    if (round.speakers.length > 0 && !round.speakers.includes(f.speaker)) {
      problems.push({ kind: "notCoded", line: l.raw });
      continue;
    }
    const code = matchCode(l.code, codes);
    const newName = code ? "" : tidyName(l.code);
    if (!code && !newName) {
      problems.push({ kind: "unread", line: l.raw });
      continue;
    }
    const key = `${l.n}|${code?.id ?? normalizeName(newName)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const already =
      existing.proposals.some((p) => p.round === round.id && p.n === l.n && (code ? p.code === code.id : normalizeName(p.newCode ?? "") === normalizeName(newName))) ||
      (code !== null && existing.codings.some((c) => c.code === code.id && overlaps(c, f)));
    if (already) {
      known++;
      continue;
    }
    proposals.push({
      id: crypto.randomUUID(),
      round: round.id,
      n: l.n,
      code: code?.id ?? "",
      ...(code ? {} : { newCode: newName }),
      reason: l.reason.slice(0, 300),
      s: f.s,
      e: f.e,
      speaker: f.speaker,
    });
  }
  const counts = new Map<string, { name: string; count: number }>();
  for (const p of proposals) {
    if (!p.newCode) continue;
    const k = normalizeName(p.newCode);
    const entry = counts.get(k) ?? { name: p.newCode, count: 0 };
    entry.count++;
    counts.set(k, entry);
  }
  return { proposals, problems, known, covered, newCodes: [...counts.values()].sort((a, b) => b.count - a.count), ended: parsed.ended };
}

/**
 * Accept proposals: each becomes a coding, and a proposed new code becomes a code first (one
 * per name; "Main / Sub" becomes a subcode when Main already exists as a main code). Returns
 * the codebook and codings after it, and the proposals still waiting.
 */
export function acceptProposals(
  ids: Set<string>,
  state: { codes: Code[]; codings: Coding[]; proposals: Proposal[] },
  coder?: string,
): { codes: Code[]; codings: Coding[]; proposals: Proposal[] } {
  const codes = [...state.codes];
  const codings = [...state.codings];
  const waiting: Proposal[] = [];
  const selfCoder = coder?.trim() || undefined;
  // A new code keeps the colour its proposals were shown in.
  const preview = proposalColors(state.codes, state.proposals);
  const resolveOrCreate = (raw: string): string => {
    const exact = codes.find((c) => normalizeName(codeLabel(c, codes)) === normalizeName(raw));
    if (exact) return exact.id;
    const parts = raw
      .split(/\s*\/\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 2) {
      const parent = codes.find((c) => !c.parent && normalizeName(c.name) === normalizeName(parts[0]));
      if (parent) {
        const sub = codes.find((c) => c.parent === parent.id && normalizeName(c.name) === normalizeName(parts[1]));
        if (sub) return sub.id;
        const made = { ...newCode(parts[1], codes), parent: parent.id };
        made.color = preview.get(normalizeName(raw)) ?? made.color;
        codes.push(made);
        return made.id;
      }
    }
    const existingMain = codes.find((c) => !c.parent && normalizeName(c.name) === normalizeName(raw));
    if (existingMain) return existingMain.id;
    const made = newCode(raw, codes);
    made.color = preview.get(normalizeName(raw)) ?? made.color;
    codes.push(made);
    return made.id;
  };
  for (const p of state.proposals) {
    if (!ids.has(p.id)) {
      waiting.push(p);
      continue;
    }
    let codeId = p.code;
    if (!codeId && p.newCode) codeId = resolveOrCreate(p.newCode);
    if (!codes.some((c) => c.id === codeId)) continue;
    // Scope overlap deduplication to the accepting coder so a colleague's coding does not block acceptance.
    if (codings.some((c) => c.code === codeId && (c.coder || undefined) === selfCoder && overlaps(c, p))) continue;
    codings.push({
      id: crypto.randomUUID(),
      code: codeId,
      s: p.s,
      e: p.e,
      speaker: p.speaker,
      memo: p.reason,
      createdAt: Date.now(),
      origin: "model",
      ...(selfCoder ? { coder: selfCoder } : {}),
    });
  }
  codings.sort((a, b) => a.s - b.s);
  // Proposals for a new code that now exists point at that code from here on.
  const pending = waiting.map((p) => {
    if (p.code || !p.newCode) return p;
    const norm = normalizeName(p.newCode);
    const made = codes.find((c) => normalizeName(codeLabel(c, codes)) === norm || (!c.parent && normalizeName(c.name) === norm));
    return made ? { ...p, code: made.id, newCode: undefined } : p;
  });
  return { codes, codings, proposals: pending };
}

// ------------------------------------------------------------------ passages

/** The words spoken between `s` and `e` (a word counts when its middle is inside). */
export function passageText(t: Pick<Transcript, "paragraphs" | "speakers" | "language" | "tagLanguage">, s: number, e: number): string {
  const out: string[] = [];
  for (const p of t.paragraphs) {
    if (p.end < s - 1 || p.start > e + 1) continue;
    for (const it of p.items) {
      if (it.k !== "w" && it.k !== "b") continue;
      const mid = (it.s + it.e) / 2;
      if (mid >= s - 0.01 && mid <= e + 0.01) out.push(itemText(it, t));
    }
  }
  return out.join(" ").replace(/\s+/g, " ").trim();
}

/** How many codings each code has. */
export function codingCounts(codings: Coding[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of codings) m.set(c.code, (m.get(c.code) ?? 0) + 1);
  return m;
}

/**
 * An interview's own codes taken into its study's codebook (an interview coded before it was
 * added to a study): codes with the same name (under the same main code) become one, subcode
 * parent references are remapped, and codings follow.
 */
export function adoptCodes(own: Code[], study: Code[], codings: Coding[], proposals: Proposal[]): { codes: Code[]; codings: Coding[]; proposals: Proposal[]; changed: boolean } {
  if (own.length === 0) return { codes: study, codings, proposals, changed: false };
  const codes = [...study];
  const map = new Map<string, string>();
  const ordered = [...own.filter((c) => !c.parent), ...own.filter((c) => c.parent)];
  for (const c of ordered) {
    const parent = c.parent ? (map.get(c.parent) ?? (codes.some((x) => x.id === c.parent) ? c.parent : undefined)) : undefined;
    const same = codes.find((x) => normalizeName(x.name) === normalizeName(c.name) && (x.parent || undefined) === parent);
    if (same) map.set(c.id, same.id);
    else {
      codes.push({
        ...c,
        ...(parent ? { parent } : { parent: undefined }),
        color: codes.some((x) => x.color === c.color) ? nextColor(codes) : c.color,
      });
      map.set(c.id, c.id);
    }
  }
  return {
    codes,
    codings: codings.map((x) => ({ ...x, code: map.get(x.code) ?? x.code })),
    proposals: proposals.map((p) => (p.code ? { ...p, code: map.get(p.code) ?? p.code } : p)),
    changed: true,
  };
}

// ------------------------------------------------------------------ the study overview

/** A coded passage in the study overview and its CSV. */
export interface CodedRow {
  projectId: string;
  /** Id of the code. */
  code: string;
  participant: string;
  interview: string;
  /** Interview date as YYYY-MM-DD. */
  date: string;
  /** Transcript time of the passage. */
  s: number;
  /** The time as shown (on the recording's clock). */
  time: string;
  speaker: string;
  text: string;
  memo: string;
}

const CSV_HEAD: Record<Language, string[]> = {
  nl: ["Code", "Deelnemer", "Interview", "Datum", "Tijd", "Spreker", "Fragment", "Memo"],
  en: ["Code", "Participant", "Interview", "Date", "Time", "Speaker", "Passage", "Memo"],
};

/** Every coded passage, in codebook order (a subcode with its main code in front). */
export function codedRowsCsv(rows: CodedRow[], codes: Code[], lang: Language): string {
  const name = new Map(codes.map((c) => [c.id, codeLabel(c, codes)]));
  return formatCsv([CSV_HEAD[lang], ...rows.map((r) => [name.get(r.code) ?? "", r.participant, r.interview, r.date, r.time, r.speaker, r.text, r.memo])], lang);
}

/** How often each code (row) is used in each column (the interviews in it: one, or a group), and in all. */
export function codeMatrix(rows: CodedRow[], codes: Code[], columns: string[][]): { counts: number[][]; totals: number[] } {
  const codeIdx = new Map(codes.map((c, i) => [c.id, i]));
  const colsByProject = new Map<string, number[]>();
  columns.forEach((col, j) => {
    for (const pid of col) {
      let list = colsByProject.get(pid);
      if (!list) {
        list = [];
        colsByProject.set(pid, list);
      }
      list.push(j);
    }
  });
  const counts = codes.map(() => new Array<number>(columns.length).fill(0));
  for (const r of rows) {
    const i = codeIdx.get(r.code);
    if (i === undefined) continue;
    const cols = colsByProject.get(r.projectId);
    if (!cols) continue;
    for (const j of cols) counts[i][j]++;
  }
  return { counts, totals: counts.map((r) => r.reduce((a, b) => a + b, 0)) };
}

export function matrixCsv(codes: Code[], labels: string[], matrix: { counts: number[][]; totals: number[] }, total: string, lang: Language): string {
  return formatCsv([["Code", ...labels, total], ...codes.map((c, i) => [codeLabel(c, codes), ...matrix.counts[i].map(String), String(matrix.totals[i])])], lang);
}
