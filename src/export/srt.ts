import type { Paragraph, Transcript } from "../lib/types";
import { itemText, speakerName } from "../lib/transcript";
import { labelsTurns } from "./common";

/** Subtitle limits, after common broadcast and streaming style guides. */
export const MAX_LINES = 2;
/** Characters (not bytes) per line, the speaker's name included. */
export const MAX_LINE_CHARS = 42;
export const MAX_CUE_SECONDS = 7;
export const MIN_CUE_SECONDS = 1;
/** Reading speed a viewer can follow. */
export const MAX_CHARS_PER_SECOND = 20;
/** Space kept between two cues when one is stretched: two frames at 25 fps. */
export const MIN_GAP_MS = 80;

/** A word, listening sound or note with its time in milliseconds. */
interface Token {
  text: string;
  start: number;
  end: number;
}

/** What goes into one cue before timing is fixed. `prefix` is the speaker's name when shown in the text. */
interface Draft {
  tokens: Token[];
  prefix: string;
  speaker: string;
  first: boolean;
}

export interface Cue {
  start: number;
  end: number;
  speaker: string;
  /** The text as shown, lines joined with "\n"; with the speaker's name in front when asked for (SRT). */
  text: string;
  /** Whether this cue opens a speaker turn. */
  first: boolean;
}

const length = (s: string) => Array.from(s).length;

/**
 * Splits text over at most two lines of MAX_LINE_CHARS, at a space, as even as possible. A break
 * after punctuation is preferred, and the bottom line may be a little longer. Returns null when it
 * does not fit and `strict` is set; otherwise the least bad break.
 */
export function breakLines(text: string, strict = true): string[] | null {
  if (length(text) <= MAX_LINE_CHARS) return [text];
  const words = text.split(" ");
  let best: { lines: string[]; score: number; fits: boolean } | null = null;
  for (let i = 1; i < words.length; i++) {
    const top = words.slice(0, i).join(" ");
    const bottom = words.slice(i).join(" ");
    const a = length(top);
    const b = length(bottom);
    const fits = a <= MAX_LINE_CHARS && b <= MAX_LINE_CHARS;
    // Lines that do not fit are only a last resort, ranked by how far they overshoot.
    const score = fits ? Math.abs(a - b) + (a > b ? 2 : 0) - (/[,.;:!?…)\]"”’]$/.test(top) ? 6 : 0) : 1000 + Math.max(a, b);
    if (!best || score < best.score) best = { lines: [top, bottom], score, fits };
  }
  if (best?.fits) return best.lines;
  return strict ? null : (best?.lines ?? [text]);
}

const joinText = (d: { prefix: string; tokens: Token[] }) => d.prefix + d.tokens.map((t) => t.text).join(" ");

/** Whether the text would still fit two lines. */
const fitsLines = (text: string) => breakLines(text) !== null;

/**
 * Splits a run of tokens (one turn without pauses) into drafts that fit two lines and
 * MAX_CUE_SECONDS. A single word that is too long still gets a cue of its own.
 */
function chunk(tokens: Token[], prefix: string, speaker: string, firstOfTurn: boolean): Draft[] {
  const drafts: Draft[] = [];
  let current: Draft | null = null;
  for (const token of tokens) {
    if (current) {
      const tooLong = token.end - current.tokens[0].start > MAX_CUE_SECONDS * 1000;
      if (tooLong || !fitsLines(joinText({ prefix: current.prefix, tokens: [...current.tokens, token] }))) current = null;
    }
    if (!current) {
      current = { tokens: [], prefix: drafts.length === 0 && firstOfTurn ? prefix : "", speaker, first: drafts.length === 0 && firstOfTurn };
      drafts.push(current);
    }
    current.tokens.push(token);
  }
  // A word or two left over at the end ("it?" for 0.4 s) is hard to read: the cue before gives up
  // words from its end while both still fit and the cue before keeps more than one word.
  const span = (ts: Token[]) => ts[ts.length - 1].end - ts[0].start;
  for (let i = drafts.length - 1; i > 0; i--) {
    const prev = drafts[i - 1];
    const next = drafts[i];
    while (span(next.tokens) < MIN_CUE_SECONDS * 1000 && prev.tokens.length > 1) {
      const moved = [prev.tokens[prev.tokens.length - 1], ...next.tokens];
      if (!fitsLines(joinText({ prefix: next.prefix, tokens: moved })) || span(moved) > MAX_CUE_SECONDS * 1000) break;
      prev.tokens.pop();
      next.tokens = moved;
    }
  }
  return drafts;
}

/**
 * Splits one paragraph into drafts. Pauses end the current cue and are not shown; notes have no
 * reliable timing and join the word they follow (or the next one when they open the paragraph).
 */
function paragraphDrafts(p: Paragraph, transcript: Transcript, prefix: string): Draft[] {
  const speaker = speakerName(transcript, p.speaker);
  const segments: Token[][] = [[]];
  const leadingNotes: string[] = [];
  let last: Token | undefined;
  let hadTimed = false;

  for (const item of p.items) {
    if (item.k === "p") {
      if (segments[segments.length - 1].length > 0) segments.push([]);
      // Do not attach a note after a pause onto the cue that ended before the pause.
      last = undefined;
      continue;
    }
    const text = itemText(item, transcript);
    if (item.k === "n") {
      if (last) last.text += ` ${text}`;
      else leadingNotes.push(text);
      continue;
    }
    last = { text: leadingNotes.length ? `${leadingNotes.splice(0).join(" ")} ${text}` : text, start: Math.round(item.s * 1000), end: Math.round(item.e * 1000) };
    hadTimed = true;
    segments[segments.length - 1].push(last);
  }

  if (!hadTimed) {
    // Only notes: one cue over the whole turn.
    if (leadingNotes.length === 0) return [];
    const note: Token = { text: leadingNotes.join(" "), start: Math.round(p.start * 1000), end: Math.round(p.end * 1000) };
    return chunk([note], prefix, speaker, true);
  }
  if (leadingNotes.length > 0) {
    // Trailing note after a final pause: attach to the last spoken token so nothing is dropped.
    const prevSeg = [...segments].reverse().find((s) => s.length > 0);
    const tail = prevSeg?.[prevSeg.length - 1];
    if (tail) tail.text += ` ${leadingNotes.join(" ")}`;
  }

  const drafts: Draft[] = [];
  for (const segment of segments) {
    if (segment.length > 0) drafts.push(...chunk(segment, prefix, speaker, drafts.length === 0));
  }
  return drafts;
}

