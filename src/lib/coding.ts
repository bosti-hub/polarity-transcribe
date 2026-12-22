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

import type { AnonymizeRule, Code, CodebookEvent, Coding, Language, ModelLogEntry, Paragraph, Proposal, Round, RoundFragment, Transcript, CodingScope } from "./types";
import { anonymizePieces } from "./anonymize";
import { formatCsv } from "./csv";
import { csvClock, formatClock, itemText, speakerName } from "./transcript";

// ------------------------------------------------------------------ codebook

/**
 * Code colours. A main code gets one of ten colour families, spread evenly round the colour
 * wheel in OKLCH (a colour space that follows the eye, so no family looks brighter or louder
 * than another); a subcode stays in its main code's family, shifted in hue and in lightness so
 * subcodes still differ when drawn as a light tint behind text.
 */

/** The families' hues in OKLCH degrees, in palette order (blue, teal, orange, pink, green, …). */
const FAMILY_HUES = [255, 182, 58, 355, 142, 292, 25, 218, 95, 324];
/** Lightness and chroma of a main code: readable as text on light and dark backgrounds. */
const MAIN_L = 0.55;
const MAIN_C = 0.16;
/**
 * The variants of a family for subcodes: a hue shift (degrees) and a lightness change. Variant 0
 * is the main code itself. Shifts stay well inside the 36 degrees between families, so a subcode does not look like the next family.
 */
const SHADES: { dh: number; dl: number }[] = [
  { dh: 0, dl: 0 },
  { dh: 14, dl: 0.07 },
  { dh: -14, dl: -0.07 },
  { dh: 8, dl: -0.13 },
  { dh: -8, dl: 0.12 },
  { dh: 20, dl: -0.03 },
  { dh: -20, dl: 0.03 },
];

/** "#RRGGBB" for an OKLCH colour, with the chroma lowered until it fits in sRGB. */
function oklchHex(l: number, c: number, h: number): string {
  const rad = (h * Math.PI) / 180;
  for (let chroma = c; chroma >= 0; chroma -= 0.005) {
    const a = chroma * Math.cos(rad);
    const b = chroma * Math.sin(rad);
    const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [
      4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
      -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
      -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
    ];
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005) || chroma < 0.005) {
      return `#${rgb
        .map((v) => {
          const x = Math.min(1, Math.max(0, v));
          const g = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
          return Math.round(g * 255)
            .toString(16)
            .padStart(2, "0");
        })
        .join("")}`.toUpperCase();
    }
  }
  return "#808080";
}

/** The main code colours (the colour picker shows these). */
export const CODE_COLORS = FAMILY_HUES.map((h) => oklchHex(MAIN_L, MAIN_C, h));

/**
 * A code's colour number holds its family (an index into CODE_COLORS) and its variant:
 * `family + CODE_COLORS.length * variant`. Older codes have only a family (variant 0).
 */
export function hueOf(color: number): number {
  return color % CODE_COLORS.length;
}
function shadeOf(color: number): number {
  return Math.floor(color / CODE_COLORS.length) % SHADES.length;
}
function colorNumber(hue: number, shade: number): number {
  return hue + CODE_COLORS.length * shade;
}

const colorCache = new Map<number, string>();
export function codeColor(code: Pick<Code, "color"> | undefined): string {
  const color = code?.color ?? 0;
  const key = colorNumber(hueOf(color), shadeOf(color));
  let hex = colorCache.get(key);
  if (!hex) {
    const { dh, dl } = SHADES[shadeOf(color)];
    hex = dh || dl ? oklchHex(MAIN_L + dl, MAIN_C, (FAMILY_HUES[hueOf(color)] + dh + 360) % 360) : CODE_COLORS[hueOf(color)];
    colorCache.set(key, hex);
  }
  return hex;
}

const hueDistance = (a: number, b: number) => {
  const d = Math.abs(FAMILY_HUES[a] - FAMILY_HUES[b]);
  return Math.min(d, 360 - d);
};

/**
 * The colour for a new main code: a hue no main code has yet (or the one used least), and of
 * those the one furthest from the hues already in use, so main codes look as different as
 * possible until the palette runs out; then the hues repeat.
 */
export function nextColor(codes: Code[]): number {
  const mains = codes.filter((c) => !c.parent);
  const used = CODE_COLORS.map((_, i) => mains.filter((c) => hueOf(c.color) === i).length);
  const least = Math.min(...used);
  const candidates = used.map((n, i) => (n === least ? i : -1)).filter((i) => i >= 0);
  // Stay away from the hues used more often than the candidates; when every hue is used as often,
  // from the hue of the last main code made.
  let taken = used.map((n, i) => (n > least ? i : -1)).filter((i) => i >= 0);
  if (taken.length === 0 && mains.length > 0) taken = [hueOf(mains[mains.length - 1].color)];
  if (taken.length === 0) return colorNumber(candidates[0], 0);
  let best = candidates[0];
  let bestScore = -1;
  for (const c of candidates) {
    const score = Math.min(...taken.map((t) => hueDistance(c, t)));
    if (score > bestScore) [best, bestScore] = [c, score];
  }
  return colorNumber(best, 0);
}

/** The colour for a subcode of `parent`: its hue, in the shade its other subcodes use least. */
export function subColor(parent: Pick<Code, "id" | "color">, codes: Code[], self?: string): number {
  const hue = hueOf(parent.color);
  const siblings = codes.filter((c) => c.parent === parent.id && c.id !== self);
  const used = SHADES.map((_, i) => (i === 0 ? Infinity : siblings.filter((c) => hueOf(c.color) === hue && shadeOf(c.color) === i).length));
  return colorNumber(hue, used.indexOf(Math.min(...used)));
}

/**
 * A changed code put back in the codebook, with the colours that follow from it: a code moved
 * under a main code takes that code's hue, a subcode made a main code gets a hue of its own,
 * and the subcodes of a main code whose colour changed follow it (keeping their shades).
 */
export function updateCode(codes: Code[], next: Code): Code[] {
  const prev = codes.find((c) => c.id === next.id);
  let code = next;
  if (prev && (prev.parent || undefined) !== (next.parent || undefined)) {
    const others = codes.filter((c) => c.id !== next.id);
    const parent = next.parent ? codes.find((c) => c.id === next.parent) : undefined;
    code = { ...next, color: parent ? subColor(parent, others) : nextColor(others) };
  }
  const hueChanged = prev && !code.parent && hueOf(prev.color) !== hueOf(code.color);
  return codes.map((c) => {
    if (c.id === code.id) return code;
    if (hueChanged && c.parent === code.id) return { ...c, color: colorNumber(hueOf(code.color), shadeOf(c.color) || 1) };
    return c;
  });
}

/**
 * The codebook with every subcode in its main code's hue (codes made before colours followed the
 * main code). Null when nothing changes.
 */
export function harmonizeColors(codes: Code[]): Code[] | null {
  let out = codes;
  let changed = false;
  for (const c of codes) {
    const parent = c.parent ? out.find((x) => x.id === c.parent) : undefined;
    const wrong = parent ? hueOf(c.color) !== hueOf(parent.color) || shadeOf(c.color) === 0 : shadeOf(c.color) !== 0;
    if (!wrong) continue;
    const color = parent ? subColor(parent, out, c.id) : colorNumber(hueOf(c.color), 0);
    out = out.map((x) => (x.id === c.id ? { ...x, color } : x));
    changed = true;
  }
  return changed ? out : null;
}

/**
 * The colour each new code a model proposed will get when it is accepted, so its proposals can
 * already be shown in that colour. Keyed by the normalised name; assigned in the order the
 * proposals appear in the transcript: a main code the hue furthest from the others, a subcode
 * a shade of its main code's hue.
 */
export function proposalColors(codes: Code[], proposals: Proposal[]): Map<string, number> {
  const out = new Map<string, number>();
  const virtual = [...codes];
  const findMain = (name: string) => virtual.find((c) => !c.parent && normalizeName(c.name) === normalizeName(name));
  const add = (key: string, name: string, parent?: Code, fixed?: number): Code => {
    const color = fixed ?? (parent ? subColor(parent, virtual) : nextColor(virtual));
    const made: Code = { id: `new:${key}`, name, description: "", color, memo: "", ...(parent ? { parent: parent.id } : {}) };
    out.set(key, color);
    virtual.push(made);
    return made;
  };
  const sorted = [...proposals].sort((a, b) => a.s - b.s || a.n - b.n).filter((p) => !p.code && p.newCode);
  // First the colours fixed when the answer was read (so accepting in any order changes nothing),
  // then the others.
  for (const fixedFirst of [true, false]) {
    for (const p of sorted) {
      if ((p.color !== undefined) !== fixedFirst) continue;
      const key = normalizeName(p.newCode ?? "");
      if (!key || out.has(key)) continue;
      // "Main / Sub": a shade of the main code, which is made too when it does not exist yet.
      const { main, sub } = splitName(p.newCode ?? "");
      if (main) {
        const parent = findMain(main) ?? add(normalizeName(main), main, undefined, p.color !== undefined ? colorNumber(hueOf(p.color), 0) : undefined);
        add(key, sub, parent, p.color);
      } else add(key, p.newCode ?? "", undefined, p.color);
    }
  }
  return out;
}

/** New proposals with the colour fixed that each new code they propose will get. */
export function stampColors(codes: Code[], waiting: Proposal[], added: Proposal[]): Proposal[] {
  const colors = proposalColors(codes, [...waiting, ...added]);
  return added.map((p) => (p.code || !p.newCode ? p : { ...p, color: colors.get(normalizeName(p.newCode)) }));
}

