// Editor behaviour that is not part of the document itself: highlights (uncertain words,
// the word being played, the loop range, hand-typed bracket notes) and the rule that a word
// someone has edited is no longer "uncertain".

import { Extension } from "@tiptap/core";
import { Fragment, Slice, type Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Mapping } from "@tiptap/pm/transform";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { BRACKET, formatClock } from "@/lib/transcript";
import { backchannelSaid, type TimingAttrs } from "./schema";

export interface Range {
  from: number;
  to: number;
}

export interface SearchState {
  query: string;
  wholeWord: boolean;
  hits: Range[];
  /** Index of the selected hit, or -1. */
  current: number;
}

interface HighlightState {
  showDoubts: boolean;
  threshold: number;
  active: Range | null;
  loop: Range | null;
  /** Turns that end at or before this time (seconds) have been checked against the audio. */
  reviewedUntil: number | null;
  search: SearchState;
  /** Doubts, bracket notes and checked turns; rebuilt when the text changes. */
  base: DecorationSet;
}

export type HighlightMeta = Partial<Pick<HighlightState, "showDoubts" | "threshold" | "active" | "loop" | "reviewedUntil">> & {
  searchQuery?: { query: string; wholeWord: boolean };
  searchCurrent?: number;
};

const NO_SEARCH: SearchState = { query: "", wholeWord: false, hits: [], current: -1 };

/** Every occurrence of the query in the text of the turns (case-insensitive). */
export function findHits(doc: PMNode, query: string, wholeWord: boolean): Range[] {
  const core = query.trim();
  if (!core) return [];
  const escaped = core.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(wholeWord ? `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])` : escaped, "giu");
  const hits: Range[] = [];
  doc.forEach((turn, offset) => {
    // A turn holds only text, so text offsets map directly to document positions.
    for (const m of turn.textContent.matchAll(re)) hits.push({ from: offset + 1 + m.index, to: offset + 1 + m.index + m[0].length });
  });
  return hits;
}

/** End time of a turn (the latest timed item in it), or null. */
export function turnEnd(turn: PMNode): number | null {
  let end: number | null = null;
  turn.descendants((node) => {
    const t = node.isText ? timingOf(node) : null;
    if (t && t.k !== "n") end = Math.max(end ?? 0, t.e);
  });
  return end;
}

export const highlightKey = new PluginKey<HighlightState>("highlights");
/** Transactions carrying this meta are programmatic and must not confirm words. */
export const SYSTEM = "system-change";

const NOTE_RE = new RegExp(BRACKET, "g");
const WORD_CHAR = /[\p{L}\p{N}'’-]/u;
const ONE_NOTE_RE = new RegExp(`^${BRACKET}$`);

function timingOf(node: PMNode): TimingAttrs | null {
  const mark = node.marks.find((m) => m.type.name === "timing");
  return mark ? (mark.attrs as TimingAttrs) : null;
}

function buildBase(doc: PMNode, showDoubts: boolean, threshold: number, reviewedUntil: number | null): DecorationSet {
  const decos: Decoration[] = [];
  if (reviewedUntil !== null) {
    doc.forEach((turn, offset) => {
      const end = turnEnd(turn);
      if (end !== null && end <= reviewedUntil + 0.01) decos.push(Decoration.node(offset, offset + turn.nodeSize, { class: "reviewed" }));
    });
  }
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const t = timingOf(node);
    if (t) {
      if (showDoubts && t.k === "w" && t.c < threshold) decos.push(Decoration.inline(pos, pos + node.nodeSize, { class: "doubt" }));
    } else {
      // Brackets typed by hand get the same look as inserted notes.
      for (const m of node.text.matchAll(NOTE_RE)) {
        decos.push(Decoration.inline(pos + m.index, pos + m.index + m[0].length, { class: "typed-note" }));
      }
    }
  });
  return DecorationSet.create(doc, decos);
}

