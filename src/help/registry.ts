// The manual as data: every file in `content/` is `<topic-id>.<nl|en>.md`. Adding a topic is adding
// those two files; nothing else needs to change. See docs/HELP-AUTHORING.md.

import type { Language } from "@/lib/types";
import { CATEGORIES } from "./categories";
import { parseBlocks, plainBlocks, splitFrontMatter, splitList } from "./parse";
import type { Block } from "./parse";

export interface TopicText {
  title: string;
  summary: string;
  keywords: string[];
  body: string;
}

export interface Topic {
  id: string;
  category: string;
  order: number;
  /** Topics worth reading next (from either language's file). */
  related: string[];
  text: Partial<Record<Language, TopicText>>;
}

export interface Registry {
  topics: Topic[];
  byId: Map<string, Topic>;
  /** Problems found while reading the files; the tests require this to be empty. */
  errors: string[];
}

const FILE = /(?:^|\/)([a-z0-9][a-z0-9-]*)\.(nl|en)\.md$/;

export function buildRegistry(files: Record<string, string>): Registry {
  const errors: string[] = [];
  const topics = new Map<string, Topic>();
  const categoryIds = new Set(CATEGORIES.map((c) => c.id));

  for (const [path, raw] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    const m = FILE.exec(path);
    if (!m) {
      errors.push(`${path}: the file name must be <topic-id>.<nl|en>.md (lowercase letters, digits, hyphens)`);
      continue;
    }
    const id = m[1];
    const lang = m[2] as Language;
    const { meta, body } = splitFrontMatter(raw);
    for (const field of ["title", "category", "order", "summary"]) {
      if (!meta[field]) errors.push(`${path}: front matter is missing "${field}"`);
    }
    if (meta.category && !categoryIds.has(meta.category)) errors.push(`${path}: unknown category "${meta.category}"`);
    const order = Number(meta.order);
    if (meta.order && !Number.isFinite(order)) errors.push(`${path}: "order" must be a number`);

    let topic = topics.get(id);
    if (!topic) {
      topic = { id, category: meta.category ?? "", order: Number.isFinite(order) ? order : 0, related: [], text: {} };
      topics.set(id, topic);
    } else {
      if (meta.category && topic.category && meta.category !== topic.category) errors.push(`${path}: category differs between the languages of "${id}"`);
      if (Number.isFinite(order) && order !== topic.order) errors.push(`${path}: order differs between the languages of "${id}"`);
      if (!topic.category) topic.category = meta.category ?? "";
    }
    for (const r of splitList(meta.related)) if (!topic.related.includes(r)) topic.related.push(r);
    topic.text[lang] = { title: meta.title ?? id, summary: meta.summary ?? "", keywords: splitList(meta.keywords), body };
  }

  const list = [...topics.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  return { topics: list, byId: new Map(list.map((t) => [t.id, t])), errors };
}

/** The topic's text in a language, falling back to the other language when one is missing. */
export function textOf(topic: Topic, lang: Language): TopicText {
  return topic.text[lang] ?? topic.text[lang === "nl" ? "en" : "nl"] ?? { title: topic.id, summary: "", keywords: [], body: "" };
}

/** Topics of a category, in reading order. */
export function topicsIn(registry: Registry, category: string): Topic[] {
  return registry.topics.filter((t) => t.category === category);
}

/** The parsed body, cached: a topic is parsed once per language. */
const parsed = new Map<string, Block[]>();
export function blocksOf(topic: Topic, lang: Language): Block[] {
  const key = `${topic.id}.${topic.text[lang] ? lang : lang === "nl" ? "en" : "nl"}`;
  let blocks = parsed.get(key);
  if (!blocks) {
    blocks = parseBlocks(textOf(topic, lang).body);
    parsed.set(key, blocks);
  }
  return blocks;
}

/** Plain text of the body, for searching. */
export function plainOf(topic: Topic, lang: Language, ui?: (key: string) => string): string {
  return plainBlocks(blocksOf(topic, lang), ui);
}

/** Next and previous topic in the whole manual's reading order (sections in order, topics within). */
export function neighbours(registry: Registry, id: string): { prev?: Topic; next?: Topic } {
  const order: Topic[] = CATEGORIES.flatMap((c) => topicsIn(registry, c.id));
  const i = order.findIndex((t) => t.id === id);
  if (i < 0) return {};
  return { prev: order[i - 1], next: order[i + 1] };
}
