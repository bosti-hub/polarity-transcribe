import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import Text from "@tiptap/extension-text";
import { Fragment, Slice, type Node as PMNode } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { history, undo } from "@tiptap/pm/history";
import { prepare } from "@/export/index";
import { paragraphText } from "@/lib/transcript";
import type { Item, Speaker, Transcript } from "@/lib/types";
import { confirmOnEdit, mergeTurns, pastedTurns, replyInsertion, tagInsertion } from "./plugins";
import { backchannelSaid, createTurn, fromDoc, Timing, toDoc } from "./schema";

// The editor's own schema: turns of text with timing marks, as in screens/Editor.tsx.
const schema = getSchema([
  Document.extend({ content: "turn+" }),
  Text,
  Timing,
  createTurn({ speakerName: (id) => id, speakerIndex: () => 0, onSpeakerClick: () => {}, formatTime: String, onTimeClick: () => {} }),
]);

const SPEAKERS: Speaker[] = [
  { id: "S1", name: "Interviewer" },
  { id: "S2", name: "R01" },
];

function transcript(paragraphs: { speaker: string; items: Item[] }[], speakers = SPEAKERS): Transcript {
  return {
    version: 1,
    language: "nl",
    duration: 100,
    speakers,
    paragraphs: paragraphs.map((p, i) => ({ id: `p${i + 1}`, speaker: p.speaker, start: 0, end: 0, items: p.items })),
  };
}

const w = (t: string, s: number, c = 1): Item => ({ k: "w", t, s, e: s + 0.4, c });

/** The stored transcript as the editor shows it, and as it is saved again. */
const open = (t: Transcript) => EditorState.create({ doc: schema.nodeFromJSON(toDoc(t)) });
const save = (doc: PMNode, speakers = SPEAKERS) => fromDoc(doc, { language: "nl", duration: 100 }, speakers);
const texts = (t: Transcript) => t.paragraphs.map((p) => paragraphText(p, t));

/** Document position right after the first `needle` in the text of the turns. */
function after(doc: PMNode, needle: string): number {
  let found = -1;
  doc.forEach((turn, offset) => {
    const i = turn.textContent.indexOf(needle);
    if (found < 0 && i >= 0) found = offset + 1 + i + needle.length;
  });
  if (found < 0) throw new Error(`"${needle}" not in the document`);
  return found;
}

/** Type text at a position, as the editor does (the marks at the cursor carry on). */
const type = (state: EditorState, pos: number, text: string) => state.apply(state.tr.insertText(text, pos));

