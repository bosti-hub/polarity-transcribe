// The transcript as a ProseMirror document, and the conversions to and from the stored model.
//
// Every speaker turn is a `turn` node. Its content is plain text in which each recognised
// item (word, filler, pause tag, backchannel, note) carries a `timing` mark with its audio
// position and confidence. Because everything is ordinary text, people can correct, delete
// and retype freely; the marks keep the link to the audio for whatever text remains.

import { Mark, mergeAttributes, Node } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { BRACKET, PAUSE_RE, pauseLabel } from "@/lib/transcript";
import type { Item, Paragraph, Speaker, Transcript } from "@/lib/types";
import { tagLanguage } from "@/lib/languages";

/** Kind of text a timing mark covers. */
export type TimingKind = "w" | "f" | "p" | "b" | "n";

export interface TimingAttrs {
  /** Start / end in seconds. */
  s: number;
  e: number;
  /** Confidence 0..1. */
  c: number;
  k: TimingKind;
  /** Speaker id, for backchannels. */
  sp: string | null;
}

export const Timing = Mark.create({
  name: "timing",
  // Typing inside or at the end of a word keeps it one word with the same audio position.
  inclusive: true,
  excludes: "timing",

  addAttributes() {
    const num = (name: string, fallback: number) => ({
      default: fallback,
      parseHTML: (el: HTMLElement) => Number(el.getAttribute(`data-${name}`) ?? fallback),
      renderHTML: (attrs: Record<string, unknown>) => ({ [`data-${name}`]: String(attrs[name]) }),
    });
    return {
      s: num("s", 0),
      e: num("e", 0),
      c: num("c", 1),
      k: {
        default: "w",
        parseHTML: (el: HTMLElement) => el.getAttribute("data-k") ?? "w",
        renderHTML: (attrs: Record<string, unknown>) => ({ "data-k": attrs.k as string }),
      },
      sp: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-sp"),
        renderHTML: (attrs: Record<string, unknown>) => (attrs.sp ? { "data-sp": attrs.sp as string } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-k]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { class: "tw" }), 0];
  },
});

export interface TurnViewHost {
  speakerName: (id: string) => string;
  speakerIndex: (id: string) => number;
  /** Called when the speaker label of a turn is clicked. */
  onSpeakerClick: (pos: number, anchor: HTMLElement) => void;
  formatTime: (seconds: number) => string;
  onTimeClick: (seconds: number) => void;
}

/** Views register here so labels can be refreshed when a speaker is renamed. */
export const turnViews = new Set<{ refresh: () => void }>();

function firstTime(node: PMNode): number | null {
  let t: number | null = null;
  node.descendants((child) => {
    if (t !== null) return false;
    const mark = child.marks.find((m) => m.type.name === "timing");
    if (mark && (mark.attrs.k === "w" || mark.attrs.k === "f")) t = mark.attrs.s as number;
    return true;
  });
  return t;
}

export function createTurn(host: TurnViewHost) {
  return Node.create({
    name: "turn",
    group: "block",
    content: "inline*",
    defining: true,

    addAttributes() {
      return {
        speaker: {
          default: "S1",
          parseHTML: (el: HTMLElement) => el.getAttribute("data-speaker") ?? "S1",
          renderHTML: (attrs: Record<string, unknown>) => ({ "data-speaker": attrs.speaker as string }),
        },
      };
    },

    parseHTML() {
      return [{ tag: "div[data-speaker]" }];
    },

    renderHTML({ HTMLAttributes }) {
      return ["div", mergeAttributes(HTMLAttributes, { class: "turn" }), 0];
    },

    addNodeView() {
      return ({ node, getPos }) => {
        let current = node;
        const dom = document.createElement("div");
        dom.className = "turn";
        const head = document.createElement("div");
        head.className = "turn-head";
        head.contentEditable = "false";
        const name = document.createElement("button");
        name.type = "button";
        name.className = "turn-speaker";
        const time = document.createElement("button");
        time.type = "button";
        time.className = "turn-time";
        head.append(name, time);
        const content = document.createElement("div");
        content.className = "turn-text";
        dom.append(head, content);

        const refresh = () => {
          const id = current.attrs.speaker as string;
          name.textContent = host.speakerName(id);
          dom.dataset.sp = String((host.speakerIndex(id) % 8) + 1);
          const t = firstTime(current);
          time.textContent = t === null ? "" : host.formatTime(t);
          time.dataset.t = t === null ? "" : String(t);
        };
        refresh();

        // mousedown would move the text cursor into the label; the click is what we want.
        head.addEventListener("mousedown", (e) => e.preventDefault());
        name.addEventListener("click", () => {
          const pos = getPos();
          if (typeof pos === "number") host.onSpeakerClick(pos, name);
        });
        time.addEventListener("click", () => {
          if (time.dataset.t) host.onTimeClick(Number(time.dataset.t));
        });

        const view = { refresh };
        turnViews.add(view);
        return {
          dom,
          contentDOM: content,
          update(updated) {
            if (updated.type !== current.type) return false;
            current = updated;
            refresh();
            return true;
          },
          destroy() {
            turnViews.delete(view);
          },
          ignoreMutation(mutation) {
            // The header is ours; ProseMirror only needs to watch the text.
            return !content.contains(mutation.target);
          },
        };
      };
    },
  });
}

