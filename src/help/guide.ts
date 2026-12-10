// The manual as one Markdown file, for an AI assistant (Claude, ChatGPT, Copilot, Gemini) that
// helps someone use the app. It is made from the same topic files as the Help screen, so it says
// what the manual says, for the version that saved it. It holds no projects, names or settings.

import { MOD, shortcutLabel } from "@/lib/keys";
import type { Language } from "@/lib/types";
import { CATEGORIES } from "./categories";
import type { Block, CalloutKind, Inline } from "./parse";
import { blocksOf, textOf, topicsIn } from "./registry";
import type { Registry } from "./registry";
import { SHORTCUT_GROUPS } from "./shortcuts";

/** An interface label as the manual shows it: counts left out ("Kopiëren ({n})" → "Kopiëren"), plural forms. */
export function uiLabel(raw: string | undefined, key: string): string {
  if (!raw) return key;
  // "{n:proposal|proposals}" → "proposals", as choosePlurals in i18n does without a number.
  const plural = raw.replace(/\{\w+:(?:[^{}|]|\{\w+\})*\|((?:[^{}|]|\{\w+\})*)\}/g, "$1");
  return plural.replace(/\s*\(\{n\}\)/g, "").replace(/\{n\}/g, "…");
}

export interface GuideOptions {
  /** An interface label's text in the guide's language, or undefined when there is none. */
  ui: (key: string) => string | undefined;
  /** The app's version, as "1.0.0 (build 109)". */
  version: string;
  /** "Windows" or "macOS": the keys in the guide are that system's. */
  os: string;
  /** Where this version's source code is, when known. */
  source?: string;
}

const TEXT: Record<
  Language,
  {
    title: string;
    about: (v: string, os: string) => string;
    intro: string;
    forAssistant: string;
    facts: (model: string, source?: string) => string[];
    kind: Record<CalloutKind, string>;
  }
> = {
  nl: {
    title: "Polarity Transcribe: handleiding voor je AI-assistent",
    about: (v, os) => `Polarity Transcribe ${v}, ${os}.`,
    intro:
      "Dit bestand is de handleiding van Polarity Transcribe, zoals die in de app onder Help staat. Polarity Transcribe is een app voor Windows en Mac die interviews op de eigen computer transcribeert en helpt bij nakijken, pseudonimiseren, citeren en coderen.",
    forAssistant: "Voor de assistent",
    facts: (model, source) => [
      "Namen van knoppen, tabbladen en schermen staan vetgedrukt, precies zoals de gebruiker ze in de app ziet.",
      "De handleiding beschrijft wat deze versie van de app kan." + (source ? ` De broncode van deze versie (open source, MIT) staat op ${source}.` : ""),
      `Een pakket uit ${model} (met een kenmerk zoals PT-3F7A-1) is een opdracht aan een taalmodel en staat los van deze handleiding.`,
    ],
    kind: {
      beginner: "Voor beginners",
      expert: "Voor ervaren gebruikers",
      tip: "Tip",
      warning: "Let op",
      privacy: "Privacy",
    },
  },
  en: {
    title: "Polarity Transcribe: guide for your AI assistant",
    about: (v, os) => `Polarity Transcribe ${v}, ${os}.`,
    intro:
      "This file is the manual of Polarity Transcribe, as it is in the app under Help. Polarity Transcribe is an app for Windows and Mac that transcribes interviews on the user's own computer and helps with checking, pseudonymising, quoting and coding.",
    forAssistant: "For the assistant",
    facts: (model, source) => [
      "Names of buttons, tabs and screens are in bold, exactly as the user sees them in the app.",
      "The manual describes what this version of the app can do." + (source ? ` The source code of this version (open source, MIT) is at ${source}.` : ""),
      `A package from ${model} (with a reference such as PT-3F7A-1) is an instruction for a language model and separate from this manual.`,
    ],
    kind: {
      beginner: "For beginners",
      expert: "For experienced users",
      tip: "Tip",
      warning: "Note",
      privacy: "Privacy",
    },
  },
};