describe("saving the editor's text", () => {
  it("does not turn a word typed after a filler into a filler, so it is pseudonymised and kept in a clean export", () => {
    let state = open(transcript([{ speaker: "S2", items: [w("Ik", 1), w("sprak", 2), w("met", 3), { k: "w", t: "[uhm],", s: 4, e: 4.4, c: 0.6, f: true }, w("gisteren.", 5)] }]));
    state = type(state, after(state.doc, "[uhm],"), " Jan");
    const saved = save(state.doc);
    expect(saved.paragraphs[0].items).toContainEqual(expect.objectContaining({ k: "w", t: "[uhm],", f: true }));
    const jan = saved.paragraphs[0].items.find((it) => it.k === "w" && it.t === "Jan");
    expect(jan).toBeDefined();
    expect(jan).not.toHaveProperty("f");
    const rules = [{ find: "Jan", replace: "[naam 1]" }];
    expect(texts(prepare(saved, { anonymize: rules }))).toEqual(["Ik sprak met [uhm], [naam 1] gisteren."]);
    expect(texts(prepare(saved, { clean: true }))).toEqual(["Ik sprak met Jan gisteren."]);
  });

  it("keeps the backchannels of a speaker whose name holds a colon", () => {
    for (const name of ["Interviewer: Floris", "R01:Floris"]) {
      const speakers: Speaker[] = [{ id: "S1", name }, { id: "S2", name: "P01" }];
      let t = transcript([{ speaker: "S2", items: [w("Dat", 1), { k: "b", sp: "S1", t: "ja", s: 1.5, e: 1.8 }, w("klopt.", 2)] }], speakers);
      // Saved and opened again twice, as the editor does every few seconds.
      for (let i = 0; i < 2; i++) t = save(open(t).doc, speakers);
      expect(t.paragraphs[0].items[1]).toEqual({ k: "b", sp: "S1", t: "ja", s: 1.5, e: 1.8 });
      expect(texts(t)).toEqual([`Dat [${name}: ja] klopt.`]);
    }
  });

  it("reads what was said in a backchannel after the speaker's current name", () => {
    expect(backchannelSaid("[Interviewer: Floris: ja]", "Interviewer: Floris")).toBe("ja");
    expect(backchannelSaid("[R01:Floris: hm-hm]", "R01:Floris")).toBe("hm-hm");
    // A name that is not (or no longer) the speaker's: what follows the first colon.
    expect(backchannelSaid("[Anna: ja]", "Interviewer")).toBe("ja");
    expect(backchannelSaid("[lacht]", "Interviewer")).toBeNull();
  });

  it("keeps text that got glued to a backchannel or a filler", () => {
    let state = open(
      transcript([
        { speaker: "S2", items: [w("Echt", 1), { k: "b", sp: "S1", t: "hm-hm", s: 1.5, e: 1.8 }] },
        { speaker: "S2", items: [w("Daarna", 2), w("ging", 2.5), w("ik.", 3)] },
        { speaker: "S1", items: [{ k: "w", t: "[uhm].", s: 4, e: 4.4, c: 1, f: true }] },
        { speaker: "S1", items: [w("Daarna", 5), w("niet.", 5.5)] },
      ]),
    );
    // Backspace at the start of a turn joins it to the turn before.
    state = state.apply(state.tr.join(after(state.doc, "[uhm].") + 1));
    state = state.apply(state.tr.join(after(state.doc, "[Interviewer: hm-hm]") + 1));
    expect(state.doc.child(0).textContent).toBe("Echt [Interviewer: hm-hm]Daarna ging ik.");
    const saved = save(state.doc);
    expect(texts(saved)).toEqual(["Echt [Interviewer: hm-hm] Daarna ging ik.", "[uhm]. Daarna niet."]);
    expect(saved.paragraphs[0].items[1]).toEqual({ k: "b", sp: "S1", t: "hm-hm", s: 1.5, e: 1.8 });
    expect(saved.paragraphs[0].items[2]).toEqual({ k: "w", t: "Daarna", s: 2, e: 2.4, c: 1 });
    expect(saved.paragraphs[1].items[1]).toEqual({ k: "w", t: "Daarna", s: 5, e: 5.4, c: 1 });
  });

  it("keeps a bracketed word a word, with its time", () => {
    // An imported placeholder.
    let state = open(transcript([{ speaker: "S2", items: [w("In", 1), w("[ziekenhuis]", 2), w("lag", 3), w("Jan,", 4)] }]));
    // Find & Replace keeps the mark of the text it replaces.
    const from = after(state.doc, "Jan,") - 4;
    state = state.apply(state.tr.replaceWith(from, from + 3, schema.text("[naam 1]", state.doc.resolve(from + 1).marks())));
    const items = save(state.doc).paragraphs[0].items;
    expect(items[1]).toEqual({ k: "w", t: "[ziekenhuis]", s: 2, e: 2.4, c: 1 });
    expect(items[3]).toEqual({ k: "w", t: "[naam 1],", s: 4, e: 4.4, c: 1 });
  });

  it("still makes a note of brackets typed after a word", () => {
    let state = open(transcript([{ speaker: "S2", items: [w("Grappig.", 1), w("Ja", 2)] }]));
    state = type(state, after(state.doc, "Grappig."), " [lacht]");
    const items = save(state.doc).paragraphs[0].items;
    expect(items.map((it) => it.k)).toEqual(["w", "n", "w"]);
    expect(items[1]).toEqual({ k: "n", t: "[lacht]", s: 1.4 });
  });

  it("keeps a pause and a filler at the start of a turn when text is typed before them", () => {
    // At the start of a turn, typed text takes the mark of what follows it.
    let state = open(transcript([{ speaker: "S2", items: [{ k: "p", s: 2, e: 4.5 }, w("ja", 5)] }, { speaker: "S1", items: [{ k: "w", t: "[uhm]", s: 6, e: 6.4, c: 1, f: true }, w("goed", 7)] }]));
    state = type(state, state.doc.child(0).nodeSize + 1, "Nou ");
    state = type(state, 1, "Dus ");
    expect(texts(save(state.doc))).toEqual(["Dus [stilte 2.5s] ja", "Nou [uhm] goed"]);
    expect(save(state.doc).paragraphs[1].items[1]).toEqual({ k: "w", t: "[uhm]", s: 6, e: 6.4, c: 1, f: true });
  });

  it("keeps punctuation typed after a pause tag or a backchannel", () => {
    let state = open(
      transcript([
        { speaker: "S2", items: [w("Ik", 1), w("wacht", 1.5), { k: "p", s: 2, e: 4.5 }, w("ja", 5)] },
        { speaker: "S2", items: [w("Mooi", 6), { k: "b", sp: "S1", t: "hm-hm", s: 6.5, e: 6.8 }, w("dus", 7)] },
      ]),
    );
    state = type(state, after(state.doc, "[stilte 2.5s]"), ".");
    state = type(state, after(state.doc, "[Interviewer: hm-hm]"), "!");
    expect(state.doc.textContent).toBe("Ik wacht [stilte 2.5s]. jaMooi [Interviewer: hm-hm]! dus");
    const saved = save(state.doc);
    expect(texts(saved)).toEqual(["Ik wacht. [stilte 2.5s] ja", "Mooi! [Interviewer: hm-hm] dus"]);
    expect(saved.paragraphs[0].items[2]).toEqual({ k: "p", s: 2, e: 4.5 });
  });
});