function highlightPlugin(initial: { showDoubts: boolean; threshold: number }) {
  return new Plugin<HighlightState>({
    key: highlightKey,
    state: {
      init: (_, state) => ({
        ...initial,
        active: null,
        loop: null,
        reviewedUntil: null,
        search: NO_SEARCH,
        base: buildBase(state.doc, initial.showDoubts, initial.threshold, null),
      }),
      apply(tr, prev) {
        const meta = tr.getMeta(highlightKey) as HighlightMeta | undefined;
        let next = prev;
        if (meta) {
          const { searchQuery, searchCurrent, ...rest } = meta;
          next = { ...next, ...rest };
          if (searchQuery) {
            const hits = findHits(tr.doc, searchQuery.query, searchQuery.wholeWord);
            next = { ...next, search: { ...searchQuery, hits, current: hits.length ? 0 : -1 } };
          }
          if (searchCurrent !== undefined) next = { ...next, search: { ...next.search, current: searchCurrent } };
        }
        if (tr.docChanged && next.search.query && !meta?.searchQuery) {
          const hits = findHits(tr.doc, next.search.query, next.search.wholeWord);
          next = { ...next, search: { ...next.search, hits, current: Math.min(next.search.current, hits.length - 1) } };
        }
        if (tr.docChanged) {
          const map = (r: Range | null) => {
            if (!r) return null;
            const from = tr.mapping.map(r.from, 1);
            const to = tr.mapping.map(r.to, -1);
            return to > from ? { from, to } : null;
          };
          next = { ...next, active: meta && "active" in meta ? next.active : map(next.active), loop: meta && "loop" in meta ? next.loop : map(next.loop) };
        }
        const rebuild = tr.docChanged || (meta && ("showDoubts" in meta || "threshold" in meta || "reviewedUntil" in meta));
        if (rebuild) next = { ...next, base: buildBase(tr.doc, next.showDoubts, next.threshold, next.reviewedUntil) };
        return next;
      },
    },
    props: {
      decorations(state) {
        const s = highlightKey.getState(state);
        if (!s) return null;
        const extra: Decoration[] = [];
        const size = state.doc.content.size;
        if (s.loop && s.loop.to <= size) extra.push(Decoration.inline(s.loop.from, s.loop.to, { class: "looping" }));
        if (s.active && s.active.to <= size) extra.push(Decoration.inline(s.active.from, s.active.to, { class: "playing" }));
        s.search.hits.forEach((h, i) => {
          if (h.to <= size) extra.push(Decoration.inline(h.from, h.to, { class: i === s.search.current ? "search-hit current" : "search-hit" }));
        });
        return extra.length > 0 ? s.base.add(state.doc, extra) : s.base;
      },
    },
  });
}

/** After a person edits text inside a recognised word, the word counts as checked. */
export function confirmOnEdit() {
  return new Plugin({
    key: new PluginKey("confirm-on-edit"),
    appendTransaction(transactions, old, state) {
      const ranges: Range[] = [];
      for (const tr of transactions) {
        if (!tr.docChanged || tr.getMeta(SYSTEM) || tr.getMeta("history$")) continue;
        tr.steps.forEach((step, i) => {
          step.getMap().forEach((_os, _oe, newStart, newEnd) => {
            const rest = tr.mapping.slice(i + 1);
            ranges.push({ from: rest.map(newStart, -1), to: rest.map(newEnd, 1) });
          });
        });
      }
      if (ranges.length === 0) return null;
      // A word next to the edit is not edited: splitting or merging turns, giving a turn to another
      // speaker or typing a word before it leaves its text as it was, and it stays uncertain.
      const back = new Mapping(transactions.flatMap((tr) => tr.mapping.maps)).invert();
      const untouched = (node: PMNode, pos: number) => {
        const end = old.doc.content.size;
        const from = Math.max(0, Math.min(back.map(pos, -1), end));
        const to = Math.max(from, Math.min(back.map(pos + node.nodeSize, 1), end));
        let same = false;
        old.doc.nodesBetween(Math.max(0, from - 1), Math.min(end, to + 1), (before) => {
          if (before.isText && before.text === node.text && before.sameMarkup(node)) same = true;
          return !same;
        });
        return same;
      };
      const type = state.schema.marks.timing;
      let out: Transaction | null = null;
      const size = state.doc.content.size;
      for (const r of ranges) {
        const from = Math.max(0, Math.min(r.from, size));
        const to = Math.max(from, Math.min(r.to, size));
        state.doc.nodesBetween(Math.max(0, from - 1), Math.min(size, to + 1), (node, pos) => {
          if (!node.isText) return;
          const t = timingOf(node);
          if (t && t.k === "w" && t.c < 1 && !untouched(node, pos)) {
            out = (out ?? state.tr).addMark(pos, pos + node.nodeSize, type.create({ ...t, c: 1 }));
          }
        });
      }
      // Recorded in the same undo step as the edit (the history groups an appended transaction
      // with the one it follows), so undoing the correction makes the word uncertain again.
      // The time of a word that was just deleted waits for what is typed in its place: keep it.
      if (out) (out as Transaction).setStoredMarks(state.storedMarks).setMeta(SYSTEM, true);
      return out;
    },
  });
}

