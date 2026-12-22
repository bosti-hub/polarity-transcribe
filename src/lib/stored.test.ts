// What the interface stores must come back from the backend whole. fixtures/stored.json holds a
// study and an interview's extras with every field filled in; the Rust tests (src-tauri
// commands.rs, crates/core study.rs) save and read it back and compare. This test ties the file to
// the TypeScript types: a field added to a stored type and not to the file is a type error here,
// and a field in the file the backend does not keep fails there. (The backend once dropped four
// fields of a round without a word.)

import fs from "node:fs";
import { describe, expect, it } from "vitest";
import type { ProjectExtras, Study } from "./types";

/** Every field, the optional ones too, at every depth. */
type Full<T> = T extends (infer U)[] ? Full<U>[] : T extends object ? { [K in keyof T]-?: Full<Exclude<T[K], undefined>> } : T;

const study: Full<Study> = {
  id: "s",
  name: "Studie",
  createdAt: 1,
  updatedAt: 2,
  language: "nl",
  tagLanguage: "en",
  glossary: ["term"],
  pauseThreshold: 3.5,
  interviewer: "Floor",
  interviewerLabel: "Interviewer",
  participantPrefix: "P",
  attributes: ["Leeftijd"],
  tags: ["Pilot"],
  participants: [{ id: "p", code: "P01", attributes: { Leeftijd: "21" }, notes: "n" }],
  notes: "memo",
  pseudonyms: [{ find: "Anna", replace: "[P01]" }],
  keepTerms: ["Utrecht"],
  voiceRecognition: true,
  languageModel: true,
  codes: [{ id: "c", name: "N", description: "d", color: 3, memo: "m", parent: "p", createdAt: 5 }],
  codebookLog: [{ at: 9, kind: "built", code: "c", names: ["A"], from: "x", to: "y", model: "M", text: "antwoord", package: "pakket", before: 40, n: 24 }],
  customTags: ["[kucht]"],
  hiddenTags: ["[zucht]"],
};

const extras: Full<ProjectExtras> = {
  anonymize: [{ find: "Anna", replace: "[P01]" }],
  customTags: ["lacht"],
  hiddenTags: ["zucht"],
  reviewedUntil: 12.5,
  quotes: [{ id: "q", text: "t", s: 1.5, e: 2.5, speaker: "S1", note: "n", createdAt: 5 }],
  keepTerms: ["Utrecht"],
  codes: [{ id: "c", name: "N", description: "d", color: 3, memo: "m", parent: "p", createdAt: 5 }],
  codings: [{ id: "g", code: "c", s: 1.5, e: 2.5, speaker: "S2", memo: "m", createdAt: 6, origin: "model", coder: "Bo", round: "r" }],
  proposals: [{ id: "p", round: "r", n: 3, code: "", newCode: "Nieuw", color: 4, reason: "r", s: 1.5, e: 2.5, speaker: "S2" }],
  rounds: [
    {
      id: "r",
      createdAt: 7,
      fragments: [{ n: 1, s: 0.5, e: 1.5, speaker: "S2" }],
      parts: [[1, 1]],
      speakers: ["S2"],
      createdCodes: ["c"],
      scope: "broad",
      open: [1],
      extra: "Let op humor.",
      fresh: true,
      complete: true,
    },
  ],
  modelLog: [{ id: "l", at: 8, kind: "answer", part: 0, parts: [0], as: "coder", restored: true, round: "r", n: 2, model: "M", text: "t", detail: "d" }],
};

describe("stored shapes", () => {
  it("the fixture the backend round-trips has every field of the stored types", () => {
    const fixture = JSON.parse(fs.readFileSync(new URL("./fixtures/stored.json", import.meta.url), "utf8"));
    expect(fixture.study).toEqual(study);
    expect(fixture.extras).toEqual(extras);
  });
});
