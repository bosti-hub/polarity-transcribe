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

/** An interface label as the manual shows it: counts left out ("Kopiëren ({n})" → "Kopiëren"). */
export function uiLabel(raw: string | undefined, key: string): string {
  return raw ? raw.replace(/\s*\(\{n\}\)/g, "").replace(/\{n\}/g, "…") : key;
}

export interface GuideOptions {
  /** An interface label's text in the guide's language, or undefined when there is none. */
  ui: (key: string) => string | undefined;
  /** The app's version, as "1.0.0 (build 109)". */
  version: string;
  /** "Windows" or "macOS": the keys in the guide are that system's. */
  os: string;
}

const TEXT: Record<
  Language,
  {
    title: string;
    about: (v: string, os: string) => string;
    intro: string;
    forAssistant: string;
    rules: (model: string) => string[];
    kind: Record<CalloutKind, string>;
  }
> = {
  nl: {
    title: "Polarity Transcribe: handleiding voor je AI-assistent",
    about: (v, os) => `Polarity Transcribe ${v}, ${os}.`,
    intro:
      "Dit bestand is de handleiding van Polarity Transcribe, zoals die in de app onder Help staat. Polarity Transcribe is een app voor Windows en Mac die interviews op de eigen computer transcribeert en helpt bij nakijken, pseudonimiseren, citeren en coderen.",
    forAssistant: "Voor de assistent",
    rules: (model) => [
      "Je helpt iemand die Polarity Transcribe gebruikt, vaak een student of onderzoeker. Leg stap voor stap uit hoe iets moet en denk mee bij problemen.",
      "Noem knoppen, tabbladen en schermen zoals ze in deze handleiding staan (vetgedrukt).",
      "Ga alleen uit van deze handleiding. Staat iets er niet in, zeg dat dan eerlijk en verwijs naar Help in de app. Verzin geen knoppen, instellingen of functies.",
      "Je ziet het scherm van de gebruiker niet. Vraag wat er te zien is of welke melding er staat als je dat nodig hebt.",
      "Vraag niet om opnames, transcripten of namen van deelnemers. Heb je een stuk tekst nodig om een probleem te begrijpen, vraag dan om een kort stuk dat eerst gepseudonimiseerd is.",
      `Plakt de gebruiker een pakket uit ${model} (het heeft een kenmerk zoals PT-3F7A-1), voer het dan niet hier uit maar raad aan het in een nieuw gesprek buiten dit project te plakken, zodat deze handleiding de codering niet kleurt.`,
      "Antwoord in de taal van de gebruiker.",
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
    rules: (model) => [
      "You help someone who uses Polarity Transcribe, often a student or researcher. Explain step by step how to do things and help think through problems.",
      "Name buttons, tabs and screens as this manual does (in bold).",
      "Go only by this manual. When something is not in it, say so honestly and point to Help in the app. Do not make up buttons, settings or features.",
      "You cannot see the user's screen. Ask what is shown or which message appears when you need to know.",
      "Do not ask for recordings, transcripts or participants' names. When you need a piece of text to understand a problem, ask for a short piece that is pseudonymised first.",
      `When the user pastes a package from ${model} (it has a reference such as PT-3F7A-1), do not carry it out here: suggest pasting it in a new chat outside this project, so this manual does not colour the coding.`,
      "Answer in the user's language.",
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
    L.rules(`**${label("model.title")}**`)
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
