import { beforeEach, describe, expect, it, vi } from "vitest";

const listMedia = vi.fn();
const fileSizes = vi.fn();
const createProject = vi.fn();
const queueJobs = vi.fn();
vi.mock("./api", () => ({
  api: {
    listMedia: (...a: unknown[]) => listMedia(...a),
    fileSizes: (...a: unknown[]) => fileSizes(...a),
    createProject: (...a: unknown[]) => createProject(...a),
    queueJobs: (...a: unknown[]) => queueJobs(...a),
  },
  errorMessage: (e: unknown) => (e instanceof Error ? e.message : String(e)),
  isTauri: false,
}));

const state = {
  settings: { watchFolder: "/in", watchStudy: "", watchTranscribe: true, uiLanguage: "nl" },
  studies: [] as { id: string }[],
  models: [{ id: "turbo", installed: true }],
  importInBackground: vi.fn(),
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

import { lookAtFolder, startWatching, stopWatching } from "./watch";

const files = (...paths: string[]) => paths.map((path) => ({ path, root: "/in" }));

describe("a watched folder", () => {
  beforeEach(() => {
    stored.clear();
    vi.clearAllMocks();
    createProject.mockImplementation(async (name: string) => ({ id: `id-${name}` }));
    queueJobs.mockResolvedValue(undefined);
  });

  it("leaves what was there and takes a new recording once its size holds", async () => {
    listMedia.mockResolvedValue(files("/in/old.m4a"));
    await startWatching("/in");

    listMedia.mockResolvedValue(files("/in/old.m4a", "/in/Interview_Sanne.m4a"));
    fileSizes.mockResolvedValue([5000]);
    await lookAtFolder();
    expect(createProject).not.toHaveBeenCalled();

    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(1);
    expect(createProject.mock.calls[0][0]).toBe("Interview Sanne");
    expect(fileSizes).toHaveBeenLastCalledWith(["/in/Interview_Sanne.m4a"]);
    const [jobs] = state.importInBackground.mock.calls[0];
    expect(jobs).toHaveLength(1);
    jobs[0].after();
    expect(queueJobs).toHaveBeenCalledWith(["id-Interview Sanne"]);

    // Taken once only.
    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(1);
  });

  it("waits while a file is still being written", async () => {
    listMedia.mockResolvedValue([]);
    await startWatching("/in");
    listMedia.mockResolvedValue(files("/in/new.wav"));
    for (const size of [100, 4000, 9000]) {
      fileSizes.mockResolvedValue([size]);
      await lookAtFolder();
    }
    expect(createProject).not.toHaveBeenCalled();
    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(1);
  });

  it("retries a file whose project creation fails instead of permanently skipping it", async () => {
    listMedia.mockResolvedValue([]);
    await startWatching("/in");

    listMedia.mockResolvedValue(files("/in/retry.wav"));
    fileSizes.mockResolvedValue([2048]);
    await lookAtFolder();
    createProject.mockRejectedValueOnce(new Error("disk full"));
    await lookAtFolder();
    expect(state.toast).toHaveBeenCalledWith("disk full", "error");
    expect(state.importInBackground).not.toHaveBeenCalled();

    // Next two ticks: file re-stabilizes and succeeds.
    await lookAtFolder();
    await lookAtFolder();
    expect(createProject).toHaveBeenCalledTimes(2);
    expect(state.importInBackground).toHaveBeenCalledTimes(1);
  });

  it("clears remembered file paths from storage when stopping", async () => {
    listMedia.mockResolvedValue(files("/in/secret_participant.m4a"));
    await startWatching("/in");
    expect(stored.size).toBe(1);
    stopWatching();
    expect(stored.size).toBe(0);
  });
});
