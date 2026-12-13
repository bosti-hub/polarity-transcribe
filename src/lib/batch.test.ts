// A batch run end to end, with the backend replaced: what is written, what is deleted, what is kept.

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JobProgress, Project, Study, Transcript } from "./types";

const backend = vi.hoisted(() => ({
  project: null as unknown as Project,
  studies: [] as Study[],
  transcript: null as unknown as Transcript,
  failWrite: false,
  written: new Map<string, string>(),
  deleted: [] as string[],
  patches: [] as unknown[],
  onJob: null as ((p: JobProgress) => void) | null,
  bumped: 0,
  created: 0,
  queued: 0,
}));

vi.mock("./api", () => ({
  isTauri: () => false,
  errorMessage: (e: unknown) => (e instanceof Error ? e.message : String(e)),
  events: {
    jobProgress: async (cb: (p: JobProgress) => void) => {
      backend.onJob = cb;
      return () => {};
    },
    importProgress: async () => () => {},
    queueChanged: async () => () => {},
  },
  api: {
    createProject: async () => {
      backend.created++;
      return backend.project;
    },
    updateProject: async (_id: string, patch: unknown) => {
      backend.patches.push(patch);
      return backend.project;
    },
    importAudio: async () => {},
    queueJobs: async (ids: string[]) => {
      backend.queued++;
      // The transcription is done as soon as it is queued.
      setTimeout(() => backend.onJob?.({ projectId: ids[0], stage: "transcribe", stageFraction: 1, fraction: 1, etaSeconds: null, preview: null, state: "done" } as JobProgress), 0);
    },
    getProject: async () => backend.project,
    loadTranscript: async () => backend.transcript,
    loadExtras: async () => ({ anonymize: [] }),
    filesExist: async (paths: string[]) => paths.map((path) => backend.written.has(path)),
    writeFile: async (path: string, bytes: Uint8Array) => {
      if (backend.failWrite) throw new Error("The disk is full.");
      backend.written.set(path, new TextDecoder().decode(bytes));
    },
    deleteProject: async (id: string) => {
      backend.deleted.push(id);
    },
    jobStatus: async () => null,
  },
}));

vi.mock("./store", () => ({
  useApp: {
    getState: () => ({
      settings: { uiLanguage: "en" },
      studies: backend.studies,
      refreshStudies: async () => backend.studies,
      bumpLibrary: () => backend.bumped++,
      toast: () => {},
      route: { name: "batch" },
      go: () => {},
    }),
  },
}));

const { useBatch } = await import("./batch");

const PATH = "D:\\Opnames\\Gesprek Jan de Vries.m4a";

function setUp(keep: boolean, studyId: string | null) {
  backend.project = {
    id: "p1",
    name: "Gesprek Jan de Vries",
    createdAt: 0,
    sources: [],
    studyId,
    participantIds: studyId ? ["r1"] : [],
    interviewDate: "2026-12-01",
    interviewer: studyId ? "Petra Jansen" : "",
    batch: !keep,
  } as unknown as Project;
  backend.transcript = {
    version: 1,
    language: "nl",
    duration: 10,
    speakers: [
      { id: "S1", name: "Petra Jansen" },
      { id: "S2", name: "Jan de Vries" },
    ],
    paragraphs: [
      { id: "a", speaker: "S1", start: 0, end: 2, items: [{ k: "w", t: "Dag", s: 0, e: 0.5, c: 1 }, { k: "w", t: "Jan.", s: 0.6, e: 1, c: 1 }] },
      { id: "b", speaker: "S2", start: 3, end: 5, items: [{ k: "w", t: "Ik", s: 3, e: 3.2, c: 1 }, { k: "w", t: "ben", s: 3.3, e: 3.5, c: 1 }, { k: "w", t: "Jan", s: 3.6, e: 3.9, c: 1 }, { k: "w", t: "[uhm]", s: 4, e: 4.2, c: 1, f: true }, { k: "w", t: "de", s: 4.3, e: 4.4, c: 1 }, { k: "w", t: "Vries.", s: 4.5, e: 5, c: 1 }] },
    ],
  };
  backend.studies = [
    {
      id: "s1",
      name: "Zorg bij Jan de Vries",
      interviewer: "Petra Jansen",
      participants: [{ id: "r1", code: "R01", attributes: {}, notes: "" }],
      pseudonyms: [
        { find: "Jan de Vries", replace: "[naam 1]" },
        { find: "Jan", replace: "[naam 1]" },
        { find: "Petra Jansen", replace: "[interviewer]" },
      ],
    } as unknown as Study,
  ];
  backend.failWrite = false;
  backend.written.clear();
  backend.deleted = [];
  backend.patches = [];
  backend.bumped = 0;
  backend.created = 0;
  backend.queued = 0;
  useBatch.setState({
    phase: "setup",
    stopping: null,
    items: [{ path: PATH, root: null, name: "Gesprek Jan de Vries", duration: 10, include: true, existing: false, state: "waiting", fraction: 0, outputs: [] }],
    config: { ...useBatch.getState().config, formats: ["txt"], timestamps: false, destination: "source", folder: null, onExists: "overwrite", keep, studyId, kind: "conversation" },
  });
}