/** The whole manual in one language, with a note for the assistant on top. */
export function guideMarkdown(registry: Registry, lang: Language, o: GuideOptions): string {
  const L = TEXT[lang];
  const label = (key: string) => uiLabel(o.ui(key), key);
  const out: string[] = [
    `# ${L.title}`,
    L.about(o.version, o.os),
    L.intro,
    `## ${L.forAssistant}`,
    L.facts(`**${label("model.title")}**`, o.source)
      .map((r) => `- ${r}`)
      .join("\n"),
  ];
  for (const c of CATEGORIES) {
    const topics = topicsIn(registry, c.id);
    if (topics.length === 0) continue;
    out.push(`## ${c.title[lang]}`);
    for (const topic of topics) {
      const text = textOf(topic, lang);
      out.push(`### ${text.title}`, `*${text.summary}*`);
      out.push(
        ...renderBlocks(blocksOf(topic, lang), {
          lang,
          label,
          registry,
          kind: L.kind,
        }),
      );
    }
  }
  return out.filter((s) => s.trim()).join("\n\n") + "\n";
}

interface Ctx {
  lang: Language;
  label: (key: string) => string;
  registry: Registry;
  kind: Record<CalloutKind, string>;
}

function renderInline(nodes: Inline[], ctx: Ctx): string {
  return nodes
    .map((n) => {
      switch (n.t) {
        case "text":
          return n.text;
        case "bold":
          return `**${renderInline(n.children, ctx)}**`;
        case "italic":
          return `*${renderInline(n.children, ctx)}*`;
        case "code":
          return `\`${n.text}\``;
        case "key":
          return `\`${shortcutLabel(n.keys.replace(/\bMod\b/g, MOD))}\``;
        case "ui":
          return `**${ctx.label(n.key)}**`;
        case "link": {
          if (n.children.length > 0) return renderInline(n.children, ctx);
          const target = ctx.registry.byId.get(n.topic);
          return `*${target ? textOf(target, ctx.lang).title : n.topic}*`;
        }
      }
    })
    .join("");
}

/** Blocks as Markdown paragraphs. A topic's headings sit two levels under the topic's own. */
function renderBlocks(blocks: Block[], ctx: Ctx): string[] {
  const out: string[] = [];
  for (const b of blocks) {
    switch (b.t) {
      case "heading":
        out.push(`${"#".repeat(b.level + 2)} ${renderInline(b.inline, ctx)}`);
        break;
      case "p":
        out.push(renderInline(b.inline, ctx));
        break;
      case "list":
        out.push(renderList(b.items, b.ordered, ctx));
        break;
      case "table":
        out.push(
          table(
            b.head.map((cell) => renderInline(cell, ctx)),
            b.rows.map((row) => row.map((cell) => renderInline(cell, ctx))),
          ),
        );
        break;
      case "callout": {
        const head = `**${ctx.kind[b.kind]}${b.title ? `: ${b.title}` : ""}**`;
        const body = renderBlocks(b.blocks, ctx).join("\n\n");
        out.push([head, "", ...body.split("\n")].map((line) => (line ? `> ${line}` : ">")).join("\n"));
        break;
      }
      case "code":
        out.push("```\n" + b.text + "\n```");
        break;
      case "generated":
        if (b.name === "shortcuts") {
          for (const group of SHORTCUT_GROUPS) {
            out.push(`**${group.title[ctx.lang]}**`);
            out.push(
              table(
                ["", ""],
                group.rows.map((row) => [`\`${shortcutLabel(row.keys.replace(/\bMod\b/g, MOD))}\``, row.text[ctx.lang]]),
              ),
            );
          }
        }
        // The guide's own button ("guide") is not something to read.
        break;
      case "hr":
        out.push("---");
        break;
    }
  }
  return out;
}

function renderList(items: Block[][], ordered: boolean, ctx: Ctx): string {
  return items
    .map((item, i) => {
      const marker = ordered ? `${i + 1}. ` : "- ";
      const pad = " ".repeat(marker.length);
      const text = renderBlocks(item, ctx).join("\n");
      return text
        .split("\n")
        .map((line, j) => (j === 0 ? marker + line : line ? pad + line : line))
        .join("\n");
    })
    .join("\n");
}

function table(head: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.map((c) => c.replace(/\|/g, "\\|")).join(" | ")} |`;
  return [line(head), line(head.map(() => "---")), ...rows.map(line)].join("\n");
}
