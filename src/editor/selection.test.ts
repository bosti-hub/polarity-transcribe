import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { selectedPhrase, sentenceCount, wholeWords } from "./plugins";
import { fromDoc } from "./schema";

// A minimal document of turns holding text, like the editor's.
const schema = new Schema({
  nodes: { doc: { content: "turn+" }, turn: { content: "text*" }, text: {} },
});
const doc = (...turns: string[]) => schema.node("doc", null, turns.map((t) => schema.node("turn", null, t ? [schema.text(t)] : [])));

/** Positions of `part` inside the first turn (text starts at position 1). */
const at = (text: string, part: string, offset = 0) => 1 + text.indexOf(part) + offset;

function selecting(d: ReturnType<typeof doc>, from: number, to: number) {
  return EditorState.create({ doc: d, selection: TextSelection.create(d, from, to) });
}

describe("selections in the transcript", () => {
  const text = "Dus Jan de Vries zei: ja, klopt.";
  const d = doc(text, "Tweede beurt.");

  it("grows a selection that starts or ends inside a word", () => {
    const r = wholeWords(d, at(text, "Vries", 2), at(text, "zei", 1));
    expect(d.textBetween(r.from, r.to)).toBe("Vries zei");
  });

  it("does not pull in the next word after a double-click's trailing space", () => {
    const r = wholeWords(d, at(text, "Jan"), at(text, "Jan ", 4));
    expect(d.textBetween(r.from, r.to)).toBe("Jan ");
  });

  it("gives a short selection as a phrase without surrounding punctuation", () => {
    expect(selectedPhrase(selecting(d, at(text, "Jan"), at(text, "Vries", 5)))).toBe("Jan de Vries");
    expect(selectedPhrase(selecting(d, at(text, "ja,"), at(text, "klopt.", 6)))).toBe("ja, klopt");
  });

  it("counts sentences, so only a single one becomes an inline reply", () => {
    expect(sentenceCount("Ja, klopt.")).toBe(1);
    expect(sentenceCount("ja klopt")).toBe(1);
    expect(sentenceCount("Hello, Dr. Rogers.")).toBe(1);
    expect(sentenceCount("Dag prof. de Vries!")).toBe(1);
    expect(sentenceCount("Ja, o.a. werkdruk bij C. R. Rogers.")).toBe(1);
    expect(sentenceCount("Ja, bijv. morgen etc. en zo.")).toBe(1);
    expect(sentenceCount("Hello, Dr. Rogers. How are you?")).toBe(2);
    expect(sentenceCount("Dat doen we etc. En toen gingen we.")).toBe(2);
    expect(sentenceCount("Ja. Dat klopt helemaal.")).toBe(2);
    expect(sentenceCount("Echt? Ja! Zeker weten…  Goed.")).toBe(4);
    expect(sentenceCount("[eh]. Ja.")).toBe(2);
  });

  it("gives nothing for long selections, empty ones or ones across turns", () => {
    expect(selectedPhrase(selecting(d, at(text, "Dus"), at(text, "klopt", 5)))).toBe("");
    expect(selectedPhrase(selecting(d, at(text, "Jan"), at(text, "Jan")))).toBe("");
    expect(selectedPhrase(selecting(d, at(text, "klopt"), d.content.size - 2))).toBe("");
  });
});

describe("fromDoc timestamp preservation", () => {
  const timedSchema = new Schema({
    nodes: {
      doc: { content: "turn+" },
      turn: { content: "text*", attrs: { speaker: { default: "S1" } } },
      text: {},
    },
    marks: {
      timing: { attrs: { s: { default: 0 }, e: { default: 0 }, c: { default: 1 }, k: { default: "w" }, sp: { default: null } } },
    },
  });

  it("keeps the turn timestamp when typing unmarked words before the first recognised word or in a new turn", () => {
    const timing = timedSchema.marks.timing;
    const turn1 = timedSchema.node("turn", { speaker: "S1" }, [
      timedSchema.text("Oh "),
      timedSchema.text("zeker", [timing.create({ s: 300, e: 301.2, c: 0.9, k: "w", sp: null })]),
    ]);
    const turn2 = timedSchema.node("turn", { speaker: "S2" }, [timedSchema.text("Nieuwe beurt")]);
    const pmDoc = timedSchema.node("doc", null, [turn1, turn2]);
    const out = fromDoc(pmDoc, { language: "nl", duration: 600 }, [
      { id: "S1", name: "S1" },
      { id: "S2", name: "S2" },
    ]);
    expect(out.paragraphs[0].start).toBe(300);
    expect(out.paragraphs[0].items[0]).toMatchObject({ k: "w", t: "Oh", s: 300, e: 300 });
    expect(out.paragraphs[1].start).toBe(301.2);
    expect(out.paragraphs[1].items[0]).toMatchObject({ k: "w", t: "Nieuwe", s: 301.2, e: 301.2 });
  });
});
