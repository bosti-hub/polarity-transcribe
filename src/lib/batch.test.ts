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
  /** What the recordings are, by path. */
  media: new Map<string, { duration: number; video: boolean; lead: number }>(),
  found: [] as { path: string; root: string | null }[],
  copies: [] as { from: string; srt: string; language: string; to: string }[],
  failCopy: false,
  slow: 0,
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
      return { ...backend.project, id: `p${backend.created}` };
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
    getProject: async (id: string) => ({ ...backend.project, id }),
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
    listMedia: async (_paths: string[], recursive: boolean) => backend.found.filter((f) => recursive || !f.path.includes("/sub/")),
    mediaInfo: async (path: string) => {
      if (backend.slow) await new Promise((resolve) => setTimeout(resolve, backend.slow));
      return backend.media.get(path) ?? null;
    },
    embedSubtitles: async (from: string, srt: string, language: string, to: string) => {
      if (backend.failCopy) throw new Error("odd video");
      backend.copies.push({ from, srt, language, to });
      backend.written.set(to, "video");
      return to;
    },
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
    language: "nl",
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
  backend.failCopy = false;
  backend.slow = 0;
  backend.copies = [];
  backend.media.clear();
  backend.found = [];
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
    config: { ...useBatch.getState().config, formats: ["txt"], timestamps: false, destination: "source", folder: null, onExists: "overwrite", keep, studyId, kind: "conversation", language: "nl", speakers: 2, embed: false, recursive: true },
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
    expect(backend.patches.at(-1)).toEqual({ batch: false });
    expect(backend.bumped).toBeGreaterThan(0);
  });

  /** The files of a chosen folder: a lecture with a picture, one with only sound, and an earlier copy. */
  async function aFolder() {
    backend.found = ["/m/les.mp4", "/m/sub/gast.mov", "/m/geluid.m4a", "/m/les (subtitled).mp4"].map((path) => ({ path, root: "/m" }));
    backend.media.set("/m/les.mp4", { duration: 10, video: true, lead: 2 });
    backend.media.set("/m/sub/gast.mov", { duration: 10, video: true, lead: 0 });
    backend.media.set("/m/geluid.m4a", { duration: 10, video: false, lead: 0 });
    useBatch.getState().clear();
    await useBatch.getState().addPaths(["/m"]);
    await vi.waitFor(() => expect(useBatch.getState().items.every((i) => i.duration !== undefined)).toBe(true));
  }

  it("puts the subtitles into a copy of every video, at the time the player shows", async () => {
    setUp(false, null);
    useBatch.getState().setConfig({ formats: ["srt"], embed: true, onExists: "skip" });
    await aFolder();
    // A copy from an earlier run is not a new recording.
    expect(useBatch.getState().items.map((i) => i.path)).toEqual(["/m/geluid.m4a", "/m/les.mp4", "/m/sub/gast.mov"]);
    await runBatch();
    const items = useBatch.getState().items;
    expect(items.map((i) => [i.state, i.note])).toEqual([["done", undefined], ["done", undefined], ["done", undefined]]);
    expect(backend.copies.map((c) => [c.from, c.to, c.language])).toEqual([
      ["/m/les.mp4", "/m/les (subtitled).mp4", "nl"],
      ["/m/sub/gast.mov", "/m/sub/gast (subtitled).mov", "nl"],
    ]);
    // The sound of this video starts two seconds late: both files say so.
    expect(backend.copies[0].srt).toContain("00:00:02,000 -->");
    expect(backend.written.get("/m/les.srt")).toBe(backend.copies[0].srt);
    expect(backend.copies[1].srt).toContain("00:00:00,000 -->");

    // Again over the same folder: everything is there, the copies count too.
    useBatch.getState().reset();
    await aFolder();
    await vi.waitFor(() => expect(useBatch.getState().items.map((i) => i.existing)).toEqual([true, true, true]));
    backend.written.delete("/m/les (subtitled).mp4");
    useBatch.getState().setConfig({ embed: true });
    await vi.waitFor(() => expect(useBatch.getState().items.map((i) => i.existing)).toEqual([true, false, true]));
  });

  it("started while the files are measured, it still skips what is done", async () => {
    setUp(false, null);
    useBatch.getState().setConfig({ formats: ["srt"], embed: true, onExists: "skip" });
    await aFolder();
    for (const path of ["/m/les.srt", "/m/les (subtitled).mp4", "/m/geluid.srt", "/m/sub/gast.srt"]) backend.written.set(path, "old");
    backend.slow = 20;
    useBatch.getState().clear();
    await useBatch.getState().addPaths(["/m"]);
    await runBatch();
    // Only the lecture without its copy.
    expect(backend.queued).toBe(1);
    expect(backend.copies.map((c) => c.from)).toEqual(["/m/sub/gast.mov"]);
    expect(backend.written.get("/m/les.srt")).toBe("old");
  });

  it("keeps the text when a video cannot take the subtitles, and says so", async () => {
    setUp(false, null);
    backend.failCopy = true;
    useBatch.getState().setConfig({ formats: ["srt"], embed: true });
    await aFolder();
    await runBatch();
    const item = useBatch.getState().items[1];
    expect([item.state, item.note, item.outputs]).toEqual(["done", "odd video", ["/m/les.srt"]]);
    expect(backend.deleted).toHaveLength(3);
  });

  it("makes no copies without a subtitle format", async () => {
    setUp(false, null);
    useBatch.getState().setConfig({ formats: ["txt"], embed: true });
    await aFolder();
    await runBatch();
    expect(backend.copies).toEqual([]);
    expect(useBatch.getState().items.every((i) => i.outputs.length === 1)).toBe(true);
  });

  it("reads the folders again when subfolders are switched on or off", async () => {
    setUp(false, null);
    await aFolder();
    useBatch.getState().setConfig({ recursive: false });
    expect(useBatch.getState().items.map((i) => i.path)).toEqual(["/m/geluid.m4a", "/m/les.mp4"]);
    useBatch.getState().setConfig({ recursive: true });
    await vi.waitFor(() => expect(useBatch.getState().items.map((i) => i.path)).toEqual(["/m/geluid.m4a", "/m/les.mp4", "/m/sub/gast.mov"]));
    // What was unticked stays so.
    useBatch.getState().setInclude("/m/sub/gast.mov", false);
    useBatch.getState().setConfig({ recursive: false });
    useBatch.getState().setConfig({ recursive: true });
    await vi.waitFor(() => expect(useBatch.getState().items).toHaveLength(3));
    expect(useBatch.getState().items[2].include).toBe(false);
  });

  it("finds a folder that has recordings only in its subfolders once those are switched on", async () => {
    setUp(false, null);
    useBatch.getState().clear();
    useBatch.getState().setConfig({ recursive: false });
    backend.found = [{ path: "/m/sub/a.m4a", root: "/m" }];
    backend.media.set("/m/sub/a.m4a", { duration: 10, video: false, lead: 0 });
    await useBatch.getState().addPaths(["/m"]);
    expect(useBatch.getState().items).toEqual([]);
    useBatch.getState().setConfig({ recursive: true });
    await vi.waitFor(() => expect(useBatch.getState().items.map((i) => i.path)).toEqual(["/m/sub/a.m4a"]));
  });

  it("uses the number of speakers and the language of the run, also in a study with another language", async () => {
    setUp(true, "s1");
    useBatch.getState().setConfig({ speakers: 4, language: "de" });
    await runBatch();
    expect(backend.patches[0]).toMatchObject({ speakerCount: 4, language: "de" });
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
