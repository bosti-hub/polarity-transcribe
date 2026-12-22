// Linking the researcher's own text to the recording: once, whoever asks first, and the codings
// moved once (a second run would move them again).

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ManualText, Project, ProjectExtras, Transcript } from "./types";

const backend = vi.hoisted(() => ({
  manual: null as ManualText | null,
  transcript: { version: 1, language: "nl", duration: 60, speakers: [], paragraphs: [] } as unknown as Transcript,
  extras: {} as ProjectExtras,
  status: "ready",
  saves: 0,
  /** The app is closed (or the disk is full) when the marker is written. */
  stopBeforeMarker: false,
}));

vi.mock("./api", () => ({
  api: {
    loadManual: async () => backend.manual,
    getProject: async () => ({ id: "p", status: backend.status, sources: [{ fileName: "a.wav" }], trimStart: 0 }) as unknown as Project,
    loadTranscript: async () => backend.transcript,
    loadExtras: async () => backend.extras,
    saveTranscript: async (_id: string, t: Transcript) => {
      backend.transcript = t;
    },
    saveExtras: async (_id: string, e: ProjectExtras) => {
      backend.saves++;
      backend.extras = e;
    },
    saveManual: async (_id: string, m: ManualText) => {
      if (!m.pending && backend.stopBeforeMarker) throw new Error("disk full");
      backend.manual = m;
    },
  },
}));
vi.mock("./store", () => ({ useApp: () => "en" }));
vi.mock("./manual", async (actual) => ({
  ...(await actual<typeof import("./manual")>()),
  hasAudio: () => true,
  // The recording starts 10 s later than the typed text's made-up times.
  syncTranscript: (manual: Transcript) => ({ transcript: manual, remap: (t: number) => t + 10, matched: 9, words: 10, missing: [] }),
}));

import { linkPending, loadLinkedTranscript } from "./link";

const typed = { version: 1, language: "nl", duration: 60, speakers: [], paragraphs: [{ id: "typed", speaker: "S1", start: 0, end: 5, items: [] }] } as unknown as Transcript;

beforeEach(() => {
  backend.manual = { transcript: typed, pending: true };
  backend.transcript = { version: 1, language: "nl", duration: 60, speakers: [], paragraphs: [] } as unknown as Transcript;
  backend.extras = { codings: [{ id: "c", code: "x", s: 1, e: 2, speaker: "S1", memo: "", createdAt: 0 }] } as unknown as ProjectExtras;
  backend.status = "ready";
  backend.saves = 0;
  backend.stopBeforeMarker = false;
});

describe("linking the researcher's text", () => {
  it("runs once when the job's end and the editor ask at the same time", async () => {
    const [a, b] = await Promise.all([linkPending("p"), linkPending("p")]);
    expect(a).toBe(b);
    expect(backend.saves).toBe(1);
    expect(backend.extras.codings?.[0]).toMatchObject({ s: 11, e: 12 });
    expect(backend.manual?.pending).toBe(false);
    // Asked again later: nothing waits any more, the codings stay where they are.
    expect(await linkPending("p")).toBeNull();
    expect(backend.extras.codings?.[0]).toMatchObject({ s: 11, e: 12 });
  });

  it("does not move the codings a second time when it was cut short after they were saved", async () => {
    backend.stopBeforeMarker = true;
    await expect(linkPending("p")).rejects.toThrow("disk full");
    expect(backend.extras.codings?.[0]).toMatchObject({ s: 11, e: 12 });
    backend.stopBeforeMarker = false;
    await linkPending("p");
    expect(backend.extras.codings?.[0]).toMatchObject({ s: 11, e: 12 });
    expect(backend.manual).toMatchObject({ pending: false });
  });

  it("gives a study reader the researcher's text, not the recogniser's", async () => {
    const t = await loadLinkedTranscript("p");
    expect(t.paragraphs[0]?.id).toBe("typed");
  });

  it("waits while the transcription is not done", async () => {
    backend.status = "queued";
    expect(await linkPending("p")).toBeNull();
    expect(backend.manual?.pending).toBe(true);
    expect(backend.saves).toBe(0);
  });
});