/** The turns of a slice, all of one speaker. */
export function withSpeaker(slice: Slice, speaker: string): Slice {
  const turns: PMNode[] = [];
  slice.content.forEach((n) => turns.push(n.type.name === "turn" ? n.type.create({ ...n.attrs, speaker }, n.content, n.marks) : n));
  return new Slice(Fragment.fromArray(turns), slice.openStart, slice.openEnd);
}

/**
 * Paragraphs pasted from elsewhere (Word, a web page) have no speaker. They belong to whoever's
 * turn they are pasted in; without this they, and the rest of that turn, which ends up in the
 * last of them, would go to the first speaker. Turns copied in the editor keep their own.
 */
export function pastedTurns() {
  let foreign = false;
  return new Plugin({
    key: new PluginKey("pasted-turns"),
    props: {
      transformPastedText: (text) => {
        foreign = true;
        return text;
      },
      transformPastedHTML: (html) => {
        foreign = !/\bdata-speaker=/.test(html);
        return html;
      },
      transformPasted: (slice, view) => {
        const here = foreign ? (view.state.selection.$from.node(1)?.attrs.speaker as string | undefined) : undefined;
        foreign = false;
        return here ? withSpeaker(slice, here) : slice;
      },
    },
  });
}

/**
 * Backspace at the start of a turn merges it with the turn above, Delete at the end with the one
 * below. A space goes between the two texts: "het?" and "Goed" would become one word, and "Goed"
 * would lose its place in the audio. Null when there is nothing to merge or no space is needed.
 */
export function mergeTurns(state: EditorState, key: string): Transaction | null {
  const { $from, empty } = state.selection;
  if (!empty || $from.depth !== 1) return null;
  const at = key === "Backspace" && $from.parentOffset === 0 ? $from.before() : key === "Delete" && $from.parentOffset === $from.parent.content.size ? $from.after() : -1;
  if (at < 0) return null;
  const { nodeBefore, nodeAfter } = state.doc.resolve(at);
  const [above, below] = [nodeBefore?.textContent, nodeAfter?.textContent];
  if (!above || !below || /\s$/.test(above) || /^\s/.test(below)) return null;
  return state.tr.insert(at - 1, state.schema.text(" ")).join(at + 1).scrollIntoView();
}

function mergeKeys() {
  return new Plugin({
    key: new PluginKey("merge-turns"),
    props: {
      handleKeyDown: (view, event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || view.composing) return false;
        const tr = mergeTurns(view.state, event.key);
        if (tr) view.dispatch(tr);
        return !!tr;
      },
    },
  });
}

export const Highlights = Extension.create<{ showDoubts: boolean; threshold: number }>({
  name: "highlights",
  addOptions() {
    return { showDoubts: true, threshold: 0.5 };
  },
  addProseMirrorPlugins() {
    return [highlightPlugin(this.options), confirmOnEdit(), pastedTurns(), mergeKeys()];
  },
});

// ------------------------------------------------------------------ queries

export interface TimedRange extends Range {
  s: number;
  e: number;
}

/** Every piece of text with an audio position, in document order. */
export function timedRanges(doc: PMNode): TimedRange[] {
  const out: TimedRange[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    const t = timingOf(node);
    if (t && (t.k === "w" || t.k === "f" || t.k === "b")) out.push({ from: pos, to: pos + node.nodeSize, s: t.s, e: t.e });
  });
  return out;
}