describe("brackets in the text", () => {
  it("keeps the words after a bracket that was never closed, each with its time", () => {
    let state = open(transcript([{ speaker: "S2", items: [w("Ja.", 1), w("Dat", 2), w("was", 3), w("mooi", 4), { k: "p", s: 6, e: 9 }, w("en", 10)] }]));
    state = type(state, after(state.doc, "Ja."), " [lacht");
    const items = save(state.doc).paragraphs[0].items;
    expect(texts(save(state.doc))).toEqual(["Ja. [lacht Dat was mooi [stilte 3.0s] en"]);
    expect(items.slice(2)).toEqual([w("Dat", 2), w("was", 3), w("mooi", 4), { k: "p", s: 6, e: 9 }, w("en", 10)]);
  });

  it("keeps the listening sounds of a speaker whose name has brackets", () => {
    for (const name of ["[naam 1]", "Jan [int]"]) {
      const speakers: Speaker[] = [{ id: "S1", name }, SPEAKERS[1]];
      const reply: Item = { k: "b", sp: "S1", t: "ja", s: 1.5, e: 1.8 };
      const state = open(transcript([{ speaker: "S2", items: [w("Dat", 1), reply, w("klopt.", 2)] }], speakers));
      expect(save(state.doc, speakers).paragraphs[0].items).toEqual([w("Dat", 1), reply, w("klopt.", 2)]);
    }
  });
});