// ------------------------------------------------------------------ model → document

interface JSONNode {
  type: string;
  attrs?: Record<string, unknown>;
  text?: string;
  marks?: { type: string; attrs: TimingAttrs }[];
  content?: JSONNode[];
}

function itemNode(item: Item, t: Pick<Transcript, "speakers" | "language" | "tagLanguage">): JSONNode {
  const mark = (attrs: TimingAttrs) => [{ type: "timing", attrs }];
  switch (item.k) {
    case "w":
      return { type: "text", text: item.t, marks: mark({ s: item.s, e: item.e, c: item.c, k: item.f ? "f" : "w", sp: null }) };
    case "p":
      return { type: "text", text: pauseLabel(tagLanguage(t), item.e - item.s), marks: mark({ s: item.s, e: item.e, c: 1, k: "p", sp: null }) };
    case "b": {
      const name = t.speakers.find((s) => s.id === item.sp)?.name ?? item.sp;
      return { type: "text", text: `[${name}: ${item.t}]`, marks: mark({ s: item.s, e: item.e, c: 1, k: "b", sp: item.sp }) };
    }
    case "n":
      return { type: "text", text: item.t, marks: mark({ s: item.s ?? 0, e: item.s ?? 0, c: 1, k: "n", sp: null }) };
  }
}

export function toDoc(transcript: Transcript): JSONNode {
  const turns: JSONNode[] = transcript.paragraphs.map((p) => {
    const content: JSONNode[] = [];
    p.items.forEach((item, i) => {
      if (i > 0) content.push({ type: "text", text: " " });
      const node = itemNode(item, transcript);
      if (node.text) content.push(node);
    });
    return { type: "turn", attrs: { speaker: p.speaker }, content };
  });
  if (turns.length === 0) turns.push({ type: "turn", attrs: { speaker: transcript.speakers[0]?.id ?? "S1" }, content: [] });
  return { type: "doc", content: turns };
}

// ------------------------------------------------------------------ document → model

const TOKEN_RE = new RegExp(`${BRACKET}\\S*|\\S+`, "g");
/** A bracketed part with the punctuation right after it: "[lacht].", "[uhm],". */
const BRACKET_HEAD_RE = new RegExp(`^(${BRACKET})[.,;:!?…]*`);
/** A listening sound of a speaker with another name than now, split at its first colon. */
const SAID_RE = /^\[(?:[^:[\]]|\[[^[\]]*\])+: ([^\]]*)\]$/;

const round = (v: number) => Math.round(v * 1000) / 1000;

/**
 * What was said in a backchannel "[Name: said]", or null. The name is the speaker's current one
 * and may itself hold a colon ("Interviewer: Floris"); text with another name is split at its
 * first colon.
 */
export function backchannelSaid(bracket: string, name: string): string | null {
  const prefix = `[${name}: `;
  if (bracket.startsWith(prefix) && bracket.endsWith("]") && !bracket.slice(prefix.length, -1).includes("]")) return bracket.slice(prefix.length, -1);
  return SAID_RE.exec(bracket)?.[1] ?? null;
}