/** Index of the range that is being spoken at `time`, searching outward from `hint`. */
export function rangeAt(ranges: TimedRange[], time: number, hint: number): number {
  const n = ranges.length;
  if (n === 0) return -1;
  const hit = (i: number) => time >= ranges[i].s - 0.02 && time < Math.max(ranges[i].e, ranges[i].s + 0.12);
  let i = Math.max(0, Math.min(hint, n - 1));
  if (hit(i)) return i;
  // Playback usually moves forward a word at a time.
  for (let k = 1; k <= 4 && i + k < n; k++) if (hit(i + k)) return i + k;
  // Otherwise binary search on start time (ranges are nearly sorted by time).
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ranges[mid].s <= time) lo = mid;
    else hi = mid - 1;
  }
  for (let k = Math.max(0, lo - 6); k <= Math.min(n - 1, lo + 6); k++) if (hit(k)) return k;
  return -1;
}

/** Positions of uncertain words. */
export function doubts(doc: PMNode, threshold: number): Range[] {
  const out: Range[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    const t = timingOf(node);
    if (t && t.k === "w" && t.c < threshold) out.push({ from: pos, to: pos + node.nodeSize });
  });
  return out;
}

/** The timing mark at a document position, if any. */
export function timingAt(state: EditorState, pos: number): TimingAttrs | null {
  const size = state.doc.content.size;
  const $pos = state.doc.resolve(Math.max(0, Math.min(pos, size)));
  const node = $pos.nodeAfter?.isText ? $pos.nodeAfter : $pos.nodeBefore;
  return node ? timingOf(node) : null;
}

/**
 * The transaction that inserts an annotation at the selection, or null when "[inaudible]" would
 * replace text across a change of speaker (that would merge the turns). `time` is used when no
 * recognised text is near; `offset` turns transcript time into time in the original recording.
 */
