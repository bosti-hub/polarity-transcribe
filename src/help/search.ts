// Searching the manual: title first, then keywords and summary, then the text itself.

import type { Language } from "@/lib/types";
import { CATEGORIES } from "./categories";
import { plainOf, textOf } from "./registry";
import type { Registry, Topic } from "./registry";

/** Lowercase without accents, so "pseudoniem" finds "Pseudoniemen" and "cafe" finds "café". */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export interface SearchHit {
  topic: Topic;
  score: number;
  /** A short piece of the text around the first match, when the match was in the body. */
  snippet?: string;
}

function snippetAround(text: string, folded: string, word: string): string | undefined {
  const at = folded.indexOf(word);
  if (at < 0) return undefined;
  const from = Math.max(0, at - 50);
  const to = Math.min(text.length, at + word.length + 90);
  return (from > 0 ? "…" : "") + text.slice(from, to).replace(/\s+/g, " ").trim() + (to < text.length ? "…" : "");
}

/** Topics matching every word of the query, best first. An empty query matches nothing. `ui`
 * gives an interface label by its key, so labels are found and shown in snippets. */
export function searchTopics(registry: Registry, lang: Language, query: string, ui?: (key: string) => string): SearchHit[] {
  const words = fold(query)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0);
  if (words.length === 0) return [];
  const categoryRank = new Map(CATEGORIES.map((c, i) => [c.id, i]));
  const hits: SearchHit[] = [];
  for (const topic of registry.topics) {
    const text = textOf(topic, lang);
    const title = fold(text.title);
    const keywords = fold(text.keywords.join(" "));
    const summary = fold(text.summary);
    const bodyRaw = plainOf(topic, lang, ui);
    const body = fold(bodyRaw);
    let score = 0;
    let snippet: string | undefined;
    let all = true;
    for (const w of words) {
      let s = 0;
      if (title.includes(w)) s += title.startsWith(w) ? 12 : 10;
      if (keywords.includes(w)) s += 6;
      if (summary.includes(w)) s += 4;
      if (body.includes(w)) {
        s += 1;
        if (!snippet && s === 1) snippet = snippetAround(bodyRaw, body, w);
      }
      if (s === 0) {
        all = false;
        break;
      }
      score += s;
    }
    if (all) hits.push({ topic, score, snippet });
  }
  return hits.sort((a, b) => b.score - a.score || (categoryRank.get(a.topic.category) ?? 99) - (categoryRank.get(b.topic.category) ?? 99) || a.topic.order - b.topic.order);
}
