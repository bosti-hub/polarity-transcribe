// The manual's Markdown dialect: a small, safe subset that is parsed into plain data (never into
// HTML), so a typo in a help file cannot break the page or inject anything.
//
//   ---                          front matter: title, category, order, summary, keywords, related
//   ## Heading                   levels 2 to 4 (the topic's title is the front matter's title)
//   text with **bold**, *italic*, `code`
//   [[topic-id]]                 link to a topic (its title); [[topic-id|text]], [[topic-id#anchor|text]]
//   {Mod+U}                      a keyboard shortcut in the platform's notation (⌘ or Ctrl)
//   {ui:home.new}                the text of an interface label, in the interface language
//   - bullets / 1. steps         one level of nesting by indenting
//   | tables |                   with a |---| row under the header
//   ::: beginner / ::: expert    blocks shown open or closed depending on the reader's level
//   ::: tip / warning / privacy  always shown; an optional title after the word
//   {{shortcuts}}, {{guide}}     a generated block (see GeneratedName)
//   \* \` \{ \[                  a backslash shows the next character as it is

export type CalloutKind = "beginner" | "expert" | "tip" | "warning" | "privacy";
export const CALLOUT_KINDS: readonly CalloutKind[] = ["beginner", "expert", "tip", "warning", "privacy"];

/** Blocks the app fills in itself, so they cannot go out of date. */
export type GeneratedName = "shortcuts" | "guide";
export const GENERATED_NAMES: readonly GeneratedName[] = ["shortcuts", "guide"];

export type Inline =
  | { t: "text"; text: string }
  | { t: "bold"; children: Inline[] }
  | { t: "italic"; children: Inline[] }
  | { t: "code"; text: string }
  | { t: "key"; keys: string }
  | { t: "ui"; key: string }
  | { t: "link"; topic: string; anchor?: string; children: Inline[] };

export type Block =
  | { t: "heading"; level: 2 | 3 | 4; text: string; id: string; inline: Inline[] }
  | { t: "p"; inline: Inline[] }
  | { t: "list"; ordered: boolean; items: Block[][] }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] }
  | { t: "callout"; kind: CalloutKind; title?: string; blocks: Block[] }
  | { t: "code"; text: string }
  | { t: "generated"; name: GeneratedName }
  | { t: "hr" };

// ------------------------------------------------------------------ front matter

export interface FrontMatter {
  [key: string]: string;
}

/** `---` lines around `key: value` lines at the top of a file; the rest is the body. */
export function splitFrontMatter(raw: string): { meta: FrontMatter; body: string } {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const m = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text);
  if (!m) return { meta: {}, body: text };
  const meta: FrontMatter = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  return { meta, body: text.slice(m[0].length) };
}

/** "a, b, c" → ["a", "b", "c"]. */
export function splitList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

// ------------------------------------------------------------------ inline

