// The codebook as a document to write up results with: an overview of the main codes and their
// subcodes, then per code its description, memo, how often and how widely it is used, and
// (optionally) example passages or all coded passages. As Word (headings, so Word's navigation
// pane shows the tree) or Markdown.

import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { codeTree, type CodedRow } from "../lib/coding";
import type { Code, Language } from "../lib/types";

/** Which coded passages go along: none, a few examples per code, or all. */
export type CodebookPassages = "none" | "examples" | "all";

/** Examples per code. */
export const EXAMPLES = 3;

export interface CodebookOptions {
  title: string;
  /** A line under the title: the study, how many interviews, the date. */
  subtitle: string;
  lang: Language;
  codes: Code[];
  /** Every coded passage, all coders together, in codebook order. */
  rows: CodedRow[];
  passages: CodebookPassages;
}

export interface CodebookEntry {
  code: Code;
  sub: boolean;
  /** Passages with this code, and in how many interviews. */
  passages: number;
  interviews: number;
  /** A main code with subcodes: the same, the subcodes included. */
  withSubcodes?: { passages: number; interviews: number };
  /** The passages that go along. */
  quotes: CodedRow[];
}

const WORDS: Record<
  Language,
  {
    overview: string;
    memo: string;
    unused: string;
    examples: string;
    all: string;
    noDescription: string;
    count: (p: number, i: number) => string;
    withSubcodes: (p: number, i: number) => string;
  }
> = {
  nl: {
    overview: "Overzicht",
    memo: "Memo",
    unused: "nog niet gebruikt",
    examples: "Voorbeeldfragmenten",
    all: "Gecodeerde fragmenten",
    noDescription: "Geen beschrijving.",
    count: (p, i) => `${p} ${p === 1 ? "fragment" : "fragmenten"} in ${i} ${i === 1 ? "interview" : "interviews"}`,
    withSubcodes: (p, i) => `met subcodes: ${p} ${p === 1 ? "fragment" : "fragmenten"} in ${i} ${i === 1 ? "interview" : "interviews"}`,
  },
  en: {
    overview: "Overview",
    memo: "Memo",
    unused: "not used yet",
    examples: "Example passages",
    all: "Coded passages",
    noDescription: "No description.",
    count: (p, i) => `${p} ${p === 1 ? "passage" : "passages"} in ${i} ${i === 1 ? "interview" : "interviews"}`,
    withSubcodes: (p, i) => `with subcodes: ${p} ${p === 1 ? "passage" : "passages"} in ${i} ${i === 1 ? "interview" : "interviews"}`,
  },
};

/** A few passages, from as many different participants (or interviews) as there are. */
function examples(rows: CodedRow[], n: number): CodedRow[] {
  const picked: CodedRow[] = [];
  const who = new Set<string>();
  for (const r of rows) {
    if (picked.length >= n) break;
    const k = r.participant || r.projectId;
    if (who.has(k)) continue;
    who.add(k);
    picked.push(r);
  }
  for (const r of rows) {
    if (picked.length >= n) break;
    if (!picked.includes(r)) picked.push(r);
  }
  // Back in the order of the rows (participant, date, time).
  return rows.filter((r) => picked.includes(r));
}

/** The codebook in tree order, with counts and the passages that go along. */
export function codebookOutline(codes: Code[], rows: CodedRow[], passages: CodebookPassages): CodebookEntry[] {
  const byCode = new Map<string, CodedRow[]>();
  for (const r of rows) {
    const list = byCode.get(r.code) ?? [];
    list.push(r);
    byCode.set(r.code, list);
  }
  const count = (list: CodedRow[]) => ({ passages: list.length, interviews: new Set(list.map((r) => r.projectId)).size });
  return codeTree(codes).map(({ code, sub }) => {
    const own = byCode.get(code.id) ?? [];
    const subs = sub ? [] : codes.filter((c) => c.parent === code.id);
    const entry: CodebookEntry = {
      code,
      sub,
      ...count(own),
      quotes: passages === "all" ? own : passages === "examples" ? examples(own, EXAMPLES) : [],
    };
    if (subs.length) entry.withSubcodes = count([...own, ...subs.flatMap((s) => byCode.get(s.id) ?? [])]);
    return entry;
  });
}

