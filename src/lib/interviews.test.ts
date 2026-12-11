import { describe, expect, it } from "vitest";
import { pseudonymisedTable } from "./interviews";
import type { Project, Study } from "./types";

describe("the participants table as it leaves the app", () => {
  it("pseudonymises interview names with each interview's rules and the study's, and attribute values", () => {
    const study = {
      id: "s",
      name: "Studie",
      attributes: ["Woonplaats"],
      participants: [{ id: "r1", code: "R01", attributes: { Woonplaats: "Heerlen" }, notes: "" }],
      pseudonyms: [{ find: "Heerlen", replace: "[plaats]" }],
    } as unknown as Study;
    const projects = [
      { id: "a", name: "Gesprek met Jan de Vries in Heerlen", participantIds: ["r1"] },
      { id: "b", name: "Petra, tweede gesprek", participantIds: ["r1"] },
    ] as unknown as Project[];
    const own = new Map([
      ["a", [{ find: "Jan de Vries", replace: "[naam 1]" }]],
      ["b", [{ find: "Petra", replace: "[naam 2]" }]],
    ]);
    const safe = pseudonymisedTable(study, projects, own);
    expect(safe.projects.map((p) => p.name)).toEqual(["Gesprek met [naam 1] in [plaats]", "[naam 2], tweede gesprek"]);
    expect(safe.study.participants[0]).toMatchObject({ code: "R01", attributes: { Woonplaats: "[plaats]" } });
    // The study and projects themselves are not changed.
    expect(projects[0].name).toBe("Gesprek met Jan de Vries in Heerlen");
    expect(study.participants[0].attributes.Woonplaats).toBe("Heerlen");
  });
});