const INLINE =
  /\\([*`{}[\]\\|])|\[\[([^\]|#]+?)(?:#([^\]|]+?))?(?:\|([^\]]+?))?\]\]|\{ui:([\w.]+)\}|\{([^{}\s][^{}]*)\}|`([^`]+)`|\*\*(.+?)\*\*|\*([^*\s](?:[^*]*[^*\s])?)\*/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  const push = (s: string) => {
    if (!s) return;
    const prev = out[out.length - 1];
    if (prev && prev.t === "text") prev.text += s;
    else out.push({ t: "text", text: s });
  };
  for (const m of text.matchAll(INLINE)) {
    push(text.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[1] !== undefined) push(m[1]);
    else if (m[2] !== undefined) {
      out.push({ t: "link", topic: m[2].trim(), anchor: m[3]?.trim(), children: m[4] ? parseInline(m[4]) : [] });
    } else if (m[5] !== undefined) out.push({ t: "ui", key: m[5] });
    else if (m[6] !== undefined) out.push({ t: "key", keys: m[6].trim() });
    else if (m[7] !== undefined) out.push({ t: "code", text: m[7] });
    else if (m[8] !== undefined) out.push({ t: "bold", children: parseInline(m[8]) });
    else if (m[9] !== undefined) out.push({ t: "italic", children: parseInline(m[9]) });
  }
  push(text.slice(last));
  return out;
}

// ------------------------------------------------------------------ blocks

/** "Wat is coderen?" → "wat-is-coderen" (no accents, so anchors are easy to type). */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const LIST_ITEM = /^(\s*)([-*]|\d+[.)])\s+(.*)$/;
const CALLOUT_OPEN = /^:::\s*([a-z]+)(?:\s+(.*))?$/;
const HEADING = /^(#{2,4})\s+(.*?)\s*#*\s*$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function startsBlock(line: string): boolean {
  return (
    line.startsWith("```") ||
    CALLOUT_OPEN.test(line) ||
    line.trim() === ":::" ||
    HEADING.test(line) ||
    LIST_ITEM.test(line) ||
    /^---+\s*$/.test(line) ||
    /^\{\{\w+\}\}\s*$/.test(line) ||
    TABLE_ROW.test(line)
  );
}

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

export function parseBlocks(body: string): Block[] {
  const ids = new Map<string, number>();
  return parseLines(body.replace(/\r\n?/g, "\n").split("\n"), ids);
}

function parseLines(lines: string[], ids: Map<string, number>): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    if (line.startsWith("```")) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++]);
      i++;
      blocks.push({ t: "code", text: code.join("\n") });
      continue;
    }

    const callout = CALLOUT_OPEN.exec(line);
    if (callout && (CALLOUT_KINDS as readonly string[]).includes(callout[1])) {
      const inner: string[] = [];
      let depth = 1;
      i++;
      while (i < lines.length) {
        const l = lines[i];
        if (l.trim() === ":::") {
          depth--;
          if (depth === 0) break;
        } else if (CALLOUT_OPEN.test(l)) depth++;
        inner.push(l);
        i++;
      }
      i++;
      blocks.push({ t: "callout", kind: callout[1] as CalloutKind, title: callout[2]?.trim() || undefined, blocks: parseLines(inner, ids) });
      continue;
    }

    const generated = /^\{\{(\w+)\}\}\s*$/.exec(line);
    if (generated) {
      blocks.push({ t: "generated", name: generated[1] as GeneratedName });
      i++;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const plain = plainInline(parseInline(heading[2]));
      let id = slugify(plain) || "section";
      const seen = ids.get(id) ?? 0;
      ids.set(id, seen + 1);
      if (seen > 0) id = `${id}-${seen + 1}`;
      blocks.push({ t: "heading", level: heading[1].length as 2 | 3 | 4, text: plain, id, inline: parseInline(heading[2]) });
      i++;
      continue;
    }

    if (/^---+\s*$/.test(line)) {
      blocks.push({ t: "hr" });
      i++;
      continue;
    }

    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1])) {
      const head = splitRow(line).map(parseInline);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && TABLE_ROW.test(lines[i])) {
        const cells = splitRow(lines[i++]).map(parseInline);
        while (cells.length < head.length) cells.push([]);
        rows.push(cells.slice(0, head.length));
      }
      blocks.push({ t: "table", head, rows });
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item && item[1].length === 0) {
      const ordered = /^\d/.test(item[2]);
      const items: string[][] = [];
      while (i < lines.length) {
        const l = lines[i];
        const m = LIST_ITEM.exec(l);
        if (m && m[1].length === 0) {
          items.push([m[3]]);
          i++;
        } else if (!l.trim()) {
          // A blank line goes on with the list only when the next line belongs to it.
          const next = lines[i + 1];
          const nm = next === undefined ? null : LIST_ITEM.exec(next);
          if (next !== undefined && ((nm && nm[1].length === 0 && /^\d/.test(nm[2]) === ordered) || /^\s{2,}\S/.test(next)) && items.length > 0) {
            items[items.length - 1].push("");
            i++;
          } else break;
        } else if (/^\s{2,}\S/.test(l) && items.length > 0) {
          items[items.length - 1].push(l.replace(/^ {1,4}/, ""));
          i++;
        } else if (items.length > 0 && !startsBlock(l)) {
          // A wrapped line of the same item.
          items[items.length - 1].push(l);
          i++;
        } else break;
      }
      blocks.push({ t: "list", ordered, items: items.map((it) => parseLines(it, ids)) });
      continue;
    }

    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && (para.length === 0 || !startsBlock(lines[i]))) para.push(lines[i++].trim());
    blocks.push({ t: "p", inline: parseInline(para.join(" ")) });
  }
  return blocks;
}

// ------------------------------------------------------------------ plain text and references

/** Plain text of inline markup. `ui` names an interface label by its key; without it labels are left out. */
export function plainInline(inline: Inline[], ui?: (key: string) => string): string {
  return inline
    .map((n) => {
      switch (n.t) {
        case "text":
        case "code":
          return n.text;
        case "key":
          return n.keys;
        case "ui":
          return ui ? ui(n.key) : "";
        case "bold":
        case "italic":
        case "link":
          return plainInline(n.children, ui);
      }
    })
    .join("");
}

/** The text of blocks without markup, for searching. */
export function plainBlocks(blocks: Block[], ui?: (key: string) => string): string {
  const parts: string[] = [];
  const walk = (list: Block[]) => {
    for (const b of list) {
      switch (b.t) {
        case "heading":
          parts.push(b.text);
          break;
        case "p":
          parts.push(plainInline(b.inline, ui));
          break;
        case "list":
          for (const item of b.items) walk(item);
          break;
        case "table":
          for (const row of [b.head, ...b.rows]) parts.push(row.map((cell) => plainInline(cell, ui)).join(" "));
          break;
        case "callout":
          if (b.title) parts.push(b.title);
          walk(b.blocks);
          break;
        case "code":
          parts.push(b.text);
          break;
        default:
          break;
      }
    }
  };
  walk(blocks);
  return parts.join("\n");
}

export interface Refs {
  links: { topic: string; anchor?: string }[];
  ui: string[];
  generated: string[];
  /** Callout kinds written in the file, for checks. */
  headings: string[];
}

/** Every link, interface label and generated block in the blocks, so tests can check they exist. */
export function collectRefs(blocks: Block[]): Refs {
  const refs: Refs = { links: [], ui: [], generated: [], headings: [] };
  const inline = (list: Inline[]) => {
    for (const n of list) {
      if (n.t === "link") {
        refs.links.push({ topic: n.topic, anchor: n.anchor });
        inline(n.children);
      } else if (n.t === "ui") refs.ui.push(n.key);
      else if (n.t === "bold" || n.t === "italic") inline(n.children);
    }
  };
  const walk = (list: Block[]) => {
    for (const b of list) {
      switch (b.t) {
        case "heading":
          refs.headings.push(b.id);
          inline(b.inline);
          break;
        case "p":
          inline(b.inline);
          break;
        case "list":
          for (const item of b.items) walk(item);
          break;
        case "table":
          for (const row of [b.head, ...b.rows]) for (const cell of row) inline(cell);
          break;
        case "callout":
          walk(b.blocks);
          break;
        case "generated":
          refs.generated.push(b.name);
          break;
        default:
          break;
      }
    }
  };
  walk(blocks);
  return refs;
}
