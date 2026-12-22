import { describe, expect, it } from "vitest";
import { progressState, pseudonymisedStudy, pseudonymisedTable, quoteParticipant, recordingOffset, screenFor } from "./interviews";
import type { JobProgress, Project, Study } from "./types";

describe("the progress screen of an interview waiting in the queue", () => {
  const project = (status: Project["status"]) => ({ id: "p1", status }) as Project;
  const job = (state: JobProgress["state"]) => ({ projectId: "p1", stage: "finish", stageFraction: 1, fraction: 1, etaSeconds: null, preview: null, state }) as JobProgress;

  it("is not done while its new transcription waits, so the old text is not opened to be edited", () => {
    const s = progressState(undefined, project("ready"), true, true);
    expect(s.done).toBe(false);
    expect(s.queued).toBe(true);
    expect(s.paused).toBe(false);
  });

  it("ignores how an earlier run of it ended", () => {
    expect(progressState(job("done"), project("processing"), true, true).done).toBe(false);
    expect(progressState(job("error"), project("failed"), true, true).failed).toBe(false);
  });

  it("shows waiting, not interrupted, for an interview never transcribed", () => {
    const s = progressState(null, project("setup"), true, true);
    expect(s.paused).toBe(false);
    expect(s.queued).toBe(true);
  });

  it("is unchanged when it is not waiting", () => {
    expect(progressState(undefined, project("ready"), true, false).done).toBe(true);
    expect(progressState(null, project("processing"), true, false).paused).toBe(true);
    expect(progressState(job("running"), project("processing"), true, false).running).toBe(true);
    expect(progressState(job("error"), project("processing"), true, false).failed).toBe(true);
  });
});

describe("the screen an interview opens in", () => {
  const project = (status: Project["status"]) => ({ id: "p1", status }) as Project;
  const running = { projectId: "p1", state: "running" } as JobProgress;
  const done = { projectId: "p1", state: "done" } as JobProgress;

  it("is not the editor while a new transcription waits or runs: that replaces what is typed", () => {
    expect(screenFor(project("ready"), undefined, true)).toBe("progress");
    // Marked ready a moment before the job is over: its speakers are still being named.
    expect(screenFor(project("ready"), running, false)).toBe("progress");
  });

  it("is the editor, the setup or the progress screen otherwise", () => {
    expect(screenFor(project("ready"), done, false)).toBe("editor");
    expect(screenFor(project("processing"), undefined, false)).toBe("progress");
    expect(screenFor(project("setup"), undefined, false)).toBe("setup");
    expect(screenFor(project("failed"), undefined, false)).toBe("setup");
  });
});

describe("where the transcript starts in the recording", () => {
  it("does not follow a start trim chosen for another transcription", () => {
    const project = (transcriptStart?: number) => ({ transcriptStart, sources: [{ trimStart: 65 }, null] }) as unknown as Project;
    expect(recordingOffset(project(0))).toBe(0);
    expect(recordingOffset(project())).toBe(65);
  });
});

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

describe("what the study adds to an export", () => {
  const study = {
    id: "s", name: "Zorg rond Bakker", notes: "Met Bakker.", interviewer: "Bakker", tags: ["Familie Bakker"],
    attributes: ["Band met Bakker", "Band met Kuipers", "Leeftijd"],
    participants: [{ id: "r1", code: "Bakker", attributes: { "Band met Bakker": "zus van Bakker", "Band met Kuipers": "geen", Leeftijd: "40" }, notes: "Kent Bakker" }],
    codes: [{ id: "c", name: "Zorg voor Bakker", description: "Over Bakker", memo: "Bakker?", color: 0 }],
    pseudonyms: [],
  } as unknown as Study;

  it("has every rule applied, the names of the attributes too", () => {
    const safe = pseudonymisedStudy(study, [{ find: "Bakker", replace: "[naam]" }, { find: "Kuipers", replace: "[naam]" }]);
    expect(JSON.stringify(safe)).not.toMatch(/Bakker|Kuipers/);
    // Two attributes that become the same keep a column and their values each.
    expect(safe.attributes).toEqual(["Band met [naam]", "Band met [naam] (2)", "Leeftijd"]);
    expect(safe.participants[0]).toMatchObject({ code: "[naam]", attributes: { "Band met [naam]": "zus van [naam]", "Band met [naam] (2)": "geen", Leeftijd: "40" } });
    expect(pseudonymisedStudy(study, [])).toBe(study);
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