/** "Main / Sub" as its two names ("A / B / C" is main "A", sub "B / C"); a plain name has no main. */
export function splitName(raw: string): { main: string; sub: string } {
  const parts = raw
    .split(/\s*\/\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length >= 2 ? { main: parts[0], sub: parts.slice(1).join(" / ") } : { main: "", sub: parts[0] ?? raw.trim() };
}

/** Whether a model marked a proposal as a doubtful fit (its reason starts with "Twijfel:" or "Doubt:"). */
export function isDoubt(reason: string): boolean {
  return /^\s*(twijfel|doubt)\s*:/i.test(reason);
}

/** A reason without the doubt marker in front. */
export function reasonText(reason: string): string {
  return reason.replace(/^\s*(twijfel|doubt)\s*:\s*/i, "");
}

/** "NIEUW:" (or "NEW -") in front of a name in a model's answer; not the start of "Nieuw-Zeeland". */
const NEW_MARK = /^\s*(?:nieuw|new)\s*(?::|[-–—]\s)\s*/i;

/**
 * A name compared loosely: no accents, case, punctuation or "NIEUW:" in front. A plus or minus at
 * the end and a sign in front are kept: "Vertrouwen +" and "Vertrouwen -", or "<18" and ">18",
 * are opposites, not one code.
 */
export function normalizeName(name: string): string {
  const plain = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(NEW_MARK, "");
  const words = plain.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (!words) return "";
  const front = /^[^\p{L}\p{N}+<>≤≥=±]*([+<>≤≥=±]+)/u.exec(plain)?.[1] ?? "";
  const end = /([+\-−–±]+)[^\p{L}\p{N}+\-−–±]*$/u.exec(plain)?.[1].replace(/[−–]/g, "-") ?? "";
  return [front, words, end].filter(Boolean).join(" ");
}

/**
 * Whether a code other than `self` has this name already under the same main code (`parent`;
 * none for a main code), or would have the same label: a main code "Werk / Stress" next to the
 * subcode Stress of Werk. Two codes with one name make a model's answer ambiguous (see matchCode).
 */
export function nameTaken(codes: Code[], name: string, parent?: string, self?: string): boolean {
  const key = normalizeName(name);
  const main = parent ? codes.find((c) => c.id === parent) : undefined;
  const label = normalizeName(main ? `${main.name} / ${name}` : name);
  return codes.some(
    (c) => c.id !== self && (((c.parent || undefined) === (parent || undefined) && normalizeName(c.name) === key) || normalizeName(codeLabel(c, codes)) === label),
  );
}

/**
 * A code added by hand, by name, as a main code or under `parent`. "Main / Sub" makes a subcode,
 * and its main code first when there is none yet (as accepting a model's proposal does), so a
 * main code is never named like another code's label. When a code has this label already, that
 * code is returned with `existing`; null for an empty name or one that is taken otherwise.
 */
export function addByName(codes: Code[], raw: string, parent?: string): { codes: Code[]; code: Code; existing: boolean } | null {
  const clean = raw.trim();
  if (!clean) return null;
  const under = parent ? codes.find((c) => c.id === parent) : undefined;
  const label = normalizeName(under ? `${under.name} / ${clean}` : clean);
  const same = codes.find((c) => normalizeName(codeLabel(c, codes)) === label);
  if (same) return { codes, code: same, existing: true };
  let book = codes;
  let parentId = under?.id;
  let name = clean;
  const parts = clean
    .split(/\s*\/\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!under && parts.length === 2) {
    const main = codes.find((c) => !c.parent && normalizeName(c.name) === normalizeName(parts[0]));
    if (main) {
      parentId = main.id;
      name = parts[1];
    } else if (/\s\/\s/.test(clean)) {
      // "Werk / Stress" with spaces is the app's own way of writing a subcode; "Werk/privé" stays one name.
      const made = newCode(parts[0], codes);
      book = [...codes, made];
      parentId = made.id;
      name = parts[1];
    }
  }
  if (nameTaken(book, name, parentId)) return null;
  const code = newCode(name, book, parentId);
  return { codes: [...book, code], code, existing: false };
}

/**
 * Codes moved under another main code (`to`), or made main codes (`to` empty), in the order given.
 * A main code with subcodes stays (one level of subcodes), and so does a code whose name the new
 * place has already. Returns the codebook, how many moved and the names that were taken.
 */
export function moveCodes(codes: Code[], ids: string[], to: string): { codes: Code[]; moved: number; taken: string[] } {
  let next = codes;
  let moved = 0;
  const taken: string[] = [];
  for (const id of ids) {
    const code = next.find((c) => c.id === id);
    if (!code || id === to || (to && next.some((c) => c.parent === id)) || (code.parent ?? "") === to) continue;
    if (nameTaken(next, code.name, to || undefined, id)) {
      taken.push(code.name);
      continue;
    }
    next = updateCode(next, { ...code, parent: to || undefined });
    moved++;
  }
  return { codes: next, moved, taken };
}

/**
 * The codebook without a code; its subcodes become main codes (in a colour of their own). One
 * whose name a main code has already gets the deleted code's name after it: "Werk (Emoties)".
 */
export function withoutCode(codes: Code[], id: string): Code[] {
  const gone = codes.find((c) => c.id === id)?.name ?? "";
  let out = codes.filter((c) => c.id !== id);
  for (const sub of out.filter((c) => c.parent === id)) {
    let name = sub.name;
    for (let n = 1; nameTaken(out, name, undefined, sub.id); n++) name = n === 1 ? `${sub.name} (${gone})` : `${sub.name} (${gone} ${n})`;
    out = out.map((c) => (c.id === sub.id ? { ...c, name, parent: undefined } : c));
  }
  return harmonizeColors(out) ?? out;
}

/** An interview's codings and waiting proposals without those of deleted codes (deleting a code is study-wide). */
export function withoutCodings(state: { codings: Coding[]; proposals: Proposal[] }, ids: Set<string>): { codings: Coding[]; proposals: Proposal[]; removed: number } {
  const codings = state.codings.filter((c) => !ids.has(c.code));
  const proposals = state.proposals.filter((p) => !ids.has(p.code));
  return { codings, proposals, removed: state.codings.length - codings.length };
}

/**
 * The line under a passage: participant, interview, time, speaker. A part that repeats an earlier
 * one is left out: a speaker named after the participant ("R03") shows once.
 */
export function metaLine(parts: (string | undefined)[]): string {
  return [...new Set(parts.map((p) => p?.trim()).filter(Boolean))].join(" · ");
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
  const explicitNew = NEW_MARK.test(name);
  const key = normalizeName(name);
  if (!key) return null;
  const keys = codes.map((c) => ({ c, label: normalizeName(codeLabel(c, codes)), own: normalizeName(c.name) }));
  // Two codes with one label (made before names were checked, or read in from elsewhere): no
  // guess at which one the model meant.
  const byLabels = keys.filter((k) => k.label === key);
  if (byLabels.length > 1) return null;
  if (byLabels.length === 1) return byLabels[0].c;
  const byName = keys.filter((k) => k.own === key);
  if (byName.length === 1) return byName[0].c;
  if (explicitNew) return null;
  // "Emotionele last (EMO)": the name with a remark in brackets after it. Nothing looser: a name
  // that only starts like a code ("Werk" for "Werkdruk", "Partner gebruik" for "Partner") is a
  // new code the researcher sees as such, not a code it might not mean.
  const plain = normalizeName(name.replace(/\s*[([][^)\]]*[)\]]\s*$/, ""));
  if (!plain || plain === key) return null;
  const plainLabels = keys.filter((k) => k.label === plain);
  if (plainLabels.length > 1) return null;
  const byPlain = plainLabels[0] ?? (keys.filter((k) => k.own === plain).length === 1 ? keys.find((k) => k.own === plain) : undefined);
  return byPlain?.c ?? null;
}

/** A name as a model wrote it, tidied up for a new code: no "NIEUW:", no shouting. */
export function tidyName(name: string): string {
  let n = name
    .replace(NEW_MARK, "")
    .replace(/[_]+/g, " ")
    .replace(/\s*\/\s*/g, " / ")
    .replace(/\s+/g, " ")
    .replace(/^[\s/]+|[\s/]+$/g, "")
    .trim();
  if (n.length > 3 && n === n.toUpperCase()) n = n.charAt(0) + n.slice(1).toLowerCase();
  return n.slice(0, 80);
}

/** A new code; a subcode when `parent` is given (in a shade of its main code's hue). */
export function newCode(name: string, codes: Code[], parent?: string): Code {
  const main = parent ? codes.find((c) => c.id === parent) : undefined;
  const id = crypto.randomUUID();
  const color = main ? subColor(main, codes) : nextColor(codes);
  return { id, name: name.trim(), description: "", color, memo: "", ...(main ? { parent: main.id } : {}) };
}

// ------------------------------------------------------------------ fragments

/** A numbered piece of the transcript in a package: a turn, or part of a long one. */
export interface Fragment extends RoundFragment {
  text: string;
}

/**
 * Turns longer than this are cut. A model can only code whole fragments, so their size is the
 * size of a coded passage: with pieces of 60 words a code for one sentence covered a whole block,
 * and three codes for three sentences all landed on the same block (tested December 2026).
 */
const LONG_TURN = 40;
/** Aim of a piece of a long turn, in words: one to three sentences. */
const PIECE = 25;
/** A long sentence is cut at a comma, semicolon or colon after this many words. */
const CLAUSE_CUT = 40;
/** Cut a long turn even without any of those after this many words. */
const HARD_CUT = 60;
/** Fewer words than this left in the turn stay with the piece before. */
const TAIL = 10;

/**
 * The transcript as numbered fragments: one per turn, long turns cut at sentence ends into
 * pieces of one to three sentences (about 25 words), so a code lands on the passage it is about.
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
    const clauseEnd = /[,;:]["”’)]*$/.test(it.t);
    if (left >= TAIL && ((count >= PIECE && sentenceEnd) || (count >= CLAUSE_CUT && clauseEnd) || count >= HARD_CUT)) {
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
  /** Open coding: ask the model to group its codes under a few main codes ("Main / Sub"). */
  groups?: boolean;
  /** How broadly to code (default "normal"). */
  scope?: CodingScope;
  /** Fill in an interview coded before: only fragments without "[already coded: …]" get codes. */
  fill?: boolean;
  /** The researcher's extra instruction for this round. */
  extra?: string;
  /** Each part carries a reference (see packageTag) that the answer is asked to repeat. */
  tagged?: boolean;
}