export function tagInsertion(state: EditorState, tag: string, time: number, offset: number): Transaction | null {
  // "[onverstaanbaar]" replaces what is selected (the part nobody can make out) and gets
  // the time in the original recording, so it can be looked up later.
  const inaudible = /^\[(onverstaanbaar|inaudible)\]$/i.test(tag);
  // Any other tag never replaces what is selected (the "next doubt" key selects a whole
  // word): it goes right after it.
  let to = state.selection.to;
  const near = timingAt(state, inaudible && !state.selection.empty ? state.selection.from + 1 : to);
  // Never inside a word or another tag: a click on a word to hear it leaves the cursor in it.
  if (!inaudible || state.selection.empty) {
    const $to = state.doc.resolve(to);
    const inTag = $to.textOffset > 0 && $to.nodeAfter ? timingOf($to.nodeAfter) : null;
    if (inTag && inTag.k !== "w") to += $to.nodeAfter!.nodeSize;
    else {
      const text = $to.parent.textContent;
      let i = $to.parentOffset;
      if (i > 0 && WORD_CHAR.test(text[i - 1])) while (i < text.length && WORD_CHAR.test(text[i])) i++;
      to = $to.start() + i;
    }
  }
  const from = inaudible && !state.selection.empty ? state.selection.from : to;
  const $from = state.doc.resolve(from);
  if (inaudible && !($from.sameParent(state.doc.resolve(to)) && $from.parent.inlineContent)) return null;
  const before = from > 0 ? state.doc.textBetween(from - 1, from, "\n") : "\n";
  const after = to < state.doc.content.size ? state.doc.textBetween(to, to + 1, "\n") : "\n";
  const at = near ? (near.k === "n" || inaudible ? near.s : near.e) : time;
  const mark = state.schema.marks.timing.create({ s: at, e: at, c: 1, k: "n", sp: null });
  const text = inaudible ? `${tag.slice(0, -1)} ${formatClock(at + offset)}]` : tag;
  const parts = [];
  if (before.trim() !== "") parts.push(state.schema.text(" "));
  parts.push(state.schema.text(text, [mark]));
  // A space only before a following word, not before punctuation ("[lacht].").
  if (/^[\p{L}\p{N}[(]/u.test(after)) parts.push(state.schema.text(" "));
  // Continue typing as plain text, not inside the tag.
  return state.tr.replaceWith(from, to, parts).setStoredMarks([]).setMeta(SYSTEM, true).scrollIntoView();
}

/**
 * The transaction that makes the text between `from` and `to` (whole words within one turn) an
 * inline reply "[Name: …]" of speaker `sp`, or null when it holds no words. Annotations, pauses
 * and other replies in the selection are not part of the reply: they stay, right after it.
 * Fillers in it are left out.
 */
export function replyInsertion(state: EditorState, from: number, to: number, sp: string, nameOf: (id: string) => string): Transaction | null {
  const picked = state.doc.textBetween(from, to, " ");
  const inside: { node: PMNode; pos: number; t: TimingAttrs | null }[] = [];
  let before = 0;
  state.doc.nodesBetween(0, to, (node, pos) => {
    if (!node.isText) return;
    const t = timingOf(node);
    if (pos + node.nodeSize > from) inside.push({ node, pos, t });
    else if (t && t.k !== "n") before = Math.max(before, t.e);
  });
  // An inline reply that was given to the wrong person keeps its words (its speaker's name may
  // hold a colon).
  const reply = inside.find((x) => x.t?.k === "b")?.t;
  const again = ONE_NOTE_RE.test(picked) ? backchannelSaid(picked, reply?.sp ? nameOf(reply.sp) : "") : null;
  const said = (again ?? picked.replace(NOTE_RE, " ")).replace(/\s+/g, " ").trim();
  if (!said) return null;
  // The reply's audio: from its first to its last recognised word; typed text takes the
  // position of the word before it.
  let s = Infinity;
  let e = -Infinity;
  const kept: PMNode[] = [];
  for (const { node, pos, t } of inside) {
    if (t && (t.k === "w" || t.k === "f" || (t.k === "b" && again !== null))) {
      s = Math.min(s, t.s);
      e = Math.max(e, t.e);
    }
    if (again !== null || t?.k === "f" || !node.text) continue;
    const part = node.text.slice(Math.max(0, from - pos), to - pos);
    for (const m of part.matchAll(NOTE_RE)) kept.push(state.schema.text(m[0], node.marks));
  }
  if (!Number.isFinite(s)) s = e = before;
  const mark = state.schema.marks.timing.create({ s, e, c: 1, k: "b", sp } satisfies TimingAttrs);
  const parts = [state.schema.text(`[${nameOf(sp)}: ${said}]`, [mark])];
  for (const k of kept) parts.push(state.schema.text(" "), k);
  return state.tr.replaceWith(from, to, parts);
}

/** Audio span covered by a selection: first to last timed text inside it. */
export function selectionSpan(state: EditorState): { s: number; e: number; from: number; to: number } | null {
  const { from, to } = state.selection;
  if (from === to) return null;
  let s = Infinity;
  let e = -Infinity;
  let first = to;
  let last = from;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText) return;
    const t = timingOf(node);
    if (t && (t.k === "w" || t.k === "f" || t.k === "b")) {
      s = Math.min(s, t.s);
      e = Math.max(e, t.e);
      first = Math.min(first, pos);
      last = Math.max(last, pos + node.nodeSize);
    }
  });
  return Number.isFinite(s) && e > s ? { s, e, from: first, to: last } : null;
}

/** `from`..`to` widened to whole words: a selection that starts or ends halfway through a word is a slip. */
export function wholeWords(doc: PMNode, from: number, to: number): Range {
  const grow = (pos: number, dir: -1 | 1) => {
    const $pos = doc.resolve(pos);
    const text = $pos.parent.textContent;
    let i = $pos.parentOffset;
    const word = (c: string | undefined) => !!c && WORD_CHAR.test(c);
    // Only when the selection really ends inside a word: a double-click selects "word " with
    // the space after it, which must not pull in the next word.
    if (dir < 0 && word(text[i])) while (i > 0 && word(text[i - 1])) i--;
    if (dir > 0 && word(text[i - 1])) while (i < text.length && word(text[i])) i++;
    return $pos.start() + i;
  };
  return from === to ? { from, to } : { from: grow(from, -1), to: grow(to, 1) };
}

