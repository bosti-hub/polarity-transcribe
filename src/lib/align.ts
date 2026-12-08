// Aligning two versions of the same spoken text, word by word: a transcript typed or corrected by
// hand against the recogniser's words (to give the typed words their audio time), or a text that
// came back from analysis software against the transcript it was made from.
//
// The two texts are long (an hour is about 10,000 words) and differ in places: words the
// recogniser misheard, fillers one side wrote and the other did not, passages left out. A full
// edit-distance table would be 10,000 × 10,000 cells, so this works like "patience diff": words
// that occur exactly once in both texts are anchors, the longest run of anchors in the same order
// is kept, and the stretches between anchors are aligned the same way, down to a small table for
// the last few words.

/** A word as it is compared: lower case, without accents, punctuation or brackets. */
export function wordKey(word: string): string {
  return word
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Stretches with fewer cells than this are aligned with a full table. */
const TABLE_CELLS = 250_000;

/**
 * For each word of `a`, the index of the same word in `b`, or -1. The matches keep their order
 * (a later word of `a` never matches an earlier word of `b`). Words are compared by `wordKey`;
 * words that differ by a letter or two can still match, inside a short stretch.
 */
export function alignWords(a: string[], b: string[]): Int32Array {
  const A = a.map(wordKey);
  const B = b.map(wordKey);
  const out = new Int32Array(a.length).fill(-1);
  align(A, B, 0, A.length, 0, B.length, out, 0);
  return out;
}

function align(A: string[], B: string[], a0: number, a1: number, b0: number, b1: number, out: Int32Array, depth: number): void {
  // The same words at both ends.
  while (a0 < a1 && b0 < b1 && A[a0] && A[a0] === B[b0]) out[a0++] = b0++;
  while (a1 > a0 && b1 > b0 && A[a1 - 1] && A[a1 - 1] === B[b1 - 1]) out[--a1] = --b1;
  if (a0 >= a1 || b0 >= b1) return;
  if ((a1 - a0) * (b1 - b0) <= TABLE_CELLS) {
    table(A, B, a0, a1, b0, b1, out);
    return;
  }
  // Words that occur once on both sides; in repetitive stretches, pairs or triples of words.
  let anchors: [number, number][] = [];
  for (let n = 1; n <= 3 && anchors.length === 0 && depth < 40; n++) anchors = uniqueAnchors(A, B, a0, a1, b0, b1, n);
  if (anchors.length === 0) {
    // Too long for a table and nothing unique to hold on to (a text that repeats itself): compare
    // along the diagonal only, which is enough for two versions of the same text.
    banded(A, B, a0, a1, b0, b1, out);
    return;
  }
  let pa = a0;
  let pb = b0;
  for (const [i, j] of anchors) {
    align(A, B, pa, i, pb, j, out, depth + 1);
    out[i] = j;
    pa = i + 1;
    pb = j + 1;
  }
  align(A, B, pa, a1, pb, b1, out, depth + 1);
}

/**
 * Runs of `n` words that occur once in each stretch, as pairs of where they start, keeping the
 * longest series in the same order. Only the first word of each run becomes an anchor.
 */
function uniqueAnchors(A: string[], B: string[], a0: number, a1: number, b0: number, b1: number, n: number): [number, number][] {
  const gram = (X: string[], i: number) => {
    const parts = X.slice(i, i + n);
    return parts.length === n && parts.every(Boolean) ? parts.join(" ") : "";
  };
  const countA = new Map<string, number>();
  const countB = new Map<string, number>();
  const posB = new Map<string, number>();
  for (let i = a0; i + n <= a1; i++) {
    const k = gram(A, i);
    if (k) countA.set(k, (countA.get(k) ?? 0) + 1);
  }
  for (let j = b0; j + n <= b1; j++) {
    const k = gram(B, j);
    if (!k) continue;
    countB.set(k, (countB.get(k) ?? 0) + 1);
    posB.set(k, j);
  }
  const pairs: [number, number][] = [];
  for (let i = a0; i + n <= a1; i++) {
    const k = gram(A, i);
    if (k && countA.get(k) === 1 && countB.get(k) === 1) pairs.push([i, posB.get(k)!]);
  }
  return longestIncreasing(pairs);
}

/** The longest subsequence of pairs (sorted by their first index) whose second index increases. */
function longestIncreasing(pairs: [number, number][]): [number, number][] {
  if (pairs.length === 0) return [];
  const tails: number[] = [];
  const prev = new Int32Array(pairs.length).fill(-1);
  for (let k = 0; k < pairs.length; k++) {
    const j = pairs[k][1];
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (pairs[tails[m]][1] < j) lo = m + 1;
      else hi = m;
    }
    if (lo > 0) prev[k] = tails[lo - 1];
    tails[lo] = k;
  }
  const out: [number, number][] = [];
  for (let k = tails[tails.length - 1]; k >= 0; k = prev[k]) out.push(pairs[k]);
  return out.reverse();
}

