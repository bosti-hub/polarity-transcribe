// QA harness: an in-memory backend that keeps everything that is written, copied or named.
import * as fx from "./fixture";
import type { Written } from "./fixture";

export const written: Written[] = [];
export const clips: unknown[][] = [];
export const take = () => written.splice(0);
/** Overrides per test. */
export const data = { study: fx.study(), projects: fx.projects(), transcript: fx.transcriptOf, extras: fx.extrasOf };
export const resetData = () => Object.assign(data, { study: fx.study(), projects: fx.projects(), transcript: fx.transcriptOf, extras: fx.extrasOf });

export const platform = {
  AUDIO_EXTENSIONS: ["m4a"],
  isVideoPath: () => true,
  pickFolder: async () => "/keuze",
  pickSavePath: async (name: string, ext: string) => {
    const path = `/keuze/${name.toLowerCase().endsWith(`.${ext}`) ? name : `${name}.${ext}`}`;
    written.push({ path, bytes: "" });
    return path;
  },
};
export const clipboard = { copyText: async (text: string) => void written.push({ path: "clipboard", bytes: text }) };
export const apiModule = {
  isTauri: false,
  errorMessage: (e: unknown) => String(e instanceof Error ? e.stack : e),
  events: {},
  sourceFolderOf: async () => null,
  api: {
    mediaInfo: async () => ({ duration: 120, video: true, lead: 0 }),
    filesExist: async (paths: string[]) => paths.map(() => false),
    embedSubtitles: async (_: string, srt: string, _language: string, path: string) => void written.push({ path, bytes: srt }),
    loadManual: async () => null,
    loadReport: async () => ({ model: "ggml-large-v3-turbo-q8_0.bin", method: "own_mic" }),
    loadTranscript: async (id: string) => data.transcript(id),
    loadExtras: async (id: string) => data.extras(id),
    listProjects: async () => data.projects,
    updateStudy: async (_: string, patch: object) => ({ ...data.study, ...patch }),
    writeFile: async (path: string, bytes: Uint8Array) => void written.push({ path, bytes }),
    copyOriginal: async (_: string, path: string) => (written.push({ path, bytes: "" }), true),
    exportClip: async (...a: unknown[]) => (clips.push(a), void written.push({ path: String(a[3]), bytes: "" })),
    exportRecording: async (_: string, path: string) => void written.push({ path, bytes: "" }),
    revealInFolder: async () => {},
  },
};