/** Number of sentences in a piece of text: "Ja, klopt." is one, "Ja. Dat klopt." two. */
/** Titles, initials and common abbreviations whose period does not end a sentence. */
const NON_BREAKING_DOTS = [
  /\b(?:dr|mr|mrs|ms|prof|st|sr|jr|rev|dhr|mevr|mw|ir|ing|drs|ds|hr|fr|ph\.d)\.(?=\s+\S)/gi,
  /(?:\b\p{L}\.){2,}(?=\s+\S)/gu,
  /\b(?:bijv|bv|ca|nr|no|vs|fig|vol|nl|bzw)\.(?=\s+\S)/gi,
  /\b(?:[Ee]tc|[Ee]nz|[Uu]sw)\.(?=\s+\p{Ll})/gu,
  /\b(?!I\.)\p{Lu}\.(?=\s+\p{Lu})/gu,
];

/** Number of sentences in a selection (used to tell a short inline reply apart from a full turn). */
export function sentenceCount(text: string): number {
  let clean = text.trim();
  for (const re of NON_BREAKING_DOTS) clean = clean.replace(re, (m) => m.replace(/\./g, ""));
  return clean.split(/(?<=[.!?…])\s+/).filter((s) => /[\p{L}\p{N}]/u.test(s)).length;
}

/**
 * The selected words as a short phrase, for example to start a pseudonym rule with: whole words
 * within one turn, without the punctuation around them. Empty when nothing is selected, the
 * selection spans turns, holds a bracketed tag or is longer than `max` words.
 */
export function selectedPhrase(state: EditorState, max = 5): string {
  const { from, to } = state.selection;
  if (from === to || state.doc.resolve(from).parent !== state.doc.resolve(to).parent) return "";
  const r = wholeWords(state.doc, from, to);
  const text = state.doc
    .textBetween(r.from, r.to, " ")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .replace(/\s+/g, " ");
  if (!text || /[[\]]/.test(text) || text.split(" ").length > max) return "";
  return text;
}

// ------------------------------------------------------------------ pseudonyms in the text
// Every match of a rule is shown as its pseudonym, in a distinct style, with the original as a
// tooltip. The text itself is not changed (that only happens on export). When the cursor or the
// selection touches a match while the person is working in the text, the original is shown
// instead, so it can be read and edited. While they work elsewhere (typing a new rule in the
// panel, with the word still selected in the text), the pseudonym shows at once.

export interface PseudonymRule {
  find: string;
  replace: string;
}

type Match = Range & { replace: string };

interface PseudonymState {
  on: boolean;
  rules: PseudonymRule[];
  /** Tooltip text for a pseudonym, given the original text. */
  label: (original: string) => string;
  matches: Match[];
  /** The match the arrows in the panel jumped to: highlighted, but still shown as pseudonym. */
  current: Range | null;
  /** Whether the text has the keyboard focus; only then does the selection reveal originals. */
  focused: boolean;
  decos: DecorationSet;
}

export type PseudonymMeta = Partial<Pick<PseudonymState, "on" | "rules" | "label" | "current" | "focused">>;

export const pseudonymKey = new PluginKey<PseudonymState>("pseudonyms");

/** Same matching as the export: whole words, case-insensitive, longest rule first, no overlaps. */
export function pseudonymMatches(doc: PMNode, rules: PseudonymRule[]): Match[] {
  const out: Match[] = [];
  const res = rules
    .map((r) => ({ rule: r, re: pseudonymRegex(r.find) }))
    .filter((x): x is { rule: PseudonymRule; re: RegExp } => x.re !== null);
  if (res.length === 0) return out;
  doc.forEach((turn, offset) => {
    const text = turn.textContent;
    const taken: [number, number][] = [];
    for (const { rule, re } of res) {
      for (const m of text.matchAll(re)) {
        const a = m.index;
        const b = a + m[0].length;
        if (taken.some(([x, y]) => a < y && b > x)) continue;
        taken.push([a, b]);
        out.push({ from: offset + 1 + a, to: offset + 1 + b, replace: rule.replace });
      }
    }
  });
  return out.sort((x, y) => x.from - y.from);
}

function pseudonymRegex(term: string): RegExp | null {
  const core = term.trim();
  if (!core) return null;
  const escaped = core.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "giu");
}