async function runBatch() {
  useBatch.getState().start();
  await vi.waitFor(() => expect(useBatch.getState().phase).toBe("finished"), { timeout: 5000 });
  return useBatch.getState().items[0];
}

describe("batch run", () => {
  beforeEach(() => vi.clearAllMocks());

  it("checks all 16 combinations of two files and two formats independently", async () => {
    for (let mask = 0; mask < 16; mask++) {
      setUp(false, null);
      const item = useBatch.getState().items[0];
      useBatch.setState({ items: ["a.wav", "b.wav"].map((path) => ({ ...item, path })) });
      ["a.txt", "a.docx", "b.txt", "b.docx"].forEach((path, i) => {
        if (mask & (1 << i)) backend.written.set(path, "old");
      });
      useBatch.getState().setConfig({ formats: ["txt", "docx"] });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(useBatch.getState().items.map((i) => i.existing)).toEqual([(mask & 3) === 3, (mask & 12) === 12]);
    }
  });

  it("resumes a collision without skipping the second recording or taking a real numbered name", async () => {
    setUp(false, null);
    const item = useBatch.getState().items[0];
    useBatch.setState({ items: ["x.mp4", "x (2).wav", "x.m4a"].map((path) => ({ ...item, path })) });
    backend.written.set("x.txt", "old");
    backend.written.set("x (2).txt", "other");
    useBatch.getState().setConfig({ formats: ["txt"], onExists: "skip" });
    await vi.waitFor(() => expect(useBatch.getState().items.map((i) => i.existing)).toEqual([false, true, true]));
    expect((await runBatch()).outputs).toEqual(["x (3).txt"]);
    expect(backend.written.get("x.txt")).toBe("old");
    expect(backend.queued).toBe(1);
  });

  it("writes the text and deletes the temporary project", async () => {
    setUp(false, null);
    const item = await runBatch();
    expect(item.state).toBe("done");
    expect(backend.written.get("D:\\Opnames\\Gesprek Jan de Vries.txt")).toContain("Ik ben Jan [uhm] de Vries.");
    expect(backend.deleted).toEqual(["p1"]);
  });

  it("pseudonymises with the study's rules when kept in a study, the header too", async () => {
    setUp(true, "s1");
    const item = await runBatch();
    expect(item.state).toBe("done");
    const text = backend.written.get("D:\\Opnames\\Gesprek Jan de Vries.txt") ?? "";
    expect(text).toContain("[naam 1]");
    expect(text).toContain("[interviewer]");
    expect(text).not.toMatch(/Jan|Vries|Petra/);
    // Kept as asked: nothing deleted.
    expect(backend.deleted).toEqual([]);
  });

  it("keeps the transcription as an interview when nothing could be written", async () => {
    setUp(false, null);
    backend.failWrite = true;
    const item = await runBatch();
    expect(item.state).toBe("failed");
    expect(item.error).toContain("The disk is full.");
    expect(item.error).toContain("kept as an interview in the library");
    // Not deleted: made an ordinary interview, and the library is refreshed.
    expect(backend.deleted).toEqual([]);
    expect(backend.patches).toEqual([{ batch: false }]);
    expect(backend.bumped).toBeGreaterThan(0);
  });

  it("runs a file kept after a failed write again by writing it, not by transcribing it twice", async () => {
    for (const keep of [false, true]) {
      setUp(keep, null);
      backend.failWrite = true;
      expect((await runBatch()).state).toBe("failed");
      expect(backend.created).toBe(1);
      expect(backend.queued).toBe(1);

      // The disk has room again: "Run the rest again".
      backend.failWrite = false;
      useBatch.getState().retry();
      await vi.waitFor(() => expect(useBatch.getState().phase).toBe("finished"), { timeout: 5000 });
      const item = useBatch.getState().items[0];
      expect(item.state).toBe("done");
      expect(backend.written.get("D:\\Opnames\\Gesprek Jan de Vries.txt")).toContain("Ik ben Jan [uhm] de Vries.");
      // The kept interview is written from; no second interview, no second transcription.
      expect(backend.created).toBe(1);
      expect(backend.queued).toBe(1);
      // And it stays in the library, as the researcher was told.
      expect(backend.deleted).toEqual([]);
    }
  });
});
