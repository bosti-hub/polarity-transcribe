// Two coders, compared and merged. Each coder codes the same interviews on their own (each in
// their own copy of the app, or one of them a language model); the work comes together through a
// REFI-QDA file, keeping who coded what. Here it is compared per fragment of the transcript (a
// turn, or part of a long one: the same fragments as in a package for a language model), so
// "the same passage" does not depend on where exactly each coder started and stopped selecting.
// Then the differences are settled one by one, and the two codings become one.
//
// Measures, per code and over all codes:
// - agreement: the share of fragments where both coders made the same choice (coded or not);
// - Cohen's kappa: that agreement corrected for chance (Cohen 1960), as usual for two coders;
// - positive agreement: how often a fragment one coder coded, the other coded too. With codes
//   that occur rarely, agreement and kappa are dominated by the many fragments nobody coded;
//   positive agreement is not.

import { BRIDGE_SECONDS, buildFragments, parseAnswer, type Fragment } from "./coding";
import type { Code, Coding, Transcript } from "./types";

/** The coder of a coding: its name, or the researcher using this copy of the app. */
export function coderOf(c: Pick<Coding, "coder">, me: string): string {
  return c.coder || me;
}

/** Whether a coding counts for a fragment: it covers a good part of the fragment, or most of the coding lies in it. */
export function covers(c: { s: number; e: number }, f: { s: number; e: number }): boolean {
  const overlap = Math.min(c.e, f.e) - Math.max(c.s, f.s);
  if (overlap <= 0) return false;
  return overlap >= 0.3 * Math.max(0.01, f.e - f.s) || overlap >= 0.5 * Math.max(0.01, c.e - c.s);
}

export interface Counts {
  both: number;
  onlyA: number;
  onlyB: number;
  neither: number;
}

export interface Measures extends Counts {
  /** Share of fragments with the same choice, 0..1. */
  agreement: number;
  /** Cohen's kappa; null when it is not defined (both coders made the same choice everywhere). */
  kappa: number | null;
  /** 2·both / (2·both + onlyA + onlyB); null when neither coder used the code. */
  positive: number | null;
}

export function measures(c: Counts): Measures {
  const n = c.both + c.onlyA + c.onlyB + c.neither;
  const agreement = n ? (c.both + c.neither) / n : 1;
  const pa = n ? (c.both + c.onlyA) / n : 0;
  const pb = n ? (c.both + c.onlyB) / n : 0;
  const chance = pa * pb + (1 - pa) * (1 - pb);
  const kappa = n && chance < 1 ? (agreement - chance) / (1 - chance) : null;
  const pos = 2 * c.both + c.onlyA + c.onlyB;
  return { ...c, agreement, kappa, positive: pos ? (2 * c.both) / pos : null };
}

/**
 * A share in percent, rounded down to whole numbers so it never says 100% for less than all of it
 * (from 99.5% on with `fine`: one decimal). Exact shares stay exact: 0.57 * 100 is 56.99… in
 * floating point, which is not 56%.
 */
export function wholePercent(share: number, fine = false): number {
  const steps = fine && share < 1 && share >= 0.995 ? 10 : 1;
  return Math.floor(Number((share * 100 * steps).toFixed(6))) / steps;
}

/** An interview as the comparison needs it. */
export interface Coded {
  projectId: string;
  transcript: Transcript;
  codings: Coding[];
}

export interface Difference {
  projectId: string;
  fragment: Fragment;
  code: string;
  /** The coder who has it (the other does not). */
  coder: string;
  /** That coder's codings of this code that count for the fragment. */
  codings: Coding[];
  /** The fragments compared in this interview (so settling a multi-fragment coding trims to them). */
  fragments?: Fragment[];
}

export interface Comparison {
  perCode: { code: string; m: Measures }[];
  total: Measures;
  differences: Difference[];
  /** Interviews both coders coded in (the others are left out). */
  interviews: string[];
  fragments: number;
}

/**
 * The speakers these codings are about. Someone who only says something short in the middle of a
 * coded passage ("Which one?") is not one of them: a language model's passage runs on over such a
 * turn (see readAnswer), and that is not coding the interviewer.
 */
function codedSpeakers(codings: Coding[], all: Fragment[]): Set<string> {
  const out = new Set<string>();
  for (const c of codings) {
    const hit = all.filter((f) => covers(c, f));
    const own = hit.filter((f) => f.speaker === c.speaker);
    for (const f of hit) {
      if (out.has(f.speaker)) continue;
      const before = own.filter((o) => o.n < f.n).pop();
      const after = own.find((o) => o.n > f.n);
      if (f.speaker === c.speaker || !before || !after || after.s - before.e > BRIDGE_SECONDS) out.add(f.speaker);
    }
  }
  return out;
}

/**
 * Coder `a` against coder `b` over the interviews both have codings in: per code and per
 * fragment, coded by both, by one of them, or by neither; and the fragments where they differ.
 * Only fragments of speakers that either coder coded somewhere in that interview count: the
 * interviewer's questions nobody codes would otherwise all count as agreeing on "neither".
 */