/** New code names a model may make per part, by scope. */
/**
 * At most this many new code names per part when coding with a codebook, by scope. Few: the
 * codebook is fixed, and a model that may add many makes near-duplicates of existing codes.
 */
export const NEW_CODES: Record<CodingScope, number> = { focused: 1, normal: 2, broad: 3 };
/** At most this many codes in open coding (without / with main codes), by scope. */
const OPEN_LIMIT: Record<CodingScope, [number, number]> = { focused: [10, 15], normal: [12, 20], broad: [18, 30] };

const P = {
  nl: {
    intro:
      "Je helpt bij een kwalitatieve analyse van een onderzoeksinterview. Je krijgt een gepseudonimiseerd transcript. Elk fragment begint met een nummer, zoals F012.",
    context: "Over het onderzoek:",
    task: (coded: string, others: string) =>
      `Taak: ken codes uit het codeboek hieronder toe aan de uitspraken van ${coded}.${others ? ` Codeer geen uitspraken van ${others}.` : ""} Codeer deductief: geef een code alleen als het fragment past bij de beschrijving.`,
    open: (coded: string, others: string) =>
      `Taak: stel codes voor bij de uitspraken van ${coded} (open, inductief coderen).${others ? ` Codeer geen uitspraken van ${others}.` : ""} Blijf dicht bij wat de deelnemer zegt en interpreteer niet verder dan de tekst. Gebruik korte, beschrijvende codenamen van één tot vier woorden, en dezelfde naam voor hetzelfde idee.`,
    fill: (coded: string, others: string) =>
      `Taak: vul de codering aan van een interview dat al voor een deel gecodeerd is. Ken codes uit het codeboek hieronder toe aan de uitspraken van ${coded}.${others ? ` Codeer geen uitspraken van ${others}.` : ""} Fragmenten die eindigen op [al gecodeerd: …] hebben al een code: ze staan er als context bij, codeer ze niet opnieuw. Veel open fragmenten zetten een antwoord voort dat al een code heeft; past die code, gebruik hem dan ook voor het open fragment.`,
    limit: (n: number) => `Gebruik hoogstens ${n} verschillende codes.`,
    parts: (n: number) => `Het transcript komt in ${n} delen. Codeer elk deel zodra je het krijgt, met dezelfde regels, en gebruik dezelfde codenamen.`,
    extra: (s: string) => `Extra aanwijzing van de onderzoeker voor deze ronde: ${s} (De regels en de vorm van het antwoord hieronder blijven gelden.)`,
    topic: (context: boolean) => (context ? "de onderzoeksvraag" : "het onderwerp van het interview"),
    scope: {
      focused: (topic: string) => `Codeer gericht: alleen wat direct over ${topic} gaat. Sla de rest over, ook als het interessant is.`,
      normal: (topic: string) =>
        `Codeer wat over ${topic} gaat, ruim opgevat, en de duidelijke ervaringen, gevoelens en opvattingen van de deelnemer. Sla alleen over wat daar niet onder valt, zoals vulzinnen, praktische zaken en vragen terug.`,
      broad: () => "Codeer ruim: elk fragment waarin de deelnemer iets inhoudelijks zegt, krijgt een code. Sla alleen vulzinnen, praktische zaken en vragen terug over.",
    },
    precise: "Een fragment krijgt hoogstens twee codes. Geef een tweede code alleen als het fragment echt over twee dingen gaat, en schrijf dan één regel per code.",
    range: "Loopt een idee door over fragmenten die op elkaar volgen, geef dan de hele reeks in één regel, zoals F033-F036.",
    themes:
      "Gaat een fragment over meer thema's, zoals het stoppen én de relatie, geef dan per thema de code die past, elk op een eigen regel (hoogstens drie per fragment). 'Niet voor …' in een beschrijving sluit geen code uit een ander thema uit.",
    rangeSplit: "Loopt een idee door over fragmenten die op elkaar volgen, geef dan de reeks in één regel, zoals F033-F036, maar begin een nieuwe regel zodra er een ander onderwerp bij komt.",
    check: "Loop voor je antwoordt elke code van het codeboek langs: passen er passages bij die je nog miste, neem die dan ook op. Voeg geen code toe die niet past.",
    coded: (names: string) => (names ? `[al gecodeerd: ${names}]` : "[al gecodeerd]"),
    codebook: "Codeboek:",
    noDescription: "(geen beschrijving)",
    rules: "Regels:",
    r1: "Gebruik alleen fragmentnummers die in het transcript staan. Citeer of herschrijf geen tekst uit het transcript.",
    doubt: "Twijfel je of een code past, begin de reden dan met Twijfel:",
    r4: (n: number) =>
      `Het codeboek ligt vast. Bedenk alleen een nieuwe code als een wezenlijk deel van wat de deelnemer zegt bij geen enkele code past, ook niet ruim opgevat. Twijfel je tussen een code uit het codeboek en een nieuwe, kies dan de code uit het codeboek en begin de reden met Twijfel:. Schrijf voor een nieuwe code NIEUW: gevolgd door een voorstel voor de codenaam, of NIEUW: hoofdcode / nieuwe subcode als hij onder een hoofdcode uit het codeboek past. Bedenk hoogstens ${n} nieuwe ${n === 1 ? "codenaam" : "codenamen"} per deel; een nieuwe code mag op meer fragmenten.`,
    groups: (n: number) =>
      `Deel je codes in onder 3 tot 7 hoofdcodes (thema's), met hoogstens ${n} codes in totaal. Schrijf elke code als hoofdcode / subcode, bijvoorbeeld Werkdruk / Tijdgebrek.`,
    r5: "Antwoord met één codeblok en niets anders. Elke regel heeft precies deze vorm:",
    example: (code: string) => `F012 | ${code} | reden in hoogstens 12 woorden`,
    exampleOpen: "codenaam",
    exampleGroups: "hoofdcode / subcode",
    r6: "Sluit af met de regel: EINDE",
    tag: "Zet als eerste regel in het codeblok het kenmerk dat boven het transcript staat, zoals het daar staat (Kenmerk: PT-…).",
    tagLine: (tag: string) => `Kenmerk: ${tag}`,
    and: "en",
    header: "Transcript (gepseudonimiseerd)",
    part: (i: number, n: number, a: string, b: string, from: string, to: string) =>
      `Deel ${i} van ${n}: fragmenten ${a} tot en met ${b} (${from} tot ${to})`,
    whole: (a: string, b: string) => `Fragmenten ${a} tot en met ${b}`,
    divider: (i: number, n: number) => (n > 1 ? `--- TRANSCRIPT, DEEL ${i} VAN ${n} ---` : "--- TRANSCRIPT ---"),
    earlierOpen: (names: string) =>
      `Codes die je in de andere delen al voorstelde: ${names}. Gebruik dezelfde naam voor hetzelfde idee, en bedenk alleen een nieuwe code voor wat daar niet bij past.`,
    earlierNew: (names: string) => `Nieuwe codes die je in de andere delen voorstelde: ${names}. Past een fragment daarbij, schrijf dan NIEUW: met dezelfde naam.`,
  },
  en: {
    intro:
      "You are helping with a qualitative analysis of a research interview. You get a pseudonymised transcript. Each fragment starts with a number, such as F012.",
    context: "About the research:",
    task: (coded: string, others: string) =>
      `Task: assign codes from the codebook below to what ${coded} says.${others ? ` Do not code what ${others} says.` : ""} Code deductively: only give a code when the fragment fits its description.`,
    open: (coded: string, others: string) =>
      `Task: propose codes for what ${coded} says (open, inductive coding).${others ? ` Do not code what ${others} says.` : ""} Stay close to what the participant says and do not interpret beyond the text. Use short, descriptive code names of one to four words, and the same name for the same idea.`,
    fill: (coded: string, others: string) =>
      `Task: fill in the coding of an interview that is partly coded already. Assign codes from the codebook below to what ${coded} says.${others ? ` Do not code what ${others} says.` : ""} Fragments ending in [already coded: …] have a code already: they are there as context, do not code them again. Many open fragments continue an answer that already has a code; if that code fits, use it for the open fragment too.`,
    limit: (n: number) => `Use at most ${n} different codes.`,
    parts: (n: number) => `The transcript comes in ${n} parts. Code each part as soon as you get it, with the same rules and the same code names.`,
    extra: (s: string) => `Extra instruction from the researcher for this round: ${s} (The rules and the form of the answer below still apply.)`,
    topic: (context: boolean) => (context ? "the research question" : "the subject of the interview"),
    scope: {
      focused: (topic: string) => `Code in a focused way: only what is directly about ${topic}. Skip the rest, even when it is interesting.`,
      normal: (topic: string) =>
        `Code what is about ${topic}, taken broadly, and the participant's clear experiences, feelings and views. Only skip what falls outside that, such as filler, practical matters and questions back.`,
      broad: () => "Code broadly: every fragment in which the participant says something of substance gets a code. Only skip filler, practical matters and questions back.",
    },
    precise: "A fragment gets at most two codes. Give a second code only when the fragment really is about two things, and then write one line per code.",
    range: "When an idea runs over fragments that follow each other, give the whole range in one line, such as F033-F036.",
    themes:
      "When a fragment is about more themes, such as stopping and the relationship, give the fitting code of each theme, each on its own line (at most three per fragment). 'Not for …' in a description does not rule out a code of another theme.",
    rangeSplit: "When an idea runs over fragments that follow each other, give the range in one line, such as F033-F036, but start a new line as soon as another subject comes in.",
    check: "Before you answer, go through every code of the codebook: if passages fit it that you missed, include them too. Do not add a code that does not fit.",
    coded: (names: string) => (names ? `[already coded: ${names}]` : "[already coded]"),
    codebook: "Codebook:",
    noDescription: "(no description)",
    rules: "Rules:",
    r1: "Only use fragment numbers that are in the transcript. Do not quote or rewrite text from the transcript.",
    doubt: "If you doubt whether a code fits, start the reason with Doubt:",
    r4: (n: number) =>
      `The codebook is fixed. Only make up a new code when a substantial part of what the participant says fits no code, not even taken broadly. If you hesitate between a code from the codebook and a new one, choose the code from the codebook and start the reason with Doubt:. For a new code write NEW: followed by a proposed code name, or NEW: main code / new subcode when it belongs under a main code of the codebook. Make up at most ${n} new code ${n === 1 ? "name" : "names"} per part; a new code may go on more fragments.`,
    groups: (n: number) =>
      `Group your codes under 3 to 7 main codes (themes), with at most ${n} codes in total. Write each code as main code / subcode, for example Workload / Lack of time.`,
    r5: "Answer with one code block and nothing else. Every line has exactly this form:",
    example: (code: string) => `F012 | ${code} | reason in at most 12 words`,
    exampleOpen: "code name",
    exampleGroups: "main code / subcode",
    r6: "End with the line: END",
    tag: "Put the reference shown above the transcript as the first line of the code block, exactly as it is shown there (Reference: PT-…).",
    tagLine: (tag: string) => `Reference: ${tag}`,
    and: "and",
    header: "Transcript (pseudonymised)",
    part: (i: number, n: number, a: string, b: string, from: string, to: string) => `Part ${i} of ${n}: fragments ${a} to ${b} (${from} to ${to})`,
    whole: (a: string, b: string) => `Fragments ${a} to ${b}`,
    divider: (i: number, n: number) => (n > 1 ? `--- TRANSCRIPT, PART ${i} OF ${n} ---` : "--- TRANSCRIPT ---"),
    earlierOpen: (names: string) =>
      `Codes you already proposed in the other parts: ${names}. Use the same name for the same idea, and only make up a new code for what does not fit them.`,
    earlierNew: (names: string) => `New codes you proposed in the other parts: ${names}. If a fragment fits one of them, write NEW: with the same name.`,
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
  const scope = o.scope ?? "normal";
  const context = o.context.trim();
  const extra = o.extra?.trim().replace(/\s+/g, " ") ?? "";
  const lines = [L.intro, ""];
  if (context) lines.push(`${L.context} ${context.replace(/\s+/g, " ")}`, "");
  if (extra) lines.push(L.extra(extra), "");
  const coding = [L.r1, L.scope[scope](L.topic(!!context)), L.precise, L.range, L.doubt];
  const numbered = (rules: string[]) => rules.map((r, i) => `${i + 1}. ${r}`);
  if (o.codes.length > 0) {
    lines.push(o.fill ? L.fill(coded, others) : L.task(coded, others));
    if (o.parts > 1) lines.push(L.parts(o.parts));
    lines.push("", L.codebook);
    // Subcodes with their main code in front, so the model can tell them apart.
    for (const { code } of codeTree(o.codes)) lines.push(`${safe(codeLabel(code, o.codes))} – ${code.description.trim().replace(/\s+/g, " ") || L.noDescription}`);
    // Coding the whole interview with the codebook: codes of different themes together, shorter
    // ranges and a last pass per code. With one code per passage and long ranges, an interview whose
    // wording is not the one the codebook's descriptions grew from kept half its themes unsaid. A
    // fill-in round keeps the plain rules: there most fragments are coded already.
    const own = o.fill ? coding : [L.r1, L.scope[scope](L.topic(!!context)), L.themes, L.rangeSplit, L.doubt];
    const rules = numbered([...own, L.r4(NEW_CODES[scope]), ...(o.fill ? [] : [L.check]), ...(o.tagged ? [L.tag] : []), L.r5, L.r6]);
    rules.splice(rules.length - 1, 0, L.example(safe(codeLabel(codeTree(o.codes)[0].code, o.codes))));
    lines.push("", L.rules, ...rules);
  } else {
    const [limit, grouped] = OPEN_LIMIT[scope];
    lines.push(L.open(coded, others));
    lines.push(o.groups ? L.groups(grouped) : L.limit(limit));
    if (o.parts > 1) lines.push(L.parts(o.parts));
    const rules = numbered([...coding, ...(o.tagged ? [L.tag] : []), L.r5, L.r6]);
    rules.splice(rules.length - 1, 0, L.example(o.groups ? L.exampleGroups : L.exampleOpen));
    lines.push("", L.rules, ...rules);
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
  /** Fill-in round: what fragments already coded are coded with, as context. */
  marks?: Map<number, string[]>,
  /** The part's reference (see packageTag). */
  tag?: string,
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
  const lines = [L.header, head, ...(tag ? [L.tagLine(tag)] : []), ""];
  for (const f of inPart) {
    const mark = marks?.get(f.n);
    lines.push(`${fragmentLabel(f.n, total)} [${formatClock(f.s)}] ${names(f.speaker)}: ${f.text}${mark ? ` ${L.coded(mark.map(safe).join("; "))}` : ""}`);
  }
  return lines.join("\n") + "\n";
}

/**
 * Prompt and part together, to paste as one message. For a later part, `earlier` holds the new
 * code names the model proposed for the other parts and that wait for a decision, so it keeps
 * using them, also in a new conversation. (Accepted ones are in the codebook already.)
 */
export function pasteText(prompt: string, part: string, index: number, count: number, lang: Language, earlier?: { names: string[]; open: boolean }): string {
  const L = P[lang];
  const names = earlier?.names.map(safe).filter(Boolean) ?? [];
  const note = names.length ? `\n\n${(earlier?.open ? L.earlierOpen : L.earlierNew)(names.join("; "))}` : "";
  return `${prompt}${note}\n\n${L.divider(index + 1, count)}\n${part}`;
}

/**
 * The new code names proposed for the other parts of a round, still waiting for a decision, most
 * used first; names that match a code of the codebook are left out.
 */
export function earlierCodeNames(round: Round, part: number, proposals: Proposal[], codes: Code[]): string[] {
  const [a, b] = round.parts[part] ?? [0, -1];
  const counts = new Map<string, { name: string; count: number }>();
  for (const p of proposals) {
    if (p.round !== round.id || !p.newCode || (p.n >= a && p.n <= b)) continue;
    if (matchCode(p.newCode, codes)) continue;
    const k = normalizeName(p.newCode);
    if (!k) continue;
    const entry = counts.get(k) ?? { name: p.newCode.trim(), count: 0 };
    entry.count++;
    counts.set(k, entry);
  }
  return [...counts.values()]
    .sort((x, y) => y.count - x.count || x.name.localeCompare(y.name))
    .slice(0, 40)
    .map((x) => x.name);
}

/** Per part of a round: whether it has fragments to code (a fill-in round's part may have none). */
export function partsToCode(round: Pick<Round, "parts" | "open">): boolean[] {
  return round.parts.map(([a, b]) => !round.open || round.open.some((n) => n >= a && n <= b));
}

/**
 * The parts of a round that an answer has been read in for (from the log). In a fill-in round, a
 * part without open fragments needs no answer and counts as done.
 */
export function answeredParts(log: ModelLogEntry[], round: Round): Set<number> {
  const out = new Set<number>();
  partsToCode(round).forEach((todo, i) => !todo && out.add(i));
  for (const e of log) {
    if (e.kind !== "answer" || e.round !== round.id) continue;
    for (const i of e.parts ?? (round.parts.length === 1 ? [0] : [])) out.add(i);
  }
  return out;
}

/** The last round if at least one package was shared and not all of its parts are answered yet. */
export function inProgressRound(rounds: Round[], log: ModelLogEntry[]): Round | null {
  const last = rounds[rounds.length - 1];
  if (!last) return null;
  if (answeredParts(log, last).size >= last.parts.length) return null;
  return log.some((e) => e.kind === "package" && e.round === last.id) ? last : null;
}

/** Whether a round was coded openly without a fixed codebook (including early rounds started when the study had no codes yet). */
export function isOpenRound(round: Pick<Round, "fresh" | "complete" | "open">): boolean {
  return Boolean(round.fresh || (!round.complete && !round.open));
}

/**
 * Short FNV-1a fingerprint of what a language-model package actually shares, to know whether the
 * researcher's pseudonymisation confirmation still holds. Open coding does not send the codebook,
 * so newly accepted codes from part 1 must not invalidate the confirmation for part 2.
 */
export function packageFingerprint(
  fragments: { text: string }[],
  speakers: { name: string }[],
  codes: { name: string; description?: string }[],
  openCoding: boolean,
): string {
  const text = [
    ...fragments.map((f) => f.text),
    ...speakers.map((s) => s.name),
    ...(openCoding ? [] : codes.map((c) => `${c.name}\t${c.description ?? ""}`)),
  ].join("\n");
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${text.length}:${(h >>> 0).toString(36)}`;
}

/** Speaker names in a package: the pseudonymised names, or the id if a name is missing. */
export function packageNames(t: Transcript): (id: string) => string {
  return (id) => speakerName(t, id) || id;
}

/** The round to remember for these fragments: the last one if it has the same fragments. */
export function roundFor(
  fragments: Fragment[],
  parts: [number, number][],
  speakers: string[],
  rounds: Round[],
  how: { scope?: CodingScope; open?: number[]; extra?: string; fresh?: boolean; complete?: boolean } = {},
  /**
   * The interview's model log. A last round with every part answered is done: a package after it
   * is a new round, also with the same settings, so coding again is a layer of its own (that step
   * 5 of the codebook card can let replace the older one) and not read into the old round.
   */
  log?: ModelLogEntry[],
): { round: Round; isNew: boolean } {
  const last = rounds[rounds.length - 1];
  const done = !!last && !!log && answeredParts(log, last).size >= last.parts.length;
  const same =
    last &&
    !done &&
    sameFragments(last, fragments, parts, speakers) &&
    last.scope === how.scope &&
    JSON.stringify(last.open ?? null) === JSON.stringify(how.open ?? null) &&
    (last.extra ?? "") === (how.extra?.trim() ?? "") &&
    !!last.fresh === !!how.fresh &&
    !!last.complete === !!how.complete;
  if (same) return { round: last, isNew: false };
  return {
    round: {
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      fragments: fragments.map(({ n, s, e, speaker }) => ({ n, s, e, speaker })),
      parts,
      speakers,
      ...(how.scope ? { scope: how.scope } : {}),
      ...(how.open ? { open: how.open } : {}),
      ...(how.extra?.trim() ? { extra: how.extra.trim() } : {}),
      ...(how.fresh ? { fresh: true } : {}),
      ...(how.complete ? { complete: true } : {}),
    },
    isNew: true,
  };
}

/** Whether a round was made from these fragments, parts and speakers. */
export function sameFragments(round: Round, fragments: Fragment[], parts: [number, number][], speakers: string[]): boolean {
  return (
    round.fragments.length === fragments.length &&
    round.fragments.every((f, i) => f.n === fragments[i].n && Math.abs(f.s - fragments[i].s) < 0.01 && Math.abs(f.e - fragments[i].e) < 0.01) &&
    JSON.stringify(round.parts) === JSON.stringify(parts) &&
    JSON.stringify([...round.speakers].sort()) === JSON.stringify([...speakers].sort())
  );
}

/**
 * For a round that fills in: per fragment of the coded speakers that already has a coding or a
 * waiting proposal (same speaker, overlapping in time), the names of those codes. The fragments
 * of those speakers that are not in it are the open ones.
 */
export function codedMarks(
  fragments: RoundFragment[],
  speakers: string[],
  codes: Code[],
  codings: Pick<Coding, "code" | "s" | "e" | "speaker">[],
  proposals: Pick<Proposal, "code" | "newCode" | "s" | "e" | "speaker">[],
): Map<number, string[]> {
  const out = new Map<number, string[]>();
  const nameOf = (id: string) => {
    const c = codes.find((x) => x.id === id);
    return c ? codeLabel(c, codes) : "";
  };
  for (const f of fragments) {
    if (!speakers.includes(f.speaker)) continue;
    const names = new Set<string>();
    let hit = false;
    for (const c of codings) {
      if (c.speaker !== f.speaker || !overlaps(c, f)) continue;
      hit = true;
      const n = nameOf(c.code);
      if (n) names.add(n);
    }
    for (const p of proposals) {
      if (p.speaker !== f.speaker || !overlaps(p, f)) continue;
      hit = true;
      const n = p.code ? nameOf(p.code) : tidyName(p.newCode ?? "");
      if (n) names.add(n);
    }
    if (hit) out.set(f.n, [...names]);
  }
  return out;
}

/** Rounds kept per interview. */
export const KEEP_ROUNDS = 3;

/**
 * The rounds to keep after adding one: the last KEEP_ROUNDS, and any older round that still has
 * codings in its layer or proposals waiting. Such a round can still be undone, and it holds the
 * codes it made, which undoing removes again; trimming it would leave those codes behind.
 */
export function keepRounds(rounds: Round[], codings: Pick<Coding, "round">[], proposals: Pick<Proposal, "round">[]): Round[] {
  const live = new Set<string>();
  for (const c of codings) if (c.round) live.add(c.round);
  for (const p of proposals) if (p.round) live.add(p.round);
  const recent = new Set(rounds.slice(-KEEP_ROUNDS).map((r) => r.id));
  return rounds.filter((r) => recent.has(r.id) || live.has(r.id));
}

// ------------------------------------------------------------------ reading the answer back

export interface AnswerLine {
  n: number;
  code: string;
  reason: string;
  /** The line as it was pasted. */
  raw: string;
  /** Which line of the answer it came from (a range such as F033-F036 gives several). */
  line: number;
  /** Whether the line named a range: its fragments of other speakers are passed over silently. */
  range: boolean;
}

/** The reference of a package part, shown above its transcript and repeated in the answer. */
export function packageTag(roundId: string, part: number): string {
  return `PT-${roundId.replace(/-/g, "").slice(0, 4).toUpperCase()}-${part + 1}`;
}

/** The package references in an answer: the start of the round id (lower case) and the part (from 0). */
export function answerTags(text: string): { round: string; part: number }[] {
  const out: { round: string; part: number }[] = [];
  for (const m of text.matchAll(/\bPT-([0-9A-F]{4})-(\d{1,2})\b/gi)) {
    const tag = { round: m[1].toLowerCase(), part: Number(m[2]) - 1 };
    if (!out.some((x) => x.round === tag.round && x.part === tag.part)) out.push(tag);
  }
  return out;
}

/** Whether a round is the one a reference points at. */
export function roundHasTag(round: Pick<Round, "id">, tag: { round: string }): boolean {
  return round.id.replace(/-/g, "").toLowerCase().startsWith(tag.round);
}

/** Lines that hold no answer: code fences, END, table rules and headers, empty lines. */
function ignorable(s: string): boolean {
  if (!s) return true;
  if (/^`{3,}/.test(s)) return true;
  if (/^(?:einde|end)\.?$/i.test(s)) return true;
  if (/^\|?[\s:|-]+\|?$/.test(s) && s.includes("-")) return true;
  // The package reference, as in "Kenmerk: PT-3F7A-1" or "Kenmerk: TO-7F3A2C".
  if (/\b(?:PT-[0-9A-F]{4}-\d{1,2}|(?:CB|TO)-[0-9A-F]{6})\b/i.test(s) && !s.includes("|")) return true;
  return false;
}

/** The longest range read from one line; a longer one is more likely a slip than a passage. */
const MAX_RANGE = 30;

/**
 * Every "F12", "F12, F13" and "F12–F14" in a field; null when a range runs backwards or is longer
 * than MAX_RANGE: which fragments it means is unclear, so the line is not read rather than cut short.
 */
function fragmentNumbers(field: string): number[] | null {
  const out: number[] = [];
  const re = /F\s*0*(\d{1,4})(?:\s*(?:[-–—‐‑‒−]|t\/m|to|tot)\s*F?\s*0*(\d{1,4}))?/gi;
  for (const m of field.matchAll(re)) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (b < a || b - a > MAX_RANGE) return null;
    for (let n = a; n <= b; n++) out.push(n);
  }
  return out;
}

