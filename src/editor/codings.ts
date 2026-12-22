// Coded passages shown in the transcript: a tint and a line under the words, in the code's
// colour (a dashed line for a language model's proposals). Codings are anchored in audio time,
// so they are drawn on the words spoken in their span and survive edits to the text.

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import { BRACKET } from "@/lib/transcript";

export interface CodedSpan {
  id: string;
  s: number;
  e: number;
  color: string;
  /** A proposal waiting for the researcher. */
  proposed?: boolean;
  /** The code's name. */
  label: string;
}

interface CodingState {
  on: boolean;
  spans: CodedSpan[];
  /** Spans drawn stronger: the passages at the cursor. */
  active: string[];
  decos: DecorationSet;
}

export const codingKey = new PluginKey<CodingState>("codings");

/** Text with a word's timing, in document order. */
function timedWords(doc: PMNode): { from: number; to: number; mid: number; turn: number }[] {
  const out: { from: number; to: number; mid: number; turn: number }[] = [];
  doc.forEach((turn, offset, index) => {
    turn.descendants((node, pos) => {
      if (!node.isText) return;
      const mark = node.marks.find((m) => m.type.name === "timing");
      if (!mark) return;
      const { s, e, k } = mark.attrs as { s: number; e: number; k: string };
      if (k !== "w" && k !== "f" && k !== "b") return;
      const from = offset + 1 + pos;
      out.push({ from, to: from + node.nodeSize, mid: (s + e) / 2, turn: index });
    });
  });
  return out;
}

/** One decoration per run of words a span covers within a turn, so the spaces between are tinted too. */
export function buildCodings(doc: PMNode, spans: CodedSpan[], active: string[] = []): DecorationSet {
  if (spans.length === 0) return DecorationSet.empty;
  const words = timedWords(doc);
  const decos: Decoration[] = [];
  // Codings first, so they sit under the proposals.
  const ordered = [...spans].sort((a, b) => Number(!!a.proposed) - Number(!!b.proposed));
  for (const span of ordered) {
    let run: { from: number; to: number; turn: number } | null = null;
    const flush = () => {
      if (!run) return;
      decos.push(
        Decoration.inline(run.from, run.to, {
          class: (span.proposed ? "coded proposed" : "coded") + (active.includes(span.id) ? " active" : ""),
          style: `--code: ${span.color}`,
          // Not a title: a screen reader would read the code's name instead of the words.
          "data-code": span.label,
        }),
      );
      run = null;
    };
    for (const w of words) {
      const inside = w.mid >= span.s - 0.01 && w.mid <= span.e + 0.01;
      if (!inside) {
        if (run) flush();
        continue;
      }
      if (run && run.turn === w.turn) run.to = w.to;
      else {
        flush();
        run = { from: w.from, to: w.to, turn: w.turn };
      }
    }
    flush();
  }
  return DecorationSet.create(doc, decos);
}

function codingPlugin() {
  return new Plugin<CodingState>({
    key: codingKey,
    state: {
      init: () => ({ on: true, spans: [], active: [], decos: DecorationSet.empty }),
      apply(tr, prev, _old, state: EditorState) {
        const meta = tr.getMeta(codingKey) as Partial<Pick<CodingState, "on" | "spans" | "active">> | undefined;
        if (!meta && !tr.docChanged) return prev;
        const next = { ...prev, ...meta };
        if (!next.on) return { ...next, decos: DecorationSet.empty };
        // Typing keeps the decorations in place; a new list of spans rebuilds them.
        if (!meta) return { ...next, decos: prev.decos.map(tr.mapping, tr.doc) };
        return { ...next, decos: buildCodings(state.doc, next.spans, next.active) };
      },
    },
    props: {
      decorations: (state) => codingKey.getState(state)?.decos ?? null,
    },
  });
}

export const Codings = Extension.create({
  name: "codings",
  addProseMirrorPlugins() {
    return [codingPlugin()];
  },
});

const TAG_RE = new RegExp(BRACKET, "g");

/**
 * The words of the document with the middle of their audio time, sorted by time. Typed words
 * without a time get the position reached so far, as when the text is saved (`fromDoc`).
 */
export function wordIndex(doc: PMNode): { mid: number; text: string }[] {
  const out: { mid: number; text: string }[] = [];
  let clock = 0;
  doc.forEach((turn) => {
    let at: number | null = null;
    const early: string[] = [];
    turn.forEach((node) => {
      const mark = node.marks.find((m) => m.type.name === "timing");
      if (!mark) {
        const text = (node.text ?? "").replace(TAG_RE, " ").trim();
        if (text && at === null) early.push(text);
        else if (text) out.push({ mid: at!, text });
        return;
      }
      const { s, e, k } = mark.attrs as { s: number; e: number; k: string };
      if (k === "n") return;
      for (const text of early.splice(0)) out.push({ mid: s, text });
      if (k !== "p") out.push({ mid: (s + e) / 2, text: node.text ?? "" });
      if (k !== "b") at = e;
      else at ??= s;
      clock = Math.max(clock, e);
    });
    for (const text of early) out.push({ mid: clock, text });
  });
  return out.sort((a, b) => a.mid - b.mid);
}

/** The words spoken between `s` and `e`, from a word index. */
export function passageFrom(index: { mid: number; text: string }[], s: number, e: number): string {
  let lo = 0;
  let hi = index.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (index[m].mid < s - 0.01) lo = m + 1;
    else hi = m;
  }
  const out: string[] = [];
  for (let i = lo; i < index.length && index[i].mid <= e + 0.01; i++) out.push(index[i].text.trim());
  return out.filter(Boolean).join(" ");
}

/**
 * The audio time of the word at a position in the document (the middle of the word), or null
 * between turns. At a space, the word before it counts, else the one after.
 */
export function timeAt(doc: PMNode, pos: number): number | null {
  if (pos < 0 || pos > doc.content.size) return null;
  const $pos = doc.resolve(pos);
  const timed = (node: PMNode | null | undefined) => {
    const mark = node?.marks.find((m) => m.type.name === "timing");
    if (!mark) return null;
    const { s, e, k } = mark.attrs as { s: number; e: number; k: string };
    return k === "w" || k === "f" || k === "b" ? (s + e) / 2 : null;
  };
  return timed($pos.nodeAfter) ?? timed($pos.nodeBefore);
}

/** The spans drawn on the word spoken at `t` (the same test as the decorations use). */
export function spansAt<T extends { s: number; e: number }>(spans: T[], t: number): T[] {
  return spans.filter((x) => t >= x.s - 0.01 && t <= x.e + 0.01);
}
