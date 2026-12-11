import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WatchMemory } from "./types";

const listMedia = vi.fn();
const fileStamps = vi.fn();
const createProject = vi.fn();
const getProject = vi.fn();
const queueJobs = vi.fn();
// The watched folder's memory as the backend keeps it (watch.json beside settings.json).
let backend: WatchMemory | null = null;
const saveWatchMemory = vi.fn(async (m: WatchMemory) => void (backend = structuredClone(m)));
vi.mock("./api", () => ({
  api: {
    listMedia: (...a: unknown[]) => listMedia(...a),
    fileStamps: (...a: unknown[]) => fileStamps(...a),
    createProject: (...a: unknown[]) => createProject(...a),
    getProject: (...a: unknown[]) => getProject(...a),
    queueJobs: (...a: unknown[]) => queueJobs(...a),
    loadWatchMemory: async (folder: string) => (backend?.folder === folder ? structuredClone(backend) : null),
    saveWatchMemory: (m: WatchMemory) => saveWatchMemory(m),
    forgetWatchMemory: async (folder: string | null) => {
      if (!folder || backend?.folder === folder) backend = null;
    },
  },
  errorMessage: (e: unknown) => (e instanceof Error ? e.message : String(e)),
  isTauri: false,
}));

type Job = { projectId: string; path: string; after?: () => void; failed?: (e: unknown) => void };
const state = {
  settings: { watchFolder: "/in", watchStudy: "", watchTranscribe: true, uiLanguage: "nl" },
  studies: [] as { id: string }[],
  models: [{ id: "turbo", installed: true }],
  importInBackground: vi.fn((_jobs: Job[]) => {}),
  bumpLibrary: vi.fn(),
  toast: vi.fn(),
  refreshStudies: vi.fn(),
};
vi.mock("./store", () => ({
  useApp: Object.assign(() => "nl", { getState: () => state }),
  activeModel: (models: unknown[]) => models[0] ?? null,
}));

// The node test environment has no localStorage.
const stored = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => void stored.set(k, v),
  removeItem: (k: string) => void stored.delete(k),
  clear: () => stored.clear(),
  key: (i: number) => [...stored.keys()][i] ?? null,
  get length() {
    return stored.size;
  },
} as Storage;

/** The module afresh, as after a restart of the app. */
const load = async () => {
  vi.resetModules();
  return import("./watch");
};