export function compare(interviews: Coded[], codes: Code[], a: string, b: string, me: string): Comparison {
  const perCode = new Map(codes.map((c) => [c.id, { both: 0, onlyA: 0, onlyB: 0, neither: 0 }]));
  const differences: Difference[] = [];
  const used: string[] = [];
  let fragments = 0;
  for (const iv of interviews) {
    const ofA = iv.codings.filter((c) => coderOf(c, me) === a && perCode.has(c.code));
    const ofB = iv.codings.filter((c) => coderOf(c, me) === b && perCode.has(c.code));
    if (ofA.length === 0 || ofB.length === 0) continue;
    used.push(iv.projectId);
    const all = buildFragments(iv.transcript);
    const coded = codedSpeakers([...ofA, ...ofB], all);
    const frags = all.filter((f) => coded.has(f.speaker));
    fragments += frags.length;
    for (const f of frags) {
      for (const code of codes) {
        const hitA = ofA.filter((c) => c.code === code.id && covers(c, f));
        const hitB = ofB.filter((c) => c.code === code.id && covers(c, f));
        const counts = perCode.get(code.id)!;
        if (hitA.length && hitB.length) counts.both++;
        else if (hitA.length) {
          counts.onlyA++;
          differences.push({ projectId: iv.projectId, fragment: f, code: code.id, coder: a, codings: hitA, fragments: frags });
        } else if (hitB.length) {
          counts.onlyB++;
          differences.push({ projectId: iv.projectId, fragment: f, code: code.id, coder: b, codings: hitB, fragments: frags });
        } else counts.neither++;
      }
    }
  }
  const sum = { both: 0, onlyA: 0, onlyB: 0, neither: 0 };
  for (const c of perCode.values()) {
    sum.both += c.both;
    sum.onlyA += c.onlyA;
    sum.onlyB += c.onlyB;
    sum.neither += c.neither;
  }
  return {
    perCode: codes.map((c) => ({ code: c.id, m: measures(perCode.get(c.id)!) })),
    total: measures(sum),
    differences,
    interviews: used,
    fragments,
  };
}

// ------------------------------------------------------------------ settling differences

/** Store a coder's name on a coding ("" for the researcher using this copy of the app). */
function as(c: Coding, coder: string, me: string): Coding {
  const { coder: _old, ...rest } = c;
  return coder && coder !== me ? { ...rest, coder } : rest;
}

/**
 * Settle a difference: keep the code there (the other coder gets the same coding, clipped to this
 * fragment so neighbouring fragments are unaffected) or drop it (the coder who has it loses only
 * the part covering this fragment, keeping any stretch that runs into neighbouring fragments).
 * Returns the interview's codings after it.
 */
export function settle(codings: Coding[], d: Difference, keep: boolean, other: string, me: string): Coding[] {
  const { s: fs, e: fe } = d.fragment;
  if (keep) {
    // The copy is the other coder's own: not in a model's layer (undoing that round leaves it).
    const copies = d.codings
      .map(({ round: _round, origin: _origin, ...c }) => {
        const s = Math.max(c.s, fs);
        const e = Math.min(c.e, fe);
        return e > s ? as({ ...c, id: crypto.randomUUID(), s, e, createdAt: Date.now() }, other, me) : null;
      })
      .filter((c): c is Coding => c !== null);
    return [...codings, ...copies].sort((x, y) => x.s - y.s);
  }
  const drop = new Set(d.codings.map((c) => c.id));
  const out: Coding[] = [];
  for (const c of codings) {
    if (!drop.has(c.id)) {
      out.push(c);
      continue;
    }
    const others = (d.fragments ?? []).filter((f) => f.n !== d.fragment.n && covers(c, f));
    const before = others.filter((f) => f.n < d.fragment.n);
    const after = others.filter((f) => f.n > d.fragment.n);
    const leftEnd = before.length ? Math.min(c.e, before[before.length - 1].e, fs) : -Infinity;
    const rightStart = after.length ? Math.max(c.s, after[0].s, fe) : Infinity;
    const keepLeft = leftEnd > c.s;
    const keepRight = c.e > rightStart;
    if (keepLeft) out.push({ ...c, e: leftEnd });
    if (keepRight) out.push({ ...c, id: keepLeft ? crypto.randomUUID() : c.id, s: rightStart });
  }
  return out.sort((x, y) => x.s - y.s);
}

/**
 * The codings of `a` and `b` as one coder (`into`): the same code on overlapping passages
 * becomes one coding over both; the rest is kept. Other coders' codings stay as they are.
 */