/** True when the selection touches the match (the cursor right before or after it counts). */
function touches(m: Range, from: number, to: number): boolean {
  return from <= m.to && to >= m.from;
}

function buildPseudonyms(state: EditorState, s: Pick<PseudonymState, "on" | "matches" | "label" | "current" | "focused">): DecorationSet {
  const cur = s.current;
  const isCurrent = (m: Range) => !!cur && m.from === cur.from && m.to === cur.to;
  if (!s.on) {
    // Pseudonyms switched off: a jump still marks the original it landed on.
    return cur && cur.to <= state.doc.content.size ? DecorationSet.create(state.doc, [Decoration.inline(cur.from, cur.to, { class: "search-hit current" })]) : DecorationSet.empty;
  }
  const { from, to } = state.selection;
  const decos: Decoration[] = [];
  // A jump to a term that is not (yet) a rule, as the pseudonymisation check makes: mark the original.
  if (cur && cur.to <= state.doc.content.size && !s.matches.some(isCurrent)) {
    decos.push(Decoration.inline(cur.from, cur.to, { class: "search-hit current" }));
  }
  if (s.matches.length === 0) return DecorationSet.create(state.doc, decos);
  for (const m of s.matches) {
    if (s.focused && !isCurrent(m) && touches(m, from, to)) {
      decos.push(Decoration.inline(m.from, m.to, { class: "anon-editing" }));
      continue;
    }
    const original = state.doc.textBetween(m.from, m.to);
    decos.push(Decoration.inline(m.from, m.to, { class: "anon-hidden" }));
    decos.push(
      Decoration.widget(
        m.from,
        (view, getPos) => {
          const chip = document.createElement("span");
          chip.className = (m.replace ? "anon-chip" : "anon-chip removed") + (isCurrent(m) ? " current" : "");
          chip.textContent = m.replace || "—";
          chip.title = s.label(original);
          chip.contentEditable = "false";
          // Clicking the pseudonym puts the cursor at the end of the original, which reveals it.
          chip.addEventListener("mousedown", (e) => {
            const pos = getPos();
            if (pos === undefined) return;
            e.preventDefault();
            const end = Math.min(pos + (m.to - m.from), view.state.doc.content.size);
            view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)));
            view.focus();
          });
          return chip;
        },
        { side: -1, ignoreSelection: true, key: `anon-${m.replace}-${original}${isCurrent(m) ? "-current" : ""}` },
      ),
    );
  }
  return DecorationSet.create(state.doc, decos);
}

function pseudonymPlugin() {
  return new Plugin<PseudonymState>({
    key: pseudonymKey,
    state: {
      init: () => ({ on: false, rules: [], label: (t) => t, matches: [], current: null, focused: false, decos: DecorationSet.empty }),
      apply(tr, prev, old, state) {
        const meta = tr.getMeta(pseudonymKey) as PseudonymMeta | undefined;
        if (!meta && !tr.docChanged && !tr.selectionSet) return prev;
        let next = { ...prev, ...meta };
        // The jump highlight lasts until the person edits or really moves the cursor (focus changes
        // re-read the same selection from the page; those keep it).
        const moved = tr.selectionSet && !tr.selection.eq(old.selection);
        if (!(meta && "current" in meta) && (tr.docChanged || moved)) next = { ...next, current: null };
        if (meta?.rules || tr.docChanged) next = { ...next, matches: pseudonymMatches(tr.doc, next.rules) };
        return { ...next, decos: buildPseudonyms(state, next) };
      },
    },
    props: {
      decorations: (state) => pseudonymKey.getState(state)?.decos ?? null,
      handleDOMEvents: {
        focus: (view) => {
          view.dispatch(view.state.tr.setMeta(pseudonymKey, { focused: true }).setMeta("addToHistory", false));
          return false;
        },
        blur: (view) => {
          view.dispatch(view.state.tr.setMeta(pseudonymKey, { focused: false }).setMeta("addToHistory", false));
          return false;
        },
      },
    },
  });
}

export const Pseudonyms = Extension.create({
  name: "pseudonyms",
  addProseMirrorPlugins() {
    return [pseudonymPlugin()];
  },
});