const files = (...paths: string[]) => paths.map((path) => ({ path, root: "/in" }));
/** Size and modification time per path; a file not listed here has stamp { size 5000, time 1 }. */
const stamps = new Map<string, { size: number; modified: number; writing?: boolean }>();
const jobs = (): Job[] => state.importInBackground.mock.calls.flatMap((c) => c[0]);
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("a watched folder", () => {
  beforeEach(() => {
    stored.clear();
    stamps.clear();
    backend = null;
    vi.clearAllMocks();
    createProject.mockImplementation(async (name: string) => ({ id: `id-${name}` }));
    getProject.mockImplementation(async (id: string) => ({ id, sources: [null, null] }));
    queueJobs.mockResolvedValue(undefined);
    fileStamps.mockImplementation(async (paths: string[]) =>
      paths.map((p) => {
        const s = stamps.get(p) ?? { size: 5000, modified: 1 };
        return { writing: false, ...s };
      }),
    );
  });

  it("leaves what was there and takes a new recording once its size and time hold", async () => {
    const { lookAtFolder, startWatching } = await load();
    listMedia.mockResolvedValue(files("/in/old.m4a"));
    await startWatching("/in");

    listMedia.mockResolvedValue(files("/in/old.m4a", "/in/Interview_Sanne.m4a"));
    await lookAtFolder();
    expect(createProject).not.toHaveBeenCalled();

    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(1);
    expect(createProject.mock.calls[0][0]).toBe("Interview Sanne");
    expect(fileStamps).toHaveBeenLastCalledWith(["/in/Interview_Sanne.m4a"]);
    expect(jobs()).toHaveLength(1);
    jobs()[0].after?.();
    expect(queueJobs).toHaveBeenCalledWith(["id-Interview Sanne"]);

    // Taken once only.
    await lookAtFolder();
    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(1);
    expect(jobs()).toHaveLength(1);
  });

  it("waits while a file is still being written", async () => {
    const { lookAtFolder, startWatching } = await load();
    listMedia.mockResolvedValue([]);
    await startWatching("/in");
    listMedia.mockResolvedValue(files("/in/new.wav"));
    for (const size of [100, 4000, 9000]) {
      stamps.set("/in/new.wav", { size, modified: size });
      await lookAtFolder();
    }
    expect(createProject).not.toHaveBeenCalled();
    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(1);
  });

  it("waits while the file's time still moves, even at its final size", async () => {
    const { lookAtFolder, startWatching } = await load();
    listMedia.mockResolvedValue([]);
    await startWatching("/in");
    listMedia.mockResolvedValue(files("/in/copy.mp4"));
    // Explorer and robocopy set the final size first, then fill the file.
    for (const modified of [10, 20, 30]) {
      stamps.set("/in/copy.mp4", { size: 80_000, modified });
      await lookAtFolder();
    }
    expect(createProject).not.toHaveBeenCalled();
    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(1);
  });

  it("waits while another program still has the file open for writing", async () => {
    const { lookAtFolder, startWatching } = await load();
    listMedia.mockResolvedValue([]);
    await startWatching("/in");
    listMedia.mockResolvedValue(files("/in/locked.m4a"));
    stamps.set("/in/locked.m4a", { size: 5000, modified: 1, writing: true });
    for (let i = 0; i < 3; i++) await lookAtFolder();
    expect(createProject).not.toHaveBeenCalled();
    stamps.set("/in/locked.m4a", { size: 5000, modified: 1 });
    await lookAtFolder();
    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(1);
  });

  it("tries a recording whose import fails again, into the same interview, and gives up once", async () => {
    const { lookAtFolder, startWatching } = await load();
    listMedia.mockResolvedValue([]);
    await startWatching("/in");
    listMedia.mockResolvedValue(files("/in/broken.mp4"));
    for (let i = 1; i <= 5; i++) {
      await lookAtFolder();
      await lookAtFolder();
      expect(jobs()).toHaveLength(i);
      expect(jobs()[i - 1].projectId).toBe("id-broken");
      jobs()[i - 1].failed?.(new Error("moov atom not found"));
      await flush();
    }
    expect(createProject).toHaveBeenCalledTimes(1);
    const errors = state.toast.mock.calls.filter((c) => c[1] === "error");
    expect(errors).toHaveLength(1);
    expect(errors[0][0]).toContain("broken");
    expect(errors[0][0]).toContain("moov atom not found");
    // Given up: left alone from now on.
    await lookAtFolder();
    await lookAtFolder();
    expect(jobs()).toHaveLength(5);
  });

  it("reads a recording in after a restart when the app closed before its import ran", async () => {
    let watch = await load();
    listMedia.mockResolvedValue([]);
    await watch.startWatching("/in");
    listMedia.mockResolvedValue(files("/in/late.m4a"));
    await watch.lookAtFolder();
    await watch.lookAtFolder();
    expect(jobs()).toHaveLength(1);
    await flush();

    // The app closes with the import still waiting in line.
    watch = await load();
    await watch.lookAtFolder();
    await watch.lookAtFolder();
    expect(jobs()).toHaveLength(2);
    expect(jobs()[1].projectId).toBe("id-late");
    expect(createProject).toHaveBeenCalledTimes(1);
    jobs()[1].after?.();
    await flush();

    watch = await load();
    await watch.lookAtFolder();
    await watch.lookAtFolder();
    expect(jobs()).toHaveLength(2);
  });

  it("retries a file whose project creation fails instead of permanently skipping it", async () => {
    const { lookAtFolder, startWatching } = await load();
    listMedia.mockResolvedValue([]);
    await startWatching("/in");

    listMedia.mockResolvedValue(files("/in/retry.wav"));
    await lookAtFolder();
    createProject.mockRejectedValueOnce(new Error("disk full"));
    await lookAtFolder();
    expect(state.importInBackground).not.toHaveBeenCalled();

    // Next two ticks: file re-stabilizes and succeeds.
    await lookAtFolder();
    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(2);
    expect(state.importInBackground).toHaveBeenCalledTimes(1);
  });

  it("never forgets a remembered path that is still in the folder", async () => {
    const { lookAtFolder, startWatching } = await load();
    const many = Array.from({ length: 5001 }, (_, i) => `/in/${String(i).padStart(4, "0")}.m4a`);
    listMedia.mockResolvedValue(files(...many));
    await startWatching("/in");
    await lookAtFolder();
    await lookAtFolder();
    expect(createProject).not.toHaveBeenCalled();
    expect(backend?.seen).toHaveLength(5001);
  });

  it("forgets the oldest paths that are gone past the limit, and nothing on an empty listing", async () => {
    const { lookAtFolder, startWatching } = await load();
    const gone = Array.from({ length: 6000 }, (_, i) => `/in/gone ${i}.m4a`);
    listMedia.mockResolvedValue(files("/in/keep.m4a", ...gone));
    await startWatching("/in");
    // A disconnected drive lists nothing: that is no reason to forget.
    listMedia.mockResolvedValue([]);
    await lookAtFolder();
    expect(backend?.seen).toHaveLength(6001);
    listMedia.mockResolvedValue(files("/in/keep.m4a"));
    await lookAtFolder();
    await flush();
    expect(backend?.seen).toHaveLength(5001);
    expect(backend?.seen).toContain("/in/keep.m4a");
    expect(backend?.seen).toContain("/in/gone 5999.m4a");
    expect(backend?.seen).not.toContain("/in/gone 0.m4a");
    await lookAtFolder();
    expect(createProject).not.toHaveBeenCalled();
  });

  it("does not take everything in a folder whose list was lost", async () => {
    const { lookAtFolder } = await load();
    listMedia.mockResolvedValue(files("/in/a.m4a", "/in/b.m4a"));
    await lookAtFolder();
    await lookAtFolder();
    await lookAtFolder();
    expect(createProject).not.toHaveBeenCalled();
    listMedia.mockResolvedValue(files("/in/a.m4a", "/in/b.m4a", "/in/c.m4a"));
    await lookAtFolder();
    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(1);
    expect(createProject.mock.calls[0][0]).toBe("c");
  });

  it("takes over the list an older version kept in the web view's storage", async () => {
    const { lookAtFolder } = await load();
    stored.set("pt.watch.seen:/in", JSON.stringify(["/in/old.m4a"]));
    listMedia.mockResolvedValue(files("/in/old.m4a", "/in/new.m4a"));
    await lookAtFolder();
    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(1);
    expect(createProject.mock.calls[0][0]).toBe("new");
    expect(backend?.seen).toEqual(["/in/old.m4a"]);
    expect(stored.size).toBe(0);
  });

  it("clears remembered file paths when stopping", async () => {
    const { startWatching, stopWatching } = await load();
    listMedia.mockResolvedValue(files("/in/secret_participant.m4a"));
    stored.set("pt.watch.seen:/elsewhere", "[]");
    await startWatching("/in");
    expect(backend?.seen).toEqual(["/in/secret_participant.m4a"]);
    await stopWatching();
    expect(backend).toBeNull();
    expect(stored.size).toBe(0);
  });
});
