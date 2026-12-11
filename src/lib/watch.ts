// A folder the app keeps an eye on while it runs. A recording that appears there (from a phone
// that syncs through OneDrive, iCloud or Google Drive, or copied from a recorder's card) becomes
// an interview by itself, in the chosen study, and is transcribed straight away if asked. Only
// recordings that arrive after the folder was chosen count: what was already there stays put.
//
// What the app remembers of the folder (the recordings it has taken or left alone, and those it
// is still reading in) is kept by the backend beside settings.json, so it survives a restart. A
// recording counts as taken only once it has been read in; a try that failed (a file not quite
// complete, or locked) is repeated a few times, and when the app was closed before it ran, the
// recording goes into the interview made for it the next time.

import { api, errorMessage } from "./api";
import { translate } from "./i18n";
import { lastInterviewLanguage } from "./languages";
import { AUDIO_EXTENSIONS } from "./platform";
import { activeModel, useApp } from "./store";
import type { WatchMemory } from "./types";

const INTERVAL_MS = 15_000;
/** Remembered paths that are no longer in the folder, at most; past this the oldest of them are forgotten. */
const MAX_GONE = 5000;
/** list_media stops at this many files: a listing that long may be incomplete. */
const LIST_LIMIT = 5000;
/** Tries to read a new recording in; after the last the researcher is told, once, and it is left alone. */
const MAX_TRIES = 5;
/** Where versions before 1.0 kept the seen list (the web view's storage). */
const SEEN_PREFIX = "pt.watch.seen:";

interface Memory {
  folder: string;
  seen: Set<string>;
  /** Path -> the interview made for it (if any) and the failed tries so far. */
  waiting: Map<string, { projectId?: string; tries: number }>;
}

let memory: Memory | null = null;
/** Writes of the memory, one after the other. */
let writing: Promise<unknown> = Promise.resolve();

function toStored(m: Memory): WatchMemory {
  return {
    folder: m.folder,
    seen: [...m.seen],
    waiting: [...m.waiting].map(([path, w]) => ({ path, projectId: w.projectId ?? null, tries: w.tries })),
  };
}

/** Write the memory; true when it was written. Unwritten, a recording may be offered again after a restart. */
function remember(m: Memory): Promise<boolean> {
  const stored = toStored(m);
  const done = writing.then(() => api.saveWatchMemory(stored)).then(
    () => true,
    () => false,
  );
  writing = done;
  return done;
}

function legacyKey(folder: string) {
  return `${SEEN_PREFIX}${folder}`;
}