export function mergeCoders(codings: Coding[], a: string, b: string, into: string, me: string): Coding[] {
  const mine = codings.filter((c) => [a, b].includes(coderOf(c, me)));
  const rest = codings.filter((c) => ![a, b].includes(coderOf(c, me)));
  const merged: Coding[] = [];
  for (const c of [...mine].sort((x, y) => x.code.localeCompare(y.code) || x.s - y.s)) {
    const last = merged[merged.length - 1];
    if (last && last.code === c.code && c.s < last.e) {
      last.e = Math.max(last.e, c.e);
      if (c.memo && !last.memo.includes(c.memo)) last.memo = last.memo ? `${last.memo}\n${c.memo}` : c.memo;
      // In a model's layer only when all its parts were (undoing the round must not take the other coder's work).
      if (last.round !== c.round) delete last.round;
      if (last.origin !== c.origin) delete last.origin;
      continue;
    }
    merged.push(as({ ...c }, into, me));
  }
  return [...rest, ...merged].sort((x, y) => x.s - y.s);
}

/**
 * The codings of all coders together for analysis: the same code on overlapping passages counts
 * once (one coding over both), so two coders' work is not counted twice.
 */
export function together(codings: Coding[]): Coding[] {
  const out: Coding[] = [];
  for (const c of [...codings].sort((x, y) => x.code.localeCompare(y.code) || x.s - y.s)) {
    const last = out[out.length - 1];
    if (last && last.code === c.code && c.s < last.e) {
      last.e = Math.max(last.e, c.e);
      if (c.memo && !last.memo.includes(c.memo)) last.memo = last.memo ? `${last.memo}\n${c.memo}` : c.memo;
      continue;
    }
    out.push({ ...c });
  }
  return out.sort((x, y) => x.s - y.s);
}

/**
 * The codings the analysis counts: those of one coder, or of everyone ("" = all). Overlapping
 * passages of the same code count once either way: one coder can have coded a sentence and then the
 * whole answer with the same code, and every view has to count that alike.
 */
export function counted(codings: Coding[], coder: string, me: string): Coding[] {
  return together(coder ? codings.filter((c) => coderOf(c, me) === coder) : codings);
}

/** The coders in some codings, the researcher using this copy first. */
export function codersIn(codings: Coding[], me: string): string[] {
  const names = new Set(codings.map((c) => coderOf(c, me)));
  return [...names].sort((x, y) => (x === me ? -1 : y === me ? 1 : x.localeCompare(y)));
}

// ------------------------------------------------------------------ codes that occur together

/**
 * How many passages of each code (row) overlap a passage of each other code (column), within
 * the same interview. The diagonal is the number of passages of the code itself.
 */
export function cooccurrence(interviews: { codings: Coding[] }[], codes: Code[]): number[][] {
  const index = new Map(codes.map((c, i) => [c.id, i]));
  const m = codes.map(() => codes.map(() => 0));
  for (const iv of interviews) {
    const list = together(iv.codings).filter((c) => index.has(c.code));
    for (const x of list) {
      const i = index.get(x.code)!;
      m[i][i]++;
      const seen = new Set<number>();
      for (const y of list) {
        if (y === x || y.code === x.code) continue;
        const j = index.get(y.code)!;
        if (!seen.has(j) && Math.min(x.e, y.e) - Math.max(x.s, y.s) > 0.05) {
          m[i][j]++;
          seen.add(j);
        }
      }
    }
  }
  return m;
}

// ------------------------------------------------------------------ a language model's third opinion

export interface Opinion {
  fits: boolean;
  reason: string;
}

const STRICT_VERDICT = /^\s*(ja|nee|yes|no)\s*(?:\|\s*(.*))?$/i;
const BARE_VERDICT = /^(ja|nee|yes|no)$/i;
const LOOSE_VERDICT = /^\s*(ja|nee|yes|no)\b\s*(?:[:–—-]\s*)?(.*)$/i;

/**
 * Reads a language model's third opinion on differences `1..count`. Accepts both the requested
 * `F012 | Code | YES | reason` and `F012 | YES | reason` when the model leaves out the code name.
 */
export function parseOpinions(answer: string, count: number): { opinions: Map<number, Opinion>; named: Map<number, string>; skipped: number; ended: boolean } {
  const parsed = parseAnswer(answer);
  const opinions = new Map<number, Opinion>();
  // The code a line names, to check it is the code of the difference with that number.
  const named = new Map<number, string>();
  let skipped = parsed.unread.length;
  for (const l of parsed.lines) {
    if (l.n < 1 || l.n > count) {
      skipped++;
      continue;
    }
    const strict = l.reason.match(STRICT_VERDICT);
    if (strict) {
      opinions.set(l.n, { fits: /^(ja|yes)$/i.test(strict[1]), reason: (strict[2] ?? "").trim().slice(0, 200) });
      if (l.code.trim()) named.set(l.n, l.code.trim());
      continue;
    }
    if (BARE_VERDICT.test(l.code)) {
      opinions.set(l.n, { fits: /^(ja|yes)$/i.test(l.code), reason: l.reason.trim().slice(0, 200) });
      continue;
    }
    const loose = l.reason.match(LOOSE_VERDICT);
    if (loose) {
      opinions.set(l.n, { fits: /^(ja|yes)$/i.test(loose[1]), reason: loose[2].trim().slice(0, 200) });
      if (l.code.trim()) named.set(l.n, l.code.trim());
      continue;
    }
    skipped++;
  }
  return { opinions, named, skipped, ended: parsed.ended };
}