/** Whether a field holds fragment numbers and nothing else. */
function onlyFragments(field: string): boolean {
  return /\d/.test(field) && field.replace(/F\s*\d+(?:\s*(?:[-–—‐‑‒−]|t\/m|to|tot)\s*\d+)?|[\s,;&+\-–—‐‑‒−]|t\/m|to|tot|en|and/gi, "") === "";
}

/** The reason in the package's own example line ("F012 | code | reason in at most 12 words"), in each language. */
const EXAMPLE_REASONS = new Set(
  (["nl", "en"] as const).map((lang) =>
    normalizeName(
      P[lang]
        .example("x")
        .split("|")
        .slice(2)
        .join("|"),
    ),
  ),
);

/**
 * The model's answer as lines of fragment, code and reason. Lenient: a markdown table, bullets,
 * semicolons or tabs instead of bars, several fragments in one line and text around the code
 * block are all read; what cannot be read is returned apart.
 */
export function parseAnswer(text: string): { lines: AnswerLine[]; unread: string[]; ended: boolean } {
  const lines: AnswerLine[] = [];
  const unread: string[] = [];
  let ended = false;
  /** Lines without a third field (the reason), and the last line that is not ignored. */
  const bare = new Set<number>();
  let lastLine = -1;
  for (const [index, rawLine] of text.split(/\r?\n/).entries()) {
    let s = rawLine.trim();
    if (/^(?:einde|end)\.?$/i.test(s)) ended = true;
    if (ignorable(s)) continue;
    lastLine = index;
    s = s
      .replace(/^(?:[-*•]|\d+[.)])\s+/, "")
      .replace(/^\|\s*/, "")
      .replace(/\s*\|$/, "")
      .replace(/\*\*/g, "");
    // The separator is the one right after the fragment numbers: a reason can hold the others.
    const mark = ["|", "\t", ";"].find((c) => s.includes(c) && onlyFragments(s.split(c)[0]));
    const fields = (mark ? s.split(mark) : s.split(/\s+[–—-]\s+|:\s+/)).map((f) => f.trim());
    // The package's example line, pasted back with the answer (a whole chat copied): not an answer.
    if (fields.length >= 3 && EXAMPLE_REASONS.has(normalizeName(fields.slice(2).join("|")))) continue;
    const numbers = fields.length >= 2 ? fragmentNumbers(fields[0]) : [];
    // The fragment field holds nothing but numbers (a header such as "Fragment | Code" does not), and
    // without columns a range ("F12 - F14 …") is not a fragment and its code.
    const onlyNumbers = fields.length >= 2 && onlyFragments(fields[0]) && (mark !== undefined || !/^F\s*\d/i.test(fields[1]));
    if (!numbers || numbers.length === 0 || !onlyNumbers || !fields[1]) {
      unread.push(rawLine.trim());
      continue;
    }
    const code = fields[1].replace(/^["'`“”‘’„]+|["'`“”‘’]+$/g, "").trim();
    const reason = fields.slice(2).join(" | ").trim();
    const range = numbers.length > 1;
    if (fields.length < 3 && !/[|\t;]\s*$/.test(rawLine)) bare.add(index);
    for (const n of numbers) lines.push({ n, code, reason, raw: rawLine.trim(), line: index, range });
  }
  // An answer that was cut off: a last line that lost its reason may have lost part of its code as
  // well ("Werk" of "Werk / privé"), so it is not read.
  const cut = lines.find((l) => l.line === lastLine);
  if (!ended && cut && bare.has(lastLine) && lines.some((l) => !bare.has(l.line))) {
    unread.push(cut.raw);
    return { lines: lines.filter((l) => l.line !== lastLine), unread, ended };
  }
  return { lines, unread, ended };
}

export type ProblemKind = "unread" | "unknownFragment" | "notCoded" | "alreadyCoded";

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
  const open = round.open ? new Set(round.open) : null;
  const problems: Problem[] = parsed.unread.map((line) => ({ kind: "unread" as const, line }));
  const proposals: Proposal[] = [];
  const seen = new Set<string>();
  const covered = round.parts.map(() => false);
  let known = 0;
  // Per line of the answer: whether it gave anything, and what was passed over in it. A line is
  // reported once, and a range only when none of it could be used: "F040-F042" around a short
  // question of the interviewer is how the model was asked to answer, not a mistake.
  const used = new Set<number>();
  const skipped = new Map<number, Problem>();
  const skip = (l: AnswerLine, kind: ProblemKind) => {
    if (!skipped.has(l.line)) skipped.set(l.line, { kind, line: l.raw });
  };
  for (const l of parsed.lines) {
    const f = byN.get(l.n);
    if (!f) {
      skip(l, "unknownFragment");
      continue;
    }
    round.parts.forEach(([a, b], i) => {
      if (l.n >= a && l.n <= b) covered[i] = true;
    });
    if (round.speakers.length > 0 && !round.speakers.includes(f.speaker)) {
      skip(l, "notCoded");
      continue;
    }
    // A round that fills in: fragments coded before were context only.
    if (open && !open.has(l.n)) {
      skip(l, "alreadyCoded");
      continue;
    }
    const code = matchCode(l.code, codes);
    const newName = code ? "" : tidyName(l.code);
    if (!code && !newName) {
      skip(l, "unread");
      continue;
    }
    used.add(l.line);
    const key = `${l.n}|${code?.id ?? normalizeName(newName)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // Read before: in this round (the same answer pasted again), or a coding of the researcher's
    // own (no round). Not a coding in another model round's layer: each round's layer is whole in
    // itself, so undoing or replacing an older one leaves no passage without the code this round
    // gave it.
    const already =
      existing.proposals.some((p) => p.round === round.id && (p.n === l.n || overlaps(p, f)) && (code ? p.code === code.id : normalizeName(p.newCode ?? "") === normalizeName(newName))) ||
      (code !== null && existing.codings.some((c) => (!c.round || c.round === round.id) && c.code === code.id && overlaps(c, f)));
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
  const ranges = new Set(parsed.lines.filter((l) => l.range).map((l) => l.line));
  for (const [line, problem] of skipped) {
    // An unknown fragment number is always worth a look; the rest only when the range gave nothing.
    if (ranges.has(line) && used.has(line) && problem.kind !== "unknownFragment") continue;
    problems.push(problem);
  }
  const merged = mergeNeighbours(proposals, round.fragments);
  const counts = new Map<string, { name: string; count: number }>();
  for (const p of merged) {
    if (!p.newCode) continue;
    const k = normalizeName(p.newCode);
    const entry = counts.get(k) ?? { name: p.newCode, count: 0 };
    entry.count++;
    counts.set(k, entry);
  }
  return { proposals: merged, problems, known, covered, newCodes: [...counts.values()].sort((a, b) => b.count - a.count), ended: parsed.ended };
}

/**
 * Proposals of the same code on fragments that follow each other (same speaker) as one passage:
 * with fragments of a sentence or two, one idea over three sentences is one coding, not three.
 * A short turn of someone else in between ("mm-hmm", "Which one?") does not split the passage.
 */
export const BRIDGE_SECONDS = 20;

function mergeNeighbours(proposals: Proposal[], fragments: RoundFragment[]): Proposal[] {
  const key = (p: Proposal) => p.code || `new:${normalizeName(p.newCode ?? "")}`;
  const sorted = [...proposals].sort((a, b) => key(a).localeCompare(key(b)) || a.speaker.localeCompare(b.speaker) || a.n - b.n);
  const out: (Proposal & { to: number })[] = [];
  let last: (Proposal & { to: number }) | null = null;
  /** Whether only other speakers, briefly, speak between fragment `a` and `b` of this speaker. */
  const bridged = (a: number, b: number, speaker: string, gapStart: number, gapEnd: number) =>
    gapEnd - gapStart <= BRIDGE_SECONDS && !fragments.some((f) => f.n > a && f.n < b && f.speaker === speaker);
  for (const p of sorted) {
    if (last && key(last) === key(p) && p.speaker === last.speaker && (p.n === last.to + 1 || bridged(last.to, p.n, p.speaker, last.e, p.s))) {
      last.e = Math.max(last.e, p.e);
      last.to = p.n;
      if (p.reason && !last.reason.includes(p.reason)) last.reason = `${last.reason}; ${p.reason}`.slice(0, 300);
      continue;
    }
    last = { ...p, to: p.n };
    out.push(last);
  }
  return out.map(({ to: _to, ...p }) => p).sort((a, b) => a.s - b.s || a.n - b.n);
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
): { codes: Code[]; codings: Coding[]; proposals: Proposal[]; created: { code: string; round: string }[] } {
  const codes = [...state.codes];
  const codings = [...state.codings];
  const waiting: Proposal[] = [];
  const created: { code: string; round: string }[] = [];
  let round = "";
  const selfCoder = coder?.trim() || undefined;
  // A new code keeps the colour its proposals were shown in.
  const preview = proposalColors(state.codes, state.proposals);
  const make = (name: string, key: string, parent?: string): string => {
    const made = newCode(name, codes, parent);
    made.color = preview.get(key) ?? made.color;
    codes.push(made);
    created.push({ code: made.id, round });
    return made.id;
  };
  const resolveOrCreate = (raw: string): string => {
    const exact = codes.filter((c) => normalizeName(codeLabel(c, codes)) === normalizeName(raw));
    if (exact.length === 1) return exact[0].id;
    const { main, sub } = splitName(raw);
    if (main) {
      // "Main / Sub": a subcode under the main code, which is made first if it does not exist.
      const parent = codes.find((c) => !c.parent && normalizeName(c.name) === normalizeName(main))?.id ?? make(main, normalizeName(main));
      const existing = codes.find((c) => c.parent === parent && normalizeName(c.name) === normalizeName(sub));
      return existing ? existing.id : make(sub, normalizeName(raw), parent);
    }
    const existingMain = codes.find((c) => !c.parent && normalizeName(c.name) === normalizeName(raw));
    return existingMain ? existingMain.id : make(raw.trim(), normalizeName(raw));
  };
  for (const p of state.proposals) {
    if (!ids.has(p.id)) {
      waiting.push(p);
      continue;
    }
    let codeId = p.code;
    round = p.round;
    if (!codeId && p.newCode) codeId = resolveOrCreate(p.newCode);
    if (!codes.some((c) => c.id === codeId)) continue;
    // Scope overlap deduplication to the accepting coder so a colleague's coding does not block
    // acceptance, and to this round's layer and the coder's own codings (see readAnswer).
    const touching = codings.filter((c) => c.code === codeId && (c.coder || undefined) === selfCoder && (!c.round || c.round === p.round) && overlaps(c, p));
    // Coded already over the whole proposal: nothing to add.
    if (touching.some((c) => c.s <= p.s + 0.05 && c.e >= p.e - 0.05)) continue;
    const accepted: Coding = {
      id: crypto.randomUUID(),
      code: codeId,
      s: p.s,
      e: p.e,
      speaker: p.speaker,
      memo: p.reason,
      createdAt: Date.now(),
      origin: "model",
      // In the language model's layer until the researcher changes or keeps it.
      round: p.round,
      ...(selfCoder ? { coder: selfCoder } : {}),
    };
    if (touching.length === 0) {
      codings.push(accepted);
      continue;
    }
    // Coded already over part of it: one passage over both, so the whole proposal is coded. It
    // stays in the model's layer only when all its parts were in that layer (as in mergeCodings).
    const parts = [...touching, accepted];
    const joined: Coding = {
      ...touching[0],
      s: Math.min(...parts.map((c) => c.s)),
      e: Math.max(...parts.map((c) => c.e)),
      memo: [...new Set(parts.map((c) => c.memo.trim()).filter(Boolean))].join("; "),
      createdAt: Math.min(...parts.map((c) => c.createdAt)),
    };
    if (parts.some((c) => c.round !== joined.round)) delete joined.round;
    if (parts.some((c) => c.origin !== joined.origin)) delete joined.origin;
    for (const c of touching) codings.splice(codings.indexOf(c), 1);
    codings.push(joined);
  }
  codings.sort((a, b) => a.s - b.s);
  // Proposals for a new code that now exists point at that code from here on.
  const pending = waiting.map((p) => {
    if (p.code || !p.newCode) return p;
    const norm = normalizeName(p.newCode);
    const made = codes.find((c) => normalizeName(codeLabel(c, codes)) === norm || (!c.parent && normalizeName(c.name) === norm));
    return made ? { ...p, code: made.id, newCode: undefined } : p;
  });
  return { codes, codings, proposals: pending, created };
}

// ------------------------------------------------------------------ the language model's layer

/**
 * The codings still in a language model's layer, per round: accepted from its proposals and not
 * yet changed or kept by the researcher. Oldest round first.
 */
export function modelLayers(codings: Coding[]): { round: string; codings: Coding[]; since: number }[] {
  const byRound = new Map<string, Coding[]>();
  for (const c of codings) {
    if (!c.round) continue;
    const list = byRound.get(c.round) ?? [];
    list.push(c);
    byRound.set(c.round, list);
  }
  return [...byRound.entries()]
    .map(([round, list]) => ({ round, codings: list, since: Math.min(...list.map((c) => c.createdAt)) }))
    .sort((a, b) => a.since - b.since);
}

/**
 * The newest round after `since` that coded the whole interview with the codebook, and whether
 * its layer is ready to replace the ones before it: every part answered, no proposal of it still
 * waiting, and something of it accepted. Null when there is no such round.
 */
export function completeRound(
  extras: { rounds?: Round[]; modelLog?: ModelLogEntry[]; proposals?: Proposal[]; codings?: Coding[] },
  since: number,
): { round: Round; ready: boolean } | null {
  const log = extras.modelLog ?? [];
  // A round whose layer was taken away again is no coding with the codebook: it must not take
  // the earlier layers with it.
  const round = [...(extras.rounds ?? [])].reverse().find((r) => r.complete && !r.open && !r.fresh && r.createdAt > since && !roundUndone(log, r.id));
  if (!round) return null;
  const answered = answeredParts(log, round).size >= round.parts.length;
  const waiting = (extras.proposals ?? []).some((p) => p.round === round.id);
  const accepted =
    (extras.codings ?? []).some((c) => c.round === round.id) || log.some((e) => e.kind === "accepted" && e.round === round.id && (e.n ?? 0) > 0);
  return { round, ready: answered && !waiting && accepted };
}

/**
 * The layers a complete round replaces: those of the model rounds before it (open coding, filling
 * in, an older codebook). The researcher's own codings are in no layer and stay.
 */
/** The round's layer was taken away (Undo) after it was last accepted. */
export function roundUndone(log: ModelLogEntry[], round: string): boolean {
  const last = (kind: ModelLogEntry["kind"]) => Math.max(-Infinity, ...log.filter((e) => e.kind === kind && e.round === round).map((e) => e.at));
  return last("undone") > last("accepted");
}

/**
 * How far an interview's coding is, as far as the app can tell, for a label in the list:
 * - "none": nothing coded and nothing waiting;
 * - "coded": coded by hand, or filled in by a language model with the codebook (when that is
 *   finished only the researcher knows; that is what the Done status is for);
 * - "open": a language model coded openly (also a round from before rounds were marked), and
 *   there is no round over the whole interview with the codebook yet;
 * - "finishing": such a round is there, but parts or proposals are still open, or the model
 *   rounds before it are still there (step 5 of the codebook card);
 * - "codebook": coded with the codebook over the whole interview, nothing of the rounds before it left.
 */
export type CodingStage = "none" | "coded" | "open" | "finishing" | "codebook";

export function codingStage(extras: { rounds?: Round[]; modelLog?: ModelLogEntry[]; proposals?: Proposal[]; codings?: Coding[] }): CodingStage {
  const codings = extras.codings ?? [];
  const proposals = extras.proposals ?? [];
  if (codings.length === 0 && proposals.length === 0) return "none";
  const log = extras.modelLog ?? [];
  const complete = completeRound(extras, -Infinity);
  // A package copied but never answered is not a round under way.
  if (complete && log.some((e) => e.kind === "answer" && e.round === complete.round.id)) {
    const older = olderLayers(codings, extras.rounds ?? [], complete.round);
    return complete.ready && older.length === 0 ? "codebook" : "finishing";
  }
  const openRounds = new Set((extras.rounds ?? []).filter((r) => !r.complete && !r.open).map((r) => r.id));
  const openWork =
    proposals.some((p) => openRounds.has(p.round)) ||
    codings.some((c) => c.round && openRounds.has(c.round)) ||
    log.some((e) => e.kind === "accepted" && (e.n ?? 0) > 0 && e.round && openRounds.has(e.round) && !roundUndone(log, e.round));
  return openWork ? "open" : "coded";
}

/**
 * When a code came into the codebook: its own mark (set when the study saves its codebook), or,
 * for a code from before that mark, the last "added" entry in the codebook log with its name.
 * Unknown (renamed since, or from before the log) is 0: as old as the codebook.
 */
export function addedAt(code: Code, codes: Code[], log: CodebookEvent[]): number {
  if (code.createdAt) return code.createdAt;
  const label = codeLabel(code, codes);
  let at = 0;
  for (const e of log) if (e.kind === "added" && e.names?.includes(label)) at = e.at;
  return at;
}

/** When an interview was last coded with the codebook (built at `since`): an answer accepted in a round that was no open coding. */
export function codedWithCodebookAt(extras: { rounds?: Round[]; modelLog?: ModelLogEntry[] }, since: number): number {
  const log = extras.modelLog ?? [];
  let at = 0;
  for (const e of log) {
    if (e.kind !== "accepted" || e.at <= since || !(e.n ?? 0) || !e.round) continue;
    if (extras.rounds?.find((r) => r.id === e.round)?.fresh || roundUndone(log, e.round)) continue;
    at = Math.max(at, e.at);
  }
  return at;
}

/** The researcher noted in the codebook log that they checked the interview for the code, or left it (and did not undo that). */
function settledLater(log: CodebookEvent[], code: string, project: string): boolean {
  let settled = false;
  for (const e of log) {
    if (e.code !== code || e.to !== project) continue;
    if (e.kind === "checked" || e.kind === "left") settled = true;
    else if (e.kind === "undone") settled = false;
  }
  return settled;
}

/**
 * Per interview, the codes that came into the codebook after it was coded with the codebook and
 * that other interviews use while it does not: it never had the chance to get them, where a
 * researcher coding by hand would go back. Settled once the code is merged away (it is gone),
 * or the researcher noted they checked the interview for it or left it.
 */
export function laterCodes(
  codes: Code[],
  log: CodebookEvent[],
  items: { id: string; extras: { rounds?: Round[]; modelLog?: ModelLogEntry[]; codings?: Coding[] } }[],
  since: number,
): Map<string, { code: Code; usedIn: string[] }[]> {
  const users = new Map<string, Set<string>>();
  for (const i of items) {
    for (const c of i.extras.codings ?? []) {
      if (!users.has(c.code)) users.set(c.code, new Set());
      users.get(c.code)?.add(i.id);
    }
  }
  const out = new Map<string, { code: Code; usedIn: string[] }[]>();
  for (const i of items) {
    const at = codedWithCodebookAt(i.extras, since);
    if (!at) continue;
    const later = codes
      .filter((c) => {
        const by = users.get(c.id);
        return !!by && by.size > 0 && !by.has(i.id) && addedAt(c, codes, log) > at && !settledLater(log, c.id, i.id);
      })
      .map((code) => ({ code, usedIn: [...(users.get(code.id) ?? [])] }));
    if (later.length > 0) out.set(i.id, later);
  }
  return out;
}

export function olderLayers(codings: Coding[], rounds: Round[], round: Round): { round: string; codings: number }[] {
  const made = new Map(rounds.map((r) => [r.id, r.createdAt]));
  return modelLayers(codings)
    .filter((l) => l.round !== round.id && (made.get(l.round) ?? l.since) < round.createdAt)
    .map((l) => ({ round: l.round, codings: l.codings.length }));
}

/**
 * Take the layers of these rounds away: their codings and waiting proposals. The codebook is not
 * touched (its codes belong to the study).
 */
export function withoutLayers(
  state: { codings: Coding[]; proposals: Proposal[] },
  rounds: string[],
): { codings: Coding[]; proposals: Proposal[]; removed: number; withdrawn: number } {
  const gone = new Set(rounds);
  const codings = state.codings.filter((c) => !c.round || !gone.has(c.round));
  const proposals = state.proposals.filter((p) => !gone.has(p.round));
  return { codings, proposals, removed: state.codings.length - codings.length, withdrawn: state.proposals.length - proposals.length };
}

/**
 * Rounds "kept" in the first test build of the layers (December 2026), where keeping took a
 * round's codings out of their layer for good: its model codings go back into the layer, once.
 * Since then a round leaves its layer only by merging, logged as "merged". A coding goes back to
 * the latest kept round made before it was accepted and kept after. Null when nothing changes.
 */
export function restoreKeptRounds(
  codings: Coding[],
  rounds: Round[],
  log: ModelLogEntry[],
): { codings: Coding[]; log: ModelLogEntry[] } | null {
  const todo = log.filter((e) => e.kind === "kept" && e.round && !e.restored);
  if (todo.length === 0) return null;
  const windows = todo
    .map((e) => ({ round: e.round!, from: rounds.find((r) => r.id === e.round)?.createdAt ?? Infinity, to: e.at }))
    .filter((w) => w.from !== Infinity)
    .sort((a, b) => b.from - a.from);
  const next = codings.map((c) => {
    if (c.origin !== "model" || c.round || c.coder) return c;
    const w = windows.find((x) => c.createdAt >= x.from && c.createdAt <= x.to);
    return w ? { ...c, round: w.round } : c;
  });
  return { codings: next, log: log.map((e) => (todo.includes(e) ? { ...e, restored: true } : e)) };
}

/** Merge a round's codings into the researcher's own: they leave the model's layer. */
export function keepRound(round: string, codings: Coding[]): Coding[] {
  return codings.map((c) => (c.round === round ? withoutRound(c) : c));
}

/** A coding taken out of the model's layer (it stays marked as coming from a model). */
export function withoutRound(c: Coding): Coding {
  const { round: _round, ...rest } = c;
  return rest;
}

/**
 * Undo a round: its codings still in the model's layer and its waiting proposals go, and so do
 * the codes the round made that nothing uses any more. `usedElsewhere` are the codes used in the
 * study's other interviews (the codebook is shared): those stay, as do all codes when it is null
 * (the other interviews could not be read). A code with a description or a memo stays as well:
 * someone described it since (by hand, or a codebook built with a language model, which keeps the
 * codes it maps onto), so it belongs to the codebook now and not to the round's guess.
 */
export function undoRound(
  round: string,
  state: { codes: Code[]; codings: Coding[]; proposals: Proposal[] },
  made: string[],
  usedElsewhere: Set<string> | null,
): { codes: Code[]; codings: Coding[]; proposals: Proposal[]; removed: number; withdrawn: number; codesRemoved: number } {
  const codings = state.codings.filter((c) => c.round !== round);
  const proposals = state.proposals.filter((p) => p.round !== round);
  let codes = state.codes;
  if (usedElsewhere && made.length > 0) {
    const used = new Set([...codings.map((c) => c.code), ...proposals.map((p) => p.code), ...usedElsewhere]);
    const madeSet = new Set(made);
    // A main code the round made stays when a code it does not remove still hangs under it.
    const described = (c: Code) => c.description.trim() !== "" || c.memo.trim() !== "";
    const drop = new Set(state.codes.filter((c) => madeSet.has(c.id) && !used.has(c.id) && !described(c)).map((c) => c.id));
    for (const c of state.codes) if (c.parent && drop.has(c.parent) && !drop.has(c.id)) drop.delete(c.parent);
    codes = state.codes.filter((c) => !drop.has(c.id));
  }
  return {
    codes,
    codings,
    proposals,
    removed: state.codings.length - codings.length,
    withdrawn: state.proposals.length - proposals.length,
    codesRemoved: state.codes.length - codes.length,
  };
}

// ------------------------------------------------------------------ the log of a language model

/** How many entries the log keeps (the oldest go first). */
export const KEEP_LOG = 300;

/**
 * Add an entry to the log. Deciding on proposals one by one adds to the entry of the same kind and
 * round instead of a new line each time, also when accepting and rejecting take turns (else a few
 * hundred decisions would push the answers themselves out of the log); a package copied again
 * unchanged is not logged twice.
 */
export function appendLog(log: ModelLogEntry[], entry: Omit<ModelLogEntry, "id" | "at">, now = Date.now()): ModelLogEntry[] {
  const decision = (e: Pick<ModelLogEntry, "kind">) => e.kind === "accepted" || e.kind === "rejected";
  if (decision(entry)) {
    // Among the decisions since the last other entry (a package, an answer, a round taken away).
    for (let i = log.length - 1; i >= 0 && decision(log[i]); i--) {
      const e = log[i];
      if (e.kind === entry.kind && e.round === entry.round) return [...log.slice(0, i), ...log.slice(i + 1), { ...e, at: now, n: (e.n ?? 0) + (entry.n ?? 0) }];
    }
  }
  if (entry.kind === "package" && log.some((e) => e.kind === "package" && e.round === entry.round && e.text === entry.text)) return log;
  return [...log, { ...entry, id: crypto.randomUUID(), at: now }].slice(-KEEP_LOG);
}

/** Proposals accepted or rejected together as log entries: one per round, with how many of it. */
export function decisionLog(kind: "accepted" | "rejected", proposals: Pick<Proposal, "id" | "round">[], ids: Iterable<string>): Omit<ModelLogEntry, "id" | "at">[] {
  const chosen = new Set(ids);
  const perRound = new Map<string, number>();
  for (const p of proposals) if (chosen.has(p.id)) perRound.set(p.round, (perRound.get(p.round) ?? 0) + 1);
  return [...perRound].map(([round, n]) => ({ kind, round, n }));
}

// ------------------------------------------------------------------ merging codes

type CodingState = { codes?: Code[]; codings?: Coding[]; proposals?: Proposal[] };

/** Whether two states of an interview's coding are the same: its codes, passages and waiting proposals. */
export function sameCoding(a: CodingState, b: CodingState): boolean {
  const key = (x: CodingState) =>
    JSON.stringify([
      (x.codes ?? []).map((c) => [c.id, c.name, c.description, c.memo, c.color, c.parent || ""]),
      (x.codings ?? []).map((c) => [c.id, c.code, c.memo, c.round || ""]),
      (x.proposals ?? []).map((p) => [p.id, p.code]),
    ]);
  return key(a) === key(b);
}

/**
 * The codebook after merging `sources` into `target`: the sources go, their descriptions and memos
 * are added under the target's (with the source's name in front), the memo gets `note` (who was
 * merged, and when), and the target can get a new name. Subcodes of a source move under the
 * target, or under the target's main code when the target is a subcode (two levels at most); one
 * whose name a code there has already gets its old main code's name after it: "Werk (Emoties)".
 * When the target was a subcode of a source, it becomes a main code.
 */
export function mergeCodebook(codes: Code[], sources: string[], target: string, o: { name?: string; note: string }): Code[] {
  const gone = new Set(sources.filter((id) => id !== target));
  const t = codes.find((c) => c.id === target);
  if (!t || gone.size === 0) return codes;
  const merged = codes.filter((c) => gone.has(c.id));
  const addText = (own: string, pick: (c: Code) => string) =>
    [own.trim(), ...merged.filter((c) => pick(c).trim()).map((c) => `${c.name}: ${pick(c).trim()}`)].filter(Boolean).join("\n\n");
  const parent = t.parent && gone.has(t.parent) ? undefined : t.parent;
  const home = parent ?? t.id;
  const next: Code = {
    ...t,
    name: o.name?.trim() || t.name,
    description: addText(t.description, (c) => c.description),
    memo: [addText(t.memo, (c) => c.memo), o.note].filter(Boolean).join("\n\n"),
    ...(parent ? { parent } : { parent: undefined }),
  };
  if (!next.parent) delete next.parent;
  let out = codes
    .filter((c) => !gone.has(c.id))
    .map((c) => {
      if (c.id === target) return next;
      // A subcode of a merged code goes under the target (or the target's main code).
      if (c.parent && gone.has(c.parent)) return { ...c, parent: home };
      return c;
    });
  // Two codes of one name under the same main code would make a model's answer ambiguous.
  for (const sub of codes.filter((c) => c.parent && gone.has(c.parent) && !gone.has(c.id) && c.id !== target)) {
    const from = codes.find((c) => c.id === sub.parent)?.name ?? "";
    let name = sub.name;
    for (let n = 1; nameTaken(out, name, home, sub.id); n++) name = n === 1 ? `${sub.name} (${from})` : `${sub.name} (${from} ${n})`;
    if (name !== sub.name) out = out.map((c) => (c.id === sub.id ? { ...c, name } : c));
  }
  // The same for the target itself, when it becomes a main code: a main code may have its name.
  if (t.parent && !next.parent && !o.name?.trim()) {
    const from = codes.find((c) => c.id === t.parent)?.name ?? "";
    let name = next.name;
    for (let n = 1; nameTaken(out, name, undefined, target); n++) name = n === 1 ? `${next.name} (${from})` : `${next.name} (${from} ${n})`;
    if (name !== next.name) out = out.map((c) => (c.id === target ? { ...c, name } : c));
  }
  // The target was a subcode and is now a main code: its own colour family.
  if (t.parent && !next.parent) out = out.map((c) => (c.id === target ? { ...c, color: nextColor(out.filter((x) => x.id !== target)) } : c));
  return harmonizeColors(out) ?? out;
}

/**
 * Codings after merging codes: the sources' codings get the target code, and passages of the
 * target that now overlap (same coder and speaker) become one passage, their memos joined. A
 * merged passage stays in a language model's layer only when all its parts were in that layer.
 */
export function mergeCodings(codings: Coding[], sources: string[], target: string): Coding[] {
  const ids = new Set([...sources, target]);
  const others = codings.filter((c) => !ids.has(c.code));
  const moved = codings
    .filter((c) => ids.has(c.code))
    .map((c) => ({ ...c, code: target }))
    .sort((a, b) => (a.coder ?? "").localeCompare(b.coder ?? "") || a.speaker.localeCompare(b.speaker) || a.s - b.s);
  const out: Coding[] = [];
  for (const c of moved) {
    const last = out[out.length - 1];
    if (last && (last.coder ?? "") === (c.coder ?? "") && last.speaker === c.speaker && overlaps(last, c)) {
      last.e = Math.max(last.e, c.e);
      last.s = Math.min(last.s, c.s);
      const memos = [last.memo, c.memo].map((m) => m.trim()).filter(Boolean);
      last.memo = [...new Set(memos)].join("; ");
      last.createdAt = Math.min(last.createdAt, c.createdAt);
      if (last.round !== c.round) delete last.round;
      if (last.origin !== c.origin) delete last.origin;
      continue;
    }
    out.push({ ...c });
  }
  return [...others, ...out].sort((a, b) => a.s - b.s);
}

/** Waiting proposals after merging codes: those for a source code are for the target. */
export function mergeProposals(proposals: Proposal[], sources: string[], target: string): Proposal[] {
  const gone = new Set(sources.filter((id) => id !== target));
  return proposals.map((p) => (gone.has(p.code) ? { ...p, code: target } : p));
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

/**
 * The `text` of a passage from `s` to `e` (a quote, a coded passage) with `rules` applied, read with
 * the words around it: when the passage starts or ends halfway through a name ("de Vries zei" of
 * "Jan de Vries zei"), that half is replaced too.
 */
export function pseudonymisedPassage(t: Parameters<typeof passageText>[0], s: number, e: number, text: string, rules: AnonymizeRule[]): string {
  if (rules.length === 0) return text;
  return anonymizePieces([passageText(t, s - 5, s - 0.02), text, passageText(t, e + 0.02, e + 5)], rules)[1];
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
    // The very same code (the interview was in this study before): also when it was renamed since.
    if (codes.some((x) => x.id === c.id)) {
      map.set(c.id, c.id);
      continue;
    }
    const parent = c.parent ? (map.get(c.parent) ?? (codes.some((x) => x.id === c.parent) ? c.parent : undefined)) : undefined;
    const same = codes.find((x) => normalizeName(x.name) === normalizeName(c.name) && (x.parent || undefined) === parent);
    if (same) map.set(c.id, same.id);
    else {
      const main = parent ? codes.find((x) => x.id === parent) : undefined;
      codes.push({
        ...c,
        ...(parent ? { parent } : { parent: undefined }),
        color: main ? subColor(main, codes) : codes.some((x) => !x.parent && hueOf(x.color) === hueOf(c.color)) ? nextColor(codes) : c.color,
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

/** The most codes a study's codebook holds (`clean_codes` in src-tauri/src/studies.rs leaves out the rest). */
export const MAX_CODES = 500;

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
  return formatCsv([CSV_HEAD[lang], ...rows.map((r) => [name.get(r.code) ?? "", r.participant, r.interview, r.date, csvClock(r.time), r.speaker, r.text, r.memo])], lang);
}

/**
 * How often each code (row) is used in each column (the interviews in it: one, or a group), and in
 * all. An interview can be in more than one column (a focus group under each of its participants'
 * values); the total counts each passage once.
 */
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
  const totals = codes.map(() => 0);
  for (const r of rows) {
    const i = codeIdx.get(r.code);
    if (i === undefined) continue;
    const cols = colsByProject.get(r.projectId);
    if (!cols) continue;
    for (const j of cols) counts[i][j]++;
    totals[i]++;
  }
  return { counts, totals };
}

export function matrixCsv(codes: Code[], labels: string[], matrix: { counts: number[][]; totals: number[] }, total: string, lang: Language): string {
  return formatCsv([["Code", ...labels, total], ...codes.map((c, i) => [codeLabel(c, codes), ...matrix.counts[i].map(String), String(matrix.totals[i])])], lang);
}