/**
 * Splits a cue that is read too fast where one side becomes readable, preferring a break after
 * punctuation. Returns null when no split helps.
 */
function splitFast(d: Draft): [Draft, Draft] | null {
  const { tokens } = d;
  let best: { k: number; penalty: number } | null = null;
  const span = (ts: Token[]) => ts[ts.length - 1].end - ts[0].start;
  for (let k = 1; k < tokens.length; k++) {
    const left = { prefix: d.prefix, tokens: tokens.slice(0, k) };
    const right = { prefix: "", tokens: tokens.slice(k) };
    // Each half keeps at least a second of speech. The left half cannot stretch (the right one
    // follows at once), so without this a fast cue was peeled into one-word cues of 0.2 s.
    if (span(left.tokens) < MIN_CUE_SECONDS * 1000 || span(right.tokens) < MIN_CUE_SECONDS * 1000) continue;
    const speeds = [left, right].map((h) => length(joinText(h)) / Math.max(0.001, (h.tokens[h.tokens.length - 1].end - h.tokens[0].start) / 1000));
    if (Math.min(...speeds) > MAX_CHARS_PER_SECOND) continue;
    // Few characters read too fast, and a natural place to break, win.
    const excess = speeds.reduce((sum, v, i) => sum + Math.max(0, v - MAX_CHARS_PER_SECOND) * (i === 0 ? length(joinText(left)) : length(joinText(right))), 0);
    const penalty = excess - (/[,.;:!?…]$/.test(tokens[k - 1].text) ? 50 : 0);
    if (!best || penalty < best.penalty) best = { k, penalty };
  }
  if (!best) return null;
  return [
    { ...d, tokens: tokens.slice(0, best.k) },
    { ...d, tokens: tokens.slice(best.k), prefix: "", first: false },
  ];
}

/**
 * Cues of the whole transcript in milliseconds, monotonic and non-overlapping. Each cue lasts at
 * least MIN_CUE_SECONDS and is stretched into the silence that follows when it would be read too
 * fast; one that is still too fast is split. `prefixTurns` puts the speaker's name in the text.
 */
export function buildCues(transcript: Transcript, prefixTurns: boolean): Cue[] {
  const drafts: Draft[] = [];
  for (const p of transcript.paragraphs) {
    drafts.push(...paragraphDrafts(p, transcript, prefixTurns ? `${speakerName(transcript, p.speaker)}: ` : ""));
  }

  const out: Cue[] = [];
  let previousEnd = 0;
  for (let i = 0; i < drafts.length; i++) {
    const d = drafts[i];
    const start = Math.max(d.tokens[0].start, previousEnd);
    const speechEnd = Math.min(Math.max(...d.tokens.map((t) => t.end)), start + MAX_CUE_SECONDS * 1000);
    const chars = length(joinText(d));
    // Room to stretch: up to the longest cue, and short of the next one by a small gap.
    const next = drafts[i + 1];
    const room = Math.min(start + MAX_CUE_SECONDS * 1000, next ? next.tokens[0].start - MIN_GAP_MS : Infinity);
    const wanted = Math.max(MIN_CUE_SECONDS * 1000, Math.ceil((chars / MAX_CHARS_PER_SECOND) * 1000));
    const end = Math.max(speechEnd, Math.min(start + wanted, room), start + 1);

    if (chars / ((end - start) / 1000) > MAX_CHARS_PER_SECOND && d.tokens.length > 1 && end - start >= 2 * MIN_CUE_SECONDS * 1000) {
      const halves = splitFast(d);
      if (halves) {
        drafts.splice(i, 1, ...halves);
        i--;
        continue;
      }
    }

    const text = (breakLines(joinText(d), false) ?? [joinText(d)]).join("\n");
    out.push({ start, end, speaker: d.speaker, first: d.first, text });
    previousEnd = end;
  }
  return out;
}

/** 3723.5 → "01:02:03,500" */
function srtTime(ms: number): string {
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms % 1000, 3)}`;
}

/** SubRip subtitles: numbered cues; the speaker's name opens each turn (when there are several). */
export function toSrt(transcript: Transcript): string {
  return buildCues(transcript, labelsTurns(transcript))
    .map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`)
    .join("\n");
}

/** WebVTT subtitles with voice tags when there are multiple speakers. */
export function toVtt(transcript: Transcript): string {
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const time = (ms: number) => srtTime(ms).replace(",", ".");
  const named = labelsTurns(transcript);
  const cues = buildCues(transcript, false).map((c) => {
    const body = escape(c.text);
    return `${time(c.start)} --> ${time(c.end)}\n${named ? `<v ${escape(c.speaker)}>${body}` : body}\n`;
  });
  return ["WEBVTT\n", ...cues].join("\n");
}
