import { describe, expect, it, vi } from "vitest";
import type { Project, Study } from "./types";

const projects = [
  { id: "a", studyId: "s", status: "ready", review: "checked" },
  { id: "b", studyId: "s", status: "ready", review: "todo" },
  // Being transcribed again: its codings and its rules are still there.
  { id: "c", studyId: "s", status: "processing" },
  { id: "d", studyId: "other", status: "ready" },
] as unknown as Project[];
const damaged = new Set<string>();
vi.mock("./api", () => ({
  errorMessage: (e: Error) => e.message,
  api: {
    listProjects: async () => projects,
    loadExtras: async (id: string) => {
      if (damaged.has(id)) throw new Error("extras.json: damaged");
      return { anonymize: [{ find: `Naam ${id}`, replace: `[${id}]` }] };
    },
  },
}));
import { loadStudyRules, readStudyRules } from "./studyRules";

describe("the rules for what belongs to the whole study", () => {
  it("are those of every interview in it, whatever its state, and the study's", async () => {
    const study = { id: "s", pseudonyms: [{ find: "Studienaam", replace: "[s]" }] } as unknown as Study;
    const want = ["Studienaam", "Naam a", "Naam b", "Naam c"];
    expect((await loadStudyRules(study)).map((r) => r.find)).toEqual(want);
    expect((await loadStudyRules(study, projects)).map((r) => r.find)).toEqual(want);
  });

  it("are not taken as complete when those of an interview cannot be read", async () => {
    const study = { id: "s", pseudonyms: [] } as unknown as Study;
    damaged.add("b");
    await expect(loadStudyRules(study)).rejects.toThrow("extras.json: damaged");
    const read = await readStudyRules(study, projects);
    expect(read.rules.map((r) => r.find)).toEqual(["Naam a", "Naam c"]);
    expect(read.missing.map((p) => p.id)).toEqual(["b"]);
    damaged.clear();
  });
});
