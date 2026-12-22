import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { buildCodings, passageFrom, spansAt, timeAt, wordIndex } from "./codings";

// Turns of words carrying their audio time, like the editor's "timing" mark.
const schema = new Schema({
  nodes: { doc: { content: "turn+" }, turn: { content: "text*" }, text: {} },
  marks: { timing: { attrs: { s: {}, e: {}, k: { default: "w" } } } },
});
const word = (t: string, s: number) => schema.text(t, [schema.marks.timing.create({ s, e: s + 0.4, k: "w" })]);
// "ik werk hier" at 10, 11 and 12 seconds, with plain spaces between the words.
const d = schema.node("doc", null, [schema.node("turn", null, [word("ik", 10), schema.text(" "), word("werk", 11), schema.text(" "), word("hier", 12)])]);
const posOf = (text: string) => {
  let found = -1;
  d.descendants((n, pos) => {
    if (found < 0 && n.isText && n.text === text) found = pos;
  });
  return found;
};

describe("the passage at a place in the text", () => {
  it("gives the time of the word at a position, also at the space after it", () => {
    expect(timeAt(d, posOf("werk") + 1)).toBeCloseTo(11.2);
    // At the space after "ik": the word before it.
    expect(timeAt(d, posOf("ik") + 2)).toBeCloseTo(10.2);
    expect(timeAt(d, 0)).toBeNull();
  });

  it("finds the codings drawn on that word", () => {
    const spans = [
      { id: "a", s: 10, e: 11.4 },
      { id: "b", s: 11.9, e: 12.5 },
    ];
    expect(spansAt(spans, 11.2).map((x) => x.id)).toEqual(["a"]);
    expect(spansAt(spans, 12.2).map((x) => x.id)).toEqual(["b"]);
  });

  it("draws the passages at the cursor stronger", () => {
    const decos = buildCodings(d, [{ id: "a", s: 10, e: 11.4, color: "red", label: "Werkdruk" }, { id: "b", s: 11.9, e: 12.5, color: "blue", label: "Plek" }], ["b"]);
    const classes = decos.find().map((x) => (x as unknown as { type: { attrs: { class: string } } }).type.attrs.class);
    expect(classes.sort()).toEqual(["coded", "coded active"]);
  });
});

it("shows typed words in a coded passage before the text is opened again", () => {
  const typed = schema.node("doc", null, [schema.node("turn", null, [word("ik", 10), schema.text(" echt "), word("werk", 11), schema.text(" [lacht] hier dus")])]);
  expect(passageFrom(wordIndex(typed), 10, 11.4)).toBe("ik echt werk hier dus");
});
