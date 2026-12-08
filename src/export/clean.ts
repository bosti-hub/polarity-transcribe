// A clean reading version of a verbatim transcript: no filler words, no pause tags and no
// listening sounds of the other speaker. Annotations such as [lacht] stay. Punctuation that
// was attached to a removed filler moves to the previous word, and a sentence that began with
// a filler starts with a capital again.

import type { Item, Paragraph, Transcript } from "../lib/types";

const SENTENCE_END = /[.?!…]["”’')\]»]*$/;

function capitalise(text: string): string {
  const i = text.search(/\p{L}/u);
  return i < 0 ? text : text.slice(0, i) + text[i].toUpperCase() + text.slice(i + 1);
}

function cleanParagraph(p: Paragraph): Paragraph | null {
  const out: Item[] = [];
  let capitalNext = false;
  let atStart = true;
  for (const item of p.items) {
    if (item.k === "p" || item.k === "b") continue;
    if (item.k === "w" && item.f) {
      const punct = item.t.match(/[.?!…]+$/)?.[0];
      const lastWord = [...out].reverse().find((x) => x.k === "w");
      if (punct && lastWord && lastWord.k === "w" && !SENTENCE_END.test(lastWord.t)) {
        lastWord.t = lastWord.t.replace(/[,;:]$/, "") + punct;
      }
      // A filler that opened a sentence: the next word opens it now.
      if (atStart || (lastWord?.k === "w" && SENTENCE_END.test(lastWord.t))) capitalNext = true;
      continue;
    }
    if (item.k === "w") {
      const word = { ...item, t: capitalNext ? capitalise(item.t) : item.t };
      capitalNext = false;
      out.push(word);
      atStart = false;
    } else {
      out.push(item);
    }
  }
  if (!out.some((x) => x.k === "w" || x.k === "n")) return null;
  const words = out.filter((x): x is Extract<Item, { k: "w" }> => x.k === "w");
  const start = words.length > 0 ? Math.min(...words.map((w) => w.s)) : p.start;
  const end = words.length > 0 ? Math.max(...words.map((w) => w.e)) : p.end;
  return { ...p, start, end, items: out };
}

export function cleanTranscript(t: Transcript): Transcript {
  const cleaned = t.paragraphs.map(cleanParagraph).filter((p): p is Paragraph => p !== null);
  // Dropping a filler-only turn can leave two turns of the same speaker next to each other: merge them.
  const merged: Paragraph[] = [];
  for (const p of cleaned) {
    const prev = merged[merged.length - 1];
    if (prev && prev.speaker === p.speaker) {
      prev.end = Math.max(prev.end, p.end);
      prev.items = [...prev.items, ...p.items];
    } else {
      merged.push({ ...p, items: [...p.items] });
    }
  }
  return { ...t, paragraphs: merged };
}