function legacySeen(folder: string): string[] | null {
  try {
    const raw = localStorage.getItem(legacyKey(folder));
    return raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

/** Remove what versions before 1.0 kept in the web view's storage (of one folder, or all). */
function dropLegacy(folder?: string) {
  try {
    if (folder) return localStorage.removeItem(legacyKey(folder));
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

/** What is remembered of `folder`, or null when nothing is. */
async function recall(folder: string): Promise<Memory | null> {
  if (memory?.folder === folder) return memory;
  const stored = await api.loadWatchMemory(folder);
  if (stored) {
    memory = {
      folder,
      seen: new Set(stored.seen),
      waiting: new Map(stored.waiting.map((w) => [w.path, { projectId: w.projectId ?? undefined, tries: w.tries }])),
    };
    return memory;
  }
  const legacy = legacySeen(folder);
  if (!legacy) return null;
  memory = { folder, seen: new Set(legacy), waiting: new Map() };
  if (await remember(memory)) dropLegacy(folder);
  return memory;
}

/** "Interview_Sanne 3.m4a" → "Interview Sanne 3" */
function nameOf(path: string): string {
  return (path.split(/[\\/]/).pop() ?? "").replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim();
}

/** Remember everything in `folder` now, so only recordings that arrive later become interviews. */
export async function startWatching(folder: string): Promise<void> {
  lastStamp.clear();
  inFlight.clear();
  const files = await api.listMedia([folder], false, AUDIO_EXTENSIONS);
  memory = { folder, seen: new Set(files.map((f) => f.path)), waiting: new Map() };
  await remember(memory);
}

/** Forget remembered file paths of a stopped or replaced watched folder (of any when none is given). */
export function stopWatching(folder?: string): Promise<void> {
  lastStamp.clear();
  inFlight.clear();
  if (!folder || memory?.folder === folder) memory = null;
  dropLegacy(folder);
  const done = writing.then(() => api.forgetWatchMemory(folder ?? null)).catch(() => {});
  writing = done;
  return done;
}

/** Size and time at the previous look, for files not taken yet: one that still changes is being written. */
const lastStamp = new Map<string, string>();
/** Recordings whose import is queued or running. */
const inFlight = new Set<string>();
let looking = false;

/**
 * Paths no longer in the folder stay remembered too (a recording moved out and back is not new),
 * up to MAX_GONE; past that the oldest of them are forgotten. Paths still in the folder are never
 * forgotten, and an empty or possibly incomplete listing (a disconnected drive) forgets nothing.
 */
function forgetGone(m: Memory, listed: string[]): boolean {
  if (listed.length === 0 || listed.length >= LIST_LIMIT) return false;
  const present = new Set(listed);
  let excess = -MAX_GONE;
  for (const p of m.seen) if (!present.has(p)) excess++;
  if (excess <= 0) return false;
  for (const p of m.seen) {
    if (excess <= 0) break;
    if (!present.has(p)) {
      m.seen.delete(p);
      excess--;
    }
  }
  return true;
}

/** One look at the watched folder; new recordings whose size and time stayed the same become interviews. */
export async function lookAtFolder(): Promise<void> {
  const folder = useApp.getState().settings.watchFolder;
  if (!folder || looking) return;
  looking = true;
  try {
    const m = await recall(folder);
    const listed = (await api.listMedia([folder], false, AUDIO_EXTENSIONS)).map((f) => f.path);
    if (useApp.getState().settings.watchFolder !== folder) return;
    if (!m) {
      // Nothing remembered (the list was lost): what is there now stays put, as when the folder was chosen.
      memory = { folder, seen: new Set(listed), waiting: new Map() };
      await remember(memory);
      return;
    }
    if (forgetGone(m, listed)) void remember(m);
    const fresh = listed.filter((p) => !m.seen.has(p) && !inFlight.has(p));
    const freshSet = new Set(fresh);
    for (const p of lastStamp.keys()) {
      if (!freshSet.has(p)) lastStamp.delete(p);
    }
    if (fresh.length === 0) return;
    const stamps = await api.fileStamps(fresh);
    if (useApp.getState().settings.watchFolder !== folder || memory !== m) return;
    const ready: string[] = [];
    fresh.forEach((path, i) => {
      const s = stamps[i];
      // Empty, gone, or still open for writing (a copy in Explorer sets the final size first).
      if (!s || !s.size || s.writing) return void lastStamp.delete(path);
      const stamp = `${s.size}:${s.modified}`;
      if (lastStamp.get(path) === stamp) ready.push(path);
      else lastStamp.set(path, stamp);
    });
    if (ready.length === 0) return;
    await addInterviews(m, ready);
  } catch {
    // The folder is gone or cannot be read (a disconnected drive): try again next time.
  } finally {
    looking = false;
  }
}

/** Taken: never again. */
function settle(m: Memory, path: string) {
  inFlight.delete(path);
  m.seen.add(path);
  m.waiting.delete(path);
  if (memory === m) void remember(m);
}

/** A try that failed: again on a later look, until the last try. */
function failed(m: Memory, path: string, e: unknown) {
  inFlight.delete(path);
  lastStamp.delete(path);
  if (memory !== m) return;
  // Stopped by the researcher (or replaced by a recording they picked themselves): leave it.
  if (/\bcancelled\b/.test(errorMessage(e))) return settle(m, path);
  const w = m.waiting.get(path) ?? { tries: 0 };
  w.tries += 1;
  m.waiting.set(path, w);
  if (w.tries < MAX_TRIES) {
    void remember(m);
    return;
  }
  settle(m, path);
  const app = useApp.getState();
  app.toast(translate(app.settings.uiLanguage, "watch.failed", { name: nameOf(path), msg: errorMessage(e) }), "error");
}

/**
 * The interview a recording goes into: the one made for it before when that try did not finish
 * (it failed, or the app was closed first), else a new one. Null when there is nothing left to
 * do: the researcher deleted that interview, or it has a recording by now.
 */
async function interviewFor(m: Memory, path: string, studyId: string | null): Promise<{ id: string; made: boolean } | null> {
  const w = m.waiting.get(path);
  if (w?.projectId) {
    const p = await api.getProject(w.projectId).catch(() => null);
    if (!p || p.sources.some(Boolean)) {
      settle(m, path);
      return null;
    }
    return { id: p.id, made: false };
  }
  const { settings } = useApp.getState();
  const p = await api.createProject(nameOf(path) || translate(settings.uiLanguage, "watch.untitled"), lastInterviewLanguage() ?? settings.uiLanguage, studyId);
  // Noted before the import runs: closed before it does, the app picks it up again next time.
  m.waiting.set(path, { projectId: p.id, tries: w?.tries ?? 0 });
  await remember(m);
  return { id: p.id, made: true };
}

async function addInterviews(m: Memory, paths: string[]) {
  const app = useApp.getState();
  const { settings } = app;
  const studyId = settings.watchStudy && app.studies.some((s) => s.id === settings.watchStudy) ? settings.watchStudy : null;
  const transcribe = settings.watchTranscribe && activeModel(app.models, settings) !== null;
  const jobs: { projectId: string; path: string; after: () => void; failed: (e: unknown) => void }[] = [];
  const added: string[] = [];
  for (const path of paths) {
    if (memory !== m || useApp.getState().settings.watchFolder !== m.folder) break;
    lastStamp.delete(path);
    try {
      const target = await interviewFor(m, path, studyId);
      if (!target) continue;
      if (target.made) added.push(path);
      inFlight.add(path);
      jobs.push({
        projectId: target.id,
        path,
        after: () => {
          settle(m, path);
          if (transcribe) void api.queueJobs([target.id]).catch(() => {});
        },
        failed: (e) => failed(m, path, e),
      });
    } catch (e) {
      // The interview could not be made: that counts as a try too.
      failed(m, path, e);
    }
  }
  if (jobs.length === 0) return;
  if (studyId && added.length) void app.refreshStudies();
  app.importInBackground(jobs);
  app.bumpLibrary();
  if (added.length === 0) return;
  const key = added.length === 1 ? "watch.added" : "watch.addedMany";
  app.toast(translate(settings.uiLanguage, key, { name: nameOf(added[0]), n: added.length }), "ok");
}

let timer: number | undefined;

/** Look at the watched folder every few seconds while the app runs. */
export function watchFolder() {
  if (timer !== undefined) return;
  timer = window.setInterval(() => void lookAtFolder(), INTERVAL_MS);
}