/** How alike two words are: 2 the same, 1 nearly (a letter or two apart), 0 not. */
function likeness(x: string, y: string): number {
  if (!x || !y) return 0;
  if (x === y) return 2;
  if (x.length < 4 || y.length < 4 || Math.abs(x.length - y.length) > 2) return 0;
  return editDistance(x, y, 2) <= (Math.max(x.length, y.length) >= 7 ? 2 : 1) ? 1 : 0;
}

/** Levenshtein distance, stopping early once it exceeds `limit`. */
function editDistance(x: string, y: string, limit: number): number {
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > limit) return limit + 1;
    prev = cur;
  }
  return prev[y.length];
}

/** The best order-keeping matching of a short stretch: the most alike pairs in total. */
function table(A: string[], B: string[], a0: number, a1: number, b0: number, b1: number, out: Int32Array): void {
  const n = a1 - a0;
  const m = b1 - b0;
  const w = m + 1;
  const score = new Float32Array((n + 1) * w);
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const like = likeness(A[a0 + i - 1], B[b0 + j - 1]);
      const diag = like > 0 ? score[(i - 1) * w + j - 1] + like : -1;
      score[i * w + j] = Math.max(diag, score[(i - 1) * w + j], score[i * w + j - 1]);
    }
  }
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const here = score[i * w + j];
    if (here === score[(i - 1) * w + j]) i--;
    else if (here === score[i * w + j - 1]) j--;
    else {
      out[a0 + i - 1] = b0 + j - 1;
      i--;
      j--;
    }
  }
}

/** Cells of the band beyond which a stretch is left unmatched. */
const BAND_CELLS = 8_000_000;

/**
 * The longest common run of words (same words only), searching a band around the diagonal from
 * the start of both stretches to their end.
 */
function banded(A: string[], B: string[], a0: number, a1: number, b0: number, b1: number, out: Int32Array): void {
  const n = a1 - a0;
  const m = b1 - b0;
  const half = Math.max(50, Math.min(400, Math.abs(n - m) + 100));
  const width = 2 * half + 1;
  if (n * width > BAND_CELLS) return;
  const centre = (i: number) => Math.round((i * m) / n);
  // score[i][k] for j = centre(i) - half + k; outside the band counts as 0.
  const score = new Int32Array((n + 1) * width);
  const at = (i: number, j: number) => {
    if (i <= 0 || j <= 0) return 0;
    const k = j - centre(i) + half;
    return k >= 0 && k < width ? score[i * width + k] : 0;
  };
  for (let i = 1; i <= n; i++) {
    const c = centre(i);
    for (let k = 0; k < width; k++) {
      const j = c - half + k;
      if (j < 1 || j > m) continue;
      const same = A[a0 + i - 1] && A[a0 + i - 1] === B[b0 + j - 1];
      score[i * width + k] = Math.max(same ? at(i - 1, j - 1) + 1 : 0, at(i - 1, j), at(i, j - 1));
    }
  }
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const here = at(i, j);
    if (here === 0) break;
    if (here === at(i - 1, j)) i--;
    else if (here === at(i, j - 1)) j--;
    else {
      out[a0 + i - 1] = b0 + j - 1;
      i--;
      j--;
    }
  }
}