function turnItems(turn: PMNode, initialClock: number, nameOf: (id: string) => string): Item[] {
  // Paragraph text with, per character, the timing mark that covers it.
  let text = "";
  const marks: (TimingAttrs | null)[] = [];
  let firstTimed: number | null = null;
  turn.forEach((child) => {
    if (!child.isText || !child.text) return;
    const mark = child.marks.find((m) => m.type.name === "timing");
    const attrs = mark ? (mark.attrs as TimingAttrs) : null;
    if (firstTimed === null && attrs && attrs.k !== "n") firstTimed = attrs.s;
    text += child.text;
    for (let i = 0; i < child.text.length; i++) marks.push(attrs);
  });

  const items: Item[] = [];
  // Words typed before the first timed word of a turn inherit that turn's time (or the running
  // clock for a newly typed turn) instead of resetting the turn back to 0:00.
  let lastEnd = firstTimed ?? initialClock;
  // A pause tag or backchannel has no text of its own outside its brackets: punctuation typed
  // after it goes to the text before it.
  const punctuate = (punct: string) => {
    if (!punct) return;
    for (let i = items.length - 1; i >= 0; i--) {
      const prev = items[i];
      if (prev.k === "w" || prev.k === "n") {
        prev.t += punct;
        return;
      }
    }
    items.push({ k: "w", t: punct, s: round(lastEnd), e: round(lastEnd), c: 1 });
  };
  const take = (from: number, token: string) => {
    // A bracketed part is an item of its own; what is glued to it after its punctuation is read
    // as a token of its own, so it is not lost.
    const [head, bracket] = BRACKET_HEAD_RE.exec(token) ?? ["", ""];
    const own = head || token;
    let at = from;
    while (at < from + own.length && !marks[at]) at++;
    const attrs = at < from + own.length ? marks[at] : null;

    if (head) {
      const punct = head.slice(bracket.length);
      let rest = token.slice(head.length);
      const said = attrs?.k === "b" && attrs.sp ? backchannelSaid(bracket, nameOf(attrs.sp)) : null;
      // Typing right after a word carries on its mark, so brackets whose mark already covers the
      // text before them were typed there by a person: a note.
      const typedAfter = at > 0 && marks[at - 1] === attrs;
      if (attrs?.k === "p" && PAUSE_RE.test(bracket)) {
        items.push({ k: "p", s: round(attrs.s), e: round(attrs.e) });
        lastEnd = attrs.e;
        punctuate(punct);
      } else if (attrs?.k === "b" && attrs.sp && said !== null) {
        items.push({ k: "b", sp: attrs.sp, t: said, s: round(attrs.s), e: round(attrs.e) });
        punctuate(punct);
      } else if (attrs?.k === "f") {
        items.push({ k: "w", t: head, s: round(attrs.s), e: round(attrs.e), c: attrs.c, f: true });
        lastEnd = attrs.e;
      } else if (attrs?.k === "w" && !typedAfter) {
        // A recognised or imported word in brackets ("[ziekenhuis]", or "[naam 1]" put in by
        // Find & Replace) stays a word with its time; "[naam 1]'s" stays one word.
        const whole = rest.startsWith("[") ? head : token;
        rest = token.slice(whole.length);
        items.push({ k: "w", t: whole, s: round(attrs.s), e: round(attrs.e), c: attrs.c });
        lastEnd = attrs.e;
      } else {
        items.push({ k: "n", t: head, s: round(attrs && attrs.k === "n" ? attrs.s : lastEnd) });
      }
      if (rest) take(from + token.length - rest.length, rest);
    } else if (attrs?.k === "w") {
      items.push({ k: "w", t: token, s: round(attrs.s), e: round(attrs.e), c: attrs.c });
      lastEnd = attrs.e;
    } else if (attrs?.k === "f") {
      // Only a bracketed filler is a filler: a word typed next to one (or a filler whose brackets
      // were removed) is an ordinary word, so pseudonymisation and the clean export see it.
      items.push({ k: "w", t: token, s: round(attrs.s), e: round(attrs.e), c: 1 });
      lastEnd = attrs.e;
    } else {
      // Typed by a person where no recognised word was: it takes the position reached so far.
      items.push({ k: "w", t: token, s: round(lastEnd), e: round(lastEnd), c: 1 });
    }
  };
  for (const match of text.matchAll(TOKEN_RE)) take(match.index, match[0]);
  return items;
}

/** Read the edited document back into the stored transcript model. */
export function fromDoc(doc: PMNode, base: Pick<Transcript, "language" | "duration" | "tagLanguage">, speakers: Speaker[]): Transcript {
  const paragraphs: Paragraph[] = [];
  const nameOf = (id: string) => speakers.find((s) => s.id === id)?.name ?? id;
  let clock = 0;
  doc.forEach((turn) => {
    if (turn.type.name !== "turn") return;
    const items = turnItems(turn, clock, nameOf);
    if (items.length === 0) return;
    const times = items.filter((i): i is Exclude<Item, { k: "n" }> => i.k !== "n");
    const start = times.length > 0 ? Math.min(...times.map((i) => i.s)) : clock;
    const end = times.length > 0 ? Math.max(...times.map((i) => i.e)) : clock;
    clock = Math.max(clock, end);
    paragraphs.push({ id: `p${paragraphs.length + 1}`, speaker: turn.attrs.speaker as string, start: round(start), end: round(end), items });
  });
  return { version: 1, language: base.language, ...(base.tagLanguage ? { tagLanguage: base.tagLanguage } : {}), duration: base.duration, speakers, paragraphs };
}