describe("turns pasted and merged", () => {
  const two = () => open(transcript([{ speaker: "S1", items: [w("Hoe?", 1)] }, { speaker: "S2", items: [w("Goed", 3), w("hoor.", 3.5), w("Echt", 4), w("waar.", 4.5)] }]));

  it("gives paragraphs pasted from elsewhere, and the rest of the turn, to the speaker of that turn", () => {
    let state = two();
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, after(state.doc, "hoor. "))));
    const { transformPastedText, transformPastedHTML, transformPasted } = pastedTurns().props as unknown as Record<string, (x: unknown, view: unknown) => unknown>;
    // As prosemirror-view reads two paragraphs from the clipboard: turns with the default speaker.
    const turn = (text: string, speaker?: string) => schema.node("turn", speaker ? { speaker } : null, [schema.text(text)]);
    const slice = new Slice(Fragment.fromArray([turn("een zin"), turn("nog een ")]), 1, 1);
    transformPastedText("een zin\nnog een ", { state });
    const pasted = state.apply(state.tr.replaceSelection(transformPasted(slice, { state }) as Slice));
    expect(save(pasted.doc).paragraphs.map((p) => p.speaker)).toEqual(["S1", "S2", "S2"]);
    expect(texts(save(pasted.doc))).toEqual(["Hoe?", "Goed hoor. een zin", "nog een Echt waar."]);
    // Turns copied in the editor keep their own speakers.
    transformPastedHTML('<div data-speaker="S1">een</div>', { state });
    expect(transformPasted(slice, { state })).toBe(slice);
  });

  it("puts a space between the texts of two turns that are merged", () => {
    const state = two();
    const start = state.apply(state.tr.setSelection(TextSelection.create(state.doc, after(state.doc, "Hoe?") + 2)));
    const end = state.apply(state.tr.setSelection(TextSelection.create(state.doc, after(state.doc, "Hoe?"))));
    for (const tr of [mergeTurns(start, "Backspace"), mergeTurns(end, "Delete")]) {
      expect(save(tr!.doc).paragraphs[0].items.slice(0, 2)).toEqual([w("Hoe?", 1), w("Goed", 3)]);
      expect(texts(save(tr!.doc))).toEqual(["Hoe? Goed hoor. Echt waar."]);
    }
    expect(mergeTurns(end, "Backspace")).toBeNull();
  });
});

describe("inserting an annotation", () => {
  it("goes after the word the cursor is in, and after a tag, not inside them", () => {
    const doc = () => open(transcript([{ speaker: "S2", items: [w("heel", 1), w("mooi.", 2), { k: "p", s: 3, e: 6 }] }]));
    const at = (needle: string) => {
      const state = doc();
      return state.apply(state.tr.setSelection(TextSelection.create(state.doc, after(state.doc, needle))));
    };
    const insert = (needle: string, tag = "[lacht]") => texts(save(tagInsertion(at(needle), tag, 0, 0)!.doc))[0];
    // A click on a word plays it and leaves the cursor in it.
    expect(insert("he")).toBe("heel [lacht] mooi. [stilte 3.0s]");
    expect(insert("he", "[onverstaanbaar]")).toBe("heel [onverstaanbaar 0:01] mooi. [stilte 3.0s]");
    expect(insert("[stil")).toBe("heel mooi. [stilte 3.0s] [lacht]");
    expect(insert("heel ")).toBe("heel [lacht] mooi. [stilte 3.0s]");
  });
});

describe("inserting [inaudible]", () => {
  const two = () =>
    open(
      transcript([
        { speaker: "S1", items: [w("Hoe", 1), w("was", 1.5), w("het?", 2)] },
        { speaker: "S2", items: [w("Goed", 3), w("hoor.", 3.5)] },
      ]),
    );
  const select = (state: EditorState, from: number, to: number) => state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to)));

  it("replaces the selected text within a turn, with the time in the recording", () => {
    let state = two();
    state = select(state, after(state.doc, "Hoe "), after(state.doc, "was"));
    state = state.apply(tagInsertion(state, "[inaudible]", 0, 60)!);
    expect(texts(save(state.doc))).toEqual(["Hoe [inaudible 1:01] het?", "Goed hoor."]);
  });

  it("refuses a selection across a change of speaker, which would merge the turns", () => {
    let state = two();
    state = select(state, after(state.doc, "was "), after(state.doc, "Goed"));
    const tr = tagInsertion(state, "[onverstaanbaar]", 0, 0);
    if (tr) state = state.apply(tr);
    expect(state.doc.childCount).toBe(2);
    expect(tr).toBeNull();
  });
});