// ------------------------------------------------------------------ times

export interface Span {
  s: number;
  e: number;
}

/**
 * Audio times for the words of `a`, from the matched words of `b`. Words without a match get a
 * share of the time between the matched words around them, by their length; before the first
 * and after the last match they get a usual speaking pace. Where the gap is far longer than the
 * words need (a passage the typed text leaves out), they are spoken at a usual pace right after
 * the word before them, or, from the start of a turn (`turnStarts`), right before the word after.
 */
export function timesFor(words: string[], match: Int32Array, times: Span[], pace = 0.35, turnStarts?: boolean[]): Span[] {
  const n = words.length;
  const out: Span[] = new Array(n);
  let last = -1;
  for (let i = 0; i <= n; i++) {
    if (i < n && match[i] < 0) continue;
    // Words last+1 .. i-1 are unmatched, between last (or the start) and i (or the end).
    const from = last >= 0 ? times[match[last]].e : null;
    const to = i < n ? times[match[i]].s : null;
    const gap = i - last - 1;
    if (gap > 0) {
      const weights = words.slice(last + 1, i).map((w) => Math.max(1, w.length));
      const total = weights.reduce((x, y) => x + y, 0);
      let start: number;
      let span: number;
      if (from !== null && to !== null && to - from > gap * pace * 4 + 2) {
        // Too much room: keep the words together, next to the side they belong to.
        const turn = turnStarts ? Array.from({ length: gap }, (_, k) => last + 1 + k).findIndex((x) => turnStarts[x]) : -1;
        const after = turn < 0 ? gap : turn;
        for (let k = 0; k < gap; k++) {
          const at = k < after ? from + k * pace : to - (gap - k) * pace;
          out[last + 1 + k] = { s: at, e: at + pace * 0.9 };
        }
        if (i < n) out[i] = { s: times[match[i]].s, e: times[match[i]].e };
        last = i;
        continue;
      } else if (from !== null && to !== null) {
        start = from;
        span = Math.max(0, to - from);
      } else if (to !== null) {
        span = Math.min(to, gap * pace);
        start = to - span;
      } else {
        start = from ?? 0;
        span = gap * pace;
      }
      let at = start;
      for (let k = 0; k < gap; k++) {
        const d = (span * weights[k]) / total;
        out[last + 1 + k] = { s: at, e: at + d };
        at += d;
      }
    }
    if (i < n) out[i] = { s: times[match[i]].s, e: times[match[i]].e };
    last = i;
  }
  return out;
}

/**
 * A function that moves a time on one clock to the other, through words whose time is known on
 * both (for codings and quotes made before the text was linked to the audio).
 */
export function clockMap(before: Span[], after: Span[]): (t: number) => number {
  const pts: [number, number][] = [];
  before.forEach((b, i) => {
    const a = after[i];
    if (!a) return;
    pts.push([b.s, a.s], [b.e, a.e]);
  });
  pts.sort((x, y) => x[0] - y[0]);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [x, y] of pts) {
    if (xs.length && x <= xs[xs.length - 1]) continue;
    xs.push(x);
    ys.push(Math.max(y, ys.length ? ys[ys.length - 1] : -Infinity));
  }
  return (t: number) => {
    if (xs.length === 0) return Math.max(0, t);
    if (t <= xs[0]) return Math.max(0, ys[0] - (xs[0] - t));
    if (t >= xs[xs.length - 1]) return ys[ys.length - 1] + (t - xs[xs.length - 1]);
    let lo = 0;
    let hi = xs.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (xs[m] <= t) lo = m;
      else hi = m;
    }
    const f = (t - xs[lo]) / (xs[hi] - xs[lo]);
    return ys[lo] + f * (ys[hi] - ys[lo]);
  };
}
