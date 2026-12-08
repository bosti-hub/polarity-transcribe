// A folder the app keeps an eye on while it runs. A recording that appears there (from a phone
// that syncs through OneDrive, iCloud or Google Drive, or copied from a recorder's card) becomes
// an interview by itself, in the chosen study, and is transcribed straight away if asked. Only
// recordings that arrive after the folder was chosen count: what was already there stays put.

import { api, errorMessage } from "./api";
import { translate } from "./i18n";
import { lastInterviewLanguage } from "./languages";
import { AUDIO_EXTENSIONS } from "./platform";
import { activeModel, useApp } from "./store";

const INTERVAL_MS = 15_000;
/** Remembered paths per folder; more than this and the oldest are forgotten. */
const MAX_SEEN = 5000;
const SEEN_PREFIX = "pt.watch.seen:";

const seenKey = (folder: string) => `${SEEN_PREFIX}${folder}`;

function loadSeen(folder: string): Set<string> {
  try {
    const raw = localStorage.getItem(seenKey(folder));
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function saveSeen(folder: string, seen: Set<string>) {
  try {
    localStorage.setItem(seenKey(folder), JSON.stringify([...seen].slice(-MAX_SEEN)));
  } catch {
    // Without storage a recording may be offered again after a restart; nothing is lost.
  }
}

/** "Interview_Sanne 3.m4a" → "Interview Sanne 3" */
function nameOf(path: string): string {
  return (path.split(/[\\/]/).pop() ?? "").replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim();
}

/** Remember everything in `folder` now, so only recordings that arrive later become interviews. */
export async function startWatching(folder: string): Promise<void> {
  lastSize.clear();
  failedOnce.clear();
  const files = await api.listMedia([folder], false, AUDIO_EXTENSIONS);
  saveSeen(folder, new Set(files.map((f) => f.path)));
}

/** Forget remembered file paths of a stopped or replaced watched folder. */
export function stopWatching(folder?: string): void {
  lastSize.clear();
  failedOnce.clear();
  try {
    if (folder) {
      localStorage.removeItem(seenKey(folder));
      return;
    }
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(SEEN_PREFIX)) keys.push(k);
    }
    for (const k of keys) localStorage.removeItem(k);
  } catch {
    // Storage unavailable.
  }
}

/** Size at the previous look, for files not taken yet: one that still grows is being written. */
const lastSize = new Map<string, number>();
/** Paths whose creation error was already shown once, so polling does not spam toasts. */
const failedOnce = new Set<string>();
let looking = false;

/** One look at the watched folder; new recordings whose size stayed the same become interviews. */
export async function lookAtFolder(): Promise<void> {
  const folder = useApp.getState().settings.watchFolder;
  if (!folder || looking) return;
  looking = true;
  try {
    const seen = loadSeen(folder);
    const fresh = (await api.listMedia([folder], false, AUDIO_EXTENSIONS)).map((f) => f.path).filter((p) => !seen.has(p));
    if (useApp.getState().settings.watchFolder !== folder) return;
    const freshSet = new Set(fresh);
    for (const p of lastSize.keys()) {
      if (!freshSet.has(p)) lastSize.delete(p);
    }
    if (fresh.length === 0) return;
    const sizes = await api.fileSizes(fresh);
    if (useApp.getState().settings.watchFolder !== folder) return;
    const ready: string[] = [];
    fresh.forEach((path, i) => {
      const size = sizes[i];
      if (!size) lastSize.delete(path);
      else if (lastSize.get(path) === size) ready.push(path);
      else lastSize.set(path, size);
    });
    if (ready.length === 0) return;
    await addInterviews(folder, ready, seen);
  } catch {
    // The folder is gone or cannot be read (a disconnected drive): try again next time.
  } finally {
    looking = false;
  }
}

async function addInterviews(folder: string, paths: string[], seen: Set<string>) {
  const app = useApp.getState();
  const { settings } = app;
  const studyId = settings.watchStudy && app.studies.some((s) => s.id === settings.watchStudy) ? settings.watchStudy : null;
  const transcribe = settings.watchTranscribe && activeModel(app.models, settings) !== null;
  const jobs: { projectId: string; path: string; after?: () => void }[] = [];
  const added: string[] = [];
  for (const path of paths) {
    if (useApp.getState().settings.watchFolder !== folder) break;
    try {
      const p = await api.createProject(nameOf(path) || translate(settings.uiLanguage, "watch.untitled"), lastInterviewLanguage() ?? settings.uiLanguage, studyId);
      seen.add(path);
      lastSize.delete(path);
      failedOnce.delete(path);
      saveSeen(folder, seen);
      added.push(path);
      jobs.push({ projectId: p.id, path, after: transcribe ? () => void api.queueJobs([p.id]).catch(() => {}) : undefined });
    } catch (e) {
      // Keep the file out of `seen` so it can be retried on a future tick, and surface the error once.
      lastSize.delete(path);
      if (!failedOnce.has(path)) {
        failedOnce.add(path);
        app.toast(errorMessage(e), "error");
      }
    }
  }
  if (jobs.length === 0) return;
  if (studyId) void app.refreshStudies();
  app.importInBackground(jobs);
  app.bumpLibrary();
  const key = added.length === 1 ? "watch.added" : "watch.addedMany";
  app.toast(translate(settings.uiLanguage, key, { name: nameOf(added[0]), n: added.length }), "ok");
}

let timer: number | undefined;

/** Look at the watched folder every few seconds while the app runs. */
export function watchFolder() {
  if (timer !== undefined) return;
  timer = window.setInterval(() => void lookAtFolder(), INTERVAL_MS);
}