describe("giving words to another speaker (said by)", () => {
  const speakers: Speaker[] = [...SPEAKERS, { id: "S3", name: "P02: Anna" }];
  const nameOf = (id: string) => speakers.find((s) => s.id === id)?.name ?? id;
  const turn = () =>
    open(
      transcript(
        [{ speaker: "S1", items: [w("Dus", 1), w("ja", 1.5), { k: "n", t: "[lacht]", s: 1.9 }, w("klopt", 2), { k: "p", s: 3, e: 5 }, { k: "b", sp: "S3", t: "mm", s: 5.2, e: 5.5 }, w("verder.", 6)] }],
        speakers,
      ),
    );

  it("keeps annotations, pauses and other replies in the selection, after the reply", () => {
    let state = turn();
    state = state.apply(replyInsertion(state, after(state.doc, "Dus "), after(state.doc, "[P02: Anna: mm]"), "S2", nameOf)!);
    const saved = save(state.doc, speakers);
    expect(texts(saved)).toEqual(["Dus [R01: ja klopt] [lacht] [stilte 2.0s] [P02: Anna: mm] verder."]);
    expect(saved.paragraphs[0].items[1]).toEqual({ k: "b", sp: "S2", t: "ja klopt", s: 1.5, e: 2.4 });
    expect(saved.paragraphs[0].items[4]).toEqual({ k: "b", sp: "S3", t: "mm", s: 5.2, e: 5.5 });
  });

  it("gives a reply to another speaker with its words, also from a name with a colon", () => {
    let state = turn();
    const at = after(state.doc, "[P02: Anna: mm]");
    state = state.apply(replyInsertion(state, at - "[P02: Anna: mm]".length, at, "S2", nameOf)!);
    expect(texts(save(state.doc, speakers))).toEqual(["Dus ja [lacht] klopt [stilte 2.0s] [R01: mm] verder."]);
    expect(save(state.doc, speakers).paragraphs[0].items[5]).toEqual({ k: "b", sp: "S2", t: "mm", s: 5.2, e: 5.5 });
  });
});

describe("correcting an uncertain word", () => {
  it("counts the word as checked, and undo takes that back with the correction", () => {
    const t = transcript([{ speaker: "S2", items: [w("Ik", 1), w("helo", 2, 0.2)] }]);
    let state = EditorState.create({ doc: schema.nodeFromJSON(toDoc(t)), plugins: [history(), confirmOnEdit()] });
    state = type(state, after(state.doc, "hel"), "l");
    expect(save(state.doc).paragraphs[0].items[1]).toMatchObject({ t: "hello", c: 1 });
    undo(state, (tr) => (state = state.apply(tr)));
    expect(save(state.doc).paragraphs[0].items[1]).toMatchObject({ t: "helo", c: 0.2 });
  });

  it("leaves uncertain words next to an edit uncertain", () => {
    const t = transcript([{ speaker: "S1", items: [w("Ja", 1), w("goet", 1.5, 0.2)] }, { speaker: "S2", items: [w("helo", 2, 0.2), w("daar", 2.5), w("vrind", 3, 0.2)] }]);
    const start = EditorState.create({ doc: schema.nodeFromJSON(toDoc(t)), plugins: [confirmOnEdit()] });
    const second = start.doc.child(0).nodeSize;
    const daar = after(start.doc, "helo ");
    const edits = {
      "another speaker": start.tr.setNodeMarkup(second, undefined, { speaker: "S1" }),
      split: start.tr.split(daar + 5),
      merge: start.tr.insert(second - 1, schema.text(" ")).join(second + 1),
      "a word typed before it": start.tr.insertText("mijn ", daar + 5),
      "the word before it deleted": start.tr.delete(daar, daar + 5),
    };
    for (const [name, tr] of Object.entries(edits)) {
      const doubts = save(start.applyTransaction(tr).state.doc).paragraphs.flatMap((p) => p.items).filter((it) => it.k === "w" && it.c < 0.5);
      expect(doubts.map((it) => "t" in it && it.t), name).toEqual(["goet", "helo", "vrind"]);
    }
  });
});