function countLine(e: CodebookEntry, lang: Language): string {
  const W = WORDS[lang];
  const own = e.passages > 0 ? W.count(e.passages, e.interviews) : W.unused;
  return e.withSubcodes && e.withSubcodes.passages !== e.passages ? `${own}; ${W.withSubcodes(e.withSubcodes.passages, e.withSubcodes.interviews)}` : own;
}

function whereFrom(r: CodedRow): string {
  return [r.participant || r.interview, r.time].filter(Boolean).join(", ");
}

/** One line of text: a description or memo may hold line breaks. */
const oneLine = (s: string) => s.trim().replace(/\s+/g, " ");

export function codebookMarkdown(o: CodebookOptions): string {
  const W = WORDS[o.lang];
  const esc = (s: string) => s.replace(/([\\`*_[\]<>#|])/g, "\\$1");
  const outline = codebookOutline(o.codes, o.rows, o.passages);
  const out: string[] = [`# ${esc(o.title)}`, "", esc(o.subtitle), "", `## ${W.overview}`, ""];
  for (const e of outline) out.push(`${e.sub ? "  " : ""}- ${e.sub ? "" : "**"}${esc(e.code.name)}${e.sub ? "" : "**"} (${countLine(e, o.lang)})`);
  for (const e of outline) {
    out.push("", `${e.sub ? "###" : "##"} ${esc(e.code.name)}`, "");
    out.push(e.code.description.trim() ? esc(oneLine(e.code.description)) : `*${W.noDescription}*`);
    if (e.code.memo.trim()) out.push("", `*${W.memo}:* ${esc(oneLine(e.code.memo))}`);
    out.push("", `*${countLine(e, o.lang)}*`);
    if (e.quotes.length) {
      out.push("", `**${o.passages === "all" ? W.all : W.examples}**`, "");
      for (const r of e.quotes) out.push(`> “${esc(oneLine(r.text))}” (${esc(whereFrom(r))})`, ">");
      out.pop();
    }
  }
  return out.join("\n") + "\n";
}

const GREY = "6B7280";

export async function codebookDocx(o: CodebookOptions): Promise<Uint8Array> {
  const W = WORDS[o.lang];
  const outline = codebookOutline(o.codes, o.rows, o.passages);
  const children: Paragraph[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(o.title)] }),
    new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: o.subtitle, color: GREY })] }),
    new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(W.overview)] }),
  ];
  for (const e of outline) {
    children.push(
      new Paragraph({
        bullet: { level: e.sub ? 1 : 0 },
        children: [new TextRun({ text: e.code.name, bold: !e.sub }), new TextRun({ text: ` (${countLine(e, o.lang)})`, color: GREY })],
      }),
    );
  }
  for (const e of outline) {
    children.push(new Paragraph({ heading: e.sub ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_1, children: [new TextRun(e.code.name)] }));
    children.push(
      new Paragraph({
        spacing: { after: 80 },
        children: [e.code.description.trim() ? new TextRun(oneLine(e.code.description)) : new TextRun({ text: W.noDescription, italics: true, color: GREY })],
      }),
    );
    if (e.code.memo.trim()) {
      children.push(new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: `${W.memo}: `, bold: true }), new TextRun({ text: oneLine(e.code.memo), italics: true })] }));
    }
    children.push(new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: countLine(e, o.lang), size: 18, color: GREY })] }));
    if (e.quotes.length) {
      children.push(new Paragraph({ spacing: { before: 80, after: 40 }, children: [new TextRun({ text: o.passages === "all" ? W.all : W.examples, bold: true, size: 20 })] }));
      for (const r of e.quotes) {
        children.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 100 },
            children: [new TextRun({ text: `“${oneLine(r.text)}”`, italics: true }), new TextRun({ text: ` (${whereFrom(r)})`, size: 18, color: GREY })],
          }),
        );
      }
    }
  }
  const doc = new Document({
    title: o.title,
    creator: "Polarity Transcribe",
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [{ children }],
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
