import { describe, expect, it } from "vitest";
import { pseudonymisedTable, quoteParticipant } from "./interviews";
import type { Project, Study } from "./types";

describe("who said a quote", () => {
  const study = {
    interviewer: "Floris",
    interviewerLabel: "I",
    participants: [
      { id: "r1", code: "R01" },
      { id: "r2", code: "R02" },
      { id: "r3", code: "R03" },
    ],
  } as unknown as Study;
  const one = { participantIds: ["r1"], interviewer: "" } as unknown as Project;
  const group = { participantIds: ["r1", "r2", "r3"], interviewer: "" } as unknown as Project;
  const rules = [{ find: "Alex", replace: "[naam 1]" }];

  it("is the speaker's participant, not every participant of the interview", () => {
    expect(quoteParticipant(group, study, "R02", rules)).toBe("R02");
    expect(quoteParticipant(one, study, "Alex", rules)).toBe("R01");
    // Without a code to go by in a focus group: the interview's participants.
    expect(quoteParticipant(group, study, "Spreker 3", rules)).toBe("R01, R02, R03");
    // Without a study: the speaker's name, pseudonymised.
    expect(quoteParticipant(one, undefined, "Alex", rules)).toBe("[naam 1]");
  });

  it("is never a participant when the interviewer said it", () => {
    expect(quoteParticipant(one, study, "Floris", rules)).toBe("I");
    expect(quoteParticipant(one, study, "Interviewer", rules)).toBe("I");
    expect(quoteParticipant(one, study, "Floris", [])).toBe("Floris");
  });
});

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
