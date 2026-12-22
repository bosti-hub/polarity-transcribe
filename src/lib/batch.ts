// Batch runs: many recordings transcribed one after another with one set of options, each
// written straight to a file. Every recording becomes a hidden project (`batch: true`) that is
// deleted again once its transcript is written, unless the researcher chose to keep them as
// interviews, or the transcript could not be written: then it is kept as an interview, so hours
// of transcription are not lost. The backend queue puts interviews ahead of batch files, and
// removes batch files left over after a crash at the next start; re-running the same folder
// skips what is done.

import { create } from "zustand";
import { exportTranscript } from "../export";
import { anonymizeText, mergeRules } from "./anonymize";
import { api, errorMessage, events, type MediaFile } from "./api";
import { BATCH_FORMATS, comparePaths, numbered, planOutputs, stemOf, subfolderOf, SUBTITLED, videoCopyPath, withoutVideoCopies, type BatchFormat } from "./batchPaths";
import { translate } from "./i18n";
import { exportContext } from "./interviews";
import { AUDIO_EXTENSIONS, isAudioPath } from "./platform";
import { useApp } from "./store";
import { loadStudyRules } from "./studyRules";
import { isInterviewLanguage } from "./languages";
import type { InterviewLanguage, JobProgress, ProjectPatch } from "./types";

export type BatchKind = "lecture" | "conversation";
export type OnExists = "skip" | "overwrite" | "number";

export interface BatchConfig {
  kind: BatchKind;
  language: InterviewLanguage;
  /** How many people speak in a conversation. */
  speakers: number;
  glossary: string[];
  formats: BatchFormat[];
  /** With subtitles chosen: also a copy of every video with the subtitles in it. */
  embed: boolean;
  /** Times at the start of every paragraph (txt, docx, md). */
  timestamps: boolean;
  destination: "source" | "folder";
  folder: string | null;
  /** When the output file is there already (from an earlier run). */
  onExists: OnExists;
  /** Also keep every recording as an interview in the library, to edit later. */
  keep: boolean;
  /** The study kept interviews go into (null = none). */
  studyId: string | null;
  /** Take recordings from subfolders of a chosen folder too. */
  recursive: boolean;
}

export type ItemState = "waiting" | "importing" | "queued" | "transcribing" | "exporting" | "done" | "failed" | "stopped";

export interface BatchItem {
  path: string;
  root: string | null;
  name: string;
  /** Seconds; undefined while still being measured, null when the file has no readable sound. */
  duration: number | null | undefined;
  /** It has a moving picture. */
  video?: boolean;
  /** Seconds after the start of the video at which its sound starts. */
  lead?: number;
  /** Ticked to be transcribed. */
  include: boolean;
  /** Every output file exists already. */
  existing: boolean;
  state: ItemState;
  /** Progress of the current step, 0..1. */
  fraction: number;
  projectId?: string;
  error?: string;
  /** Done, but something did not work out: why the video has no subtitles in it. */
  note?: string;
  /** The files written. */
  outputs: string[];
  /**
   * The interview this file was transcribed into and kept as when its output could not be
   * written: running it again only writes it from there, it is not transcribed a second time.
   */
  kept?: string;
}

export type Phase = "setup" | "running" | "finished";

interface BatchState {
  phase: Phase;
  items: BatchItem[];
  config: BatchConfig;
  /** A stop was asked for: after the file being transcribed, or right now. */
  stopping: "after" | "now" | null;
  /** Adding files: scanning folders. */
  scanning: boolean;
  /** The folders that were chosen, also those in which nothing was found (yet). */
  roots: string[];

  addPaths: (paths: string[]) => Promise<void>;
  remove: (path: string) => void;
  clear: () => void;
  setInclude: (path: string, include: boolean) => void;
  setAllIncluded: (include: boolean) => void;
  setConfig: (patch: Partial<BatchConfig>) => void;
  start: () => void;
  stop: (mode: "after" | "now") => Promise<void>;
  /** Run the files that failed or were stopped again. */
  retry: () => void;
  /** Back to an empty batch. */
  reset: () => void;
}

/** States in which a file is being worked on. */
export const ACTIVE: ItemState[] = ["importing", "queued", "transcribing", "exporting"];

/** Whether a file takes part in a run: ticked, readable, and not skipped as done already. */
export function runs(item: BatchItem, config: BatchConfig): boolean {
  return item.include && item.duration !== null && !(item.existing && config.onExists === "skip");
}

const CONFIG_KEY = "pt.batch";

function defaultConfig(): BatchConfig {
  // This runs before the settings are loaded: the system language stands in for them.
  let language: InterviewLanguage = navigator.language.toLowerCase().startsWith("nl") ? "nl" : "en";
  try {
    const last = localStorage.getItem("pt.interviewLanguage");
    if (isInterviewLanguage(last)) language = last;
  } catch {
    // Remembered choices are a convenience only.
  }
  const base: BatchConfig = {
    kind: "lecture",
    language,
    speakers: 2,
    glossary: [],
    formats: ["txt"],
    embed: false,
    timestamps: true,
    destination: "source",
    folder: null,
    onExists: "skip",
    keep: false,
    studyId: null,
    recursive: true,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) ?? "{}") as Partial<BatchConfig>;
    const formats = (saved.formats ?? []).filter((f) => BATCH_FORMATS.includes(f));
    // Interviews kept from a batch are a choice per run: it starts unticked every time.
    return { ...base, ...saved, formats: formats.length > 0 ? formats : base.formats, keep: false, studyId: null };
  } catch {
    return base;
  }
}

function saveConfig(config: BatchConfig) {
  try {
    const { keep: _keep, studyId: _study, ...rest } = config;
    localStorage.setItem(CONFIG_KEY, JSON.stringify(rest));
  } catch {
    // Remembered choices are a convenience only.
  }
}

/** Resolves once `pred` holds for the batch state. */
function waitFor(pred: (s: BatchState) => boolean): Promise<void> {
  if (pred(useBatch.getState())) return Promise.resolve();
  return new Promise((resolve) => {
    const un = useBatch.subscribe((s) => {
      if (pred(s)) {
        un();
        resolve();
      }
    });
  });
}

/** Measure the length of new files, a few at a time (each starts FFmpeg). */
async function measure(paths: string[]) {
  let next = 0;
  const worker = async () => {
    while (next < paths.length) {
      const path = paths[next++];
      const info = await api.mediaInfo(path).catch(() => null);
      useBatch.setState((s) => ({
        items: s.items.map((i) =>
          i.path === path ? { ...i, duration: info?.duration ?? null, video: !!info?.video, lead: info?.lead ?? 0, include: info ? i.include : false } : i,
        ),
      }));
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  // Now it is known which of them are videos, so which copies there will be.
  if (embeds(useBatch.getState().config)) await refreshExisting();
}

/** Whether the run puts subtitles into the videos. */
export function embeds(config: BatchConfig): boolean {
  return config.embed && config.formats.some((f) => f === "srt" || f === "vtt");
}

function planOf(items: BatchItem[], config: BatchConfig) {
  const word = SUBTITLED[useApp.getState().settings.uiLanguage];
  return planOutputs(items, config.formats, config, (i) => (embeds(config) && i.video ? videoCopyPath(i, config, word) : null));
}

let lookup = 0;

/** Look up which files have all their outputs already. */
async function refreshExisting() {
  const request = ++lookup;
  const { items, config, phase } = useBatch.getState();
  // Only before a run: during a run, files written by it must not turn into "done before".
  if (phase !== "setup") return;
  useBatch.setState({ items: items.map((i) => ({ ...i, existing: false })) });
  const done = await doneBefore(items, config);
  if (request !== lookup || useBatch.getState().phase !== "setup") return;
  useBatch.setState((s) => ({ items: s.items.map((i) => (done.has(i.path) ? { ...i, existing: done.get(i.path)! } : i)) }));
}

/** Per file whether everything it would give is there already. */
async function doneBefore(items: BatchItem[], config: BatchConfig): Promise<Map<string, boolean>> {
  if (items.length === 0 || config.formats.length === 0) return new Map();
  const { planned } = planOf(items, config);
  const wanted = items.map((i) => planned.get(i.path)!);
  const exists = await api.filesExist(wanted.flat()).catch(() => wanted.flat().map(() => false));
  const done = new Map<string, boolean>();
  let from = 0;
  for (const [n, item] of items.entries()) {
    done.set(item.path, exists.slice(from, from + wanted[n].length).every(Boolean));
    from += wanted[n].length;
  }
  return done;
}

/** Output files written by the current run (lower case), to tell them from older ones. */
const written = new Set<string>();
let plan: ReturnType<typeof planOutputs>;
/** Serializes target-check + writeFile across concurrent `finish()` calls so two files never pick the same name. */
let writeChain: Promise<unknown> = Promise.resolve();
function serializedWrite<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeChain.then(fn, fn);
  writeChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

/**
 * Where to write an output: the path itself when free; for a file from before the run, as
 * `onExists` says (null = leave it alone); for one this run wrote (two recordings with the same
 * name, e.g. "a.mp4" and "a.mkv"), always a numbered name: " (2)", " (3)" …
 */
async function target(path: string, onExists: OnExists): Promise<string | null> {
  const [exists] = await api.filesExist([path]);
  if (!exists) return path;
  if (!written.has(path.toLowerCase())) {
    if (onExists === "overwrite") return path;
    if (onExists === "skip") return null;
  }
  const candidates = Array.from({ length: 98 }, (_, i) => numbered(path, i + 2));
  const taken = await api.filesExist(candidates);
  const free = candidates.find((name, i) => !taken[i] && !plan.reserved.has(name.toLowerCase()));
  if (!free) throw new Error(`no free file name for ${path}`);
  return free;
}

/** Projects of this run that the backend accepted into its queue. */
const enqueued = new Set<string>();

function update(path: string, patch: Partial<BatchItem>) {
  useBatch.setState((s) => ({ items: s.items.map((i) => (i.path === path ? { ...i, ...patch } : i)) }));
}

function itemOf(projectId: string): BatchItem | undefined {
  return useBatch.getState().items.find((i) => i.projectId === projectId);
}

/** Delete a batch file's project, unless the researcher keeps completed interviews (`force` removes failed/stopped ones too). */
async function discard(projectId: string | undefined, force = false) {
  if (!projectId || (!force && useBatch.getState().config.keep)) return;
  await api.deleteProject(projectId).catch(() => {});
  if (force && useBatch.getState().config.keep && useBatch.getState().config.studyId) {
    void useApp.getState().refreshStudies();
  }
}

/** Create the project for a file, import the recording and put it in the queue. */
async function prepare(item: BatchItem) {
  const { config } = useBatch.getState();
  const stopped = () => useBatch.getState().stopping !== null;
  if (stopped()) {
    update(item.path, { state: "stopped", fraction: 0 });
    return;
  }
  update(item.path, { state: "importing", fraction: 0, error: undefined, note: undefined, outputs: [] });
  let projectId: string | undefined;
  try {
    const study = config.keep ? config.studyId : null;
    const project = await api.createProject(item.name, config.language, study, !config.keep);
    projectId = project.id;
    update(item.path, { projectId });
    if (stopped()) throw new Error("stopped");
    const patch: ProjectPatch = config.kind === "lecture" ? { speakerCount: 1, verbatim: false } : { speakerCount: config.speakers };
    // In a study a new interview takes the study's language; here one was chosen for the run.
    if (project.language !== config.language) patch.language = config.language;
    if (config.glossary.length > 0) patch.glossary = config.glossary;
    if (Object.keys(patch).length > 0) await api.updateProject(projectId, patch);
    if (stopped()) throw new Error("stopped");
    await api.importAudio(projectId, 0, item.path);
    if (stopped()) throw new Error("stopped");
    update(item.path, { state: "queued", fraction: 0 });
    await api.queueJobs([projectId]);
    enqueued.add(projectId);
  } catch (e) {
    await discard(projectId, true);
    if (stopped()) update(item.path, { state: "stopped", fraction: 0, projectId: undefined });
    else update(item.path, { state: "failed", error: errorMessage(e), projectId: undefined });
  }
}

/**
 * Write a transcribed file's outputs, then let its project go. `own` is false for an interview
 * kept after an earlier failed write: that one stays in the library, as the researcher was told.
 */
async function finish(item: BatchItem, projectId: string, own = true) {
  const { config } = useBatch.getState();
  update(item.path, { state: "exporting", fraction: 1 });
  try {
    const project = await api.getProject(projectId);
    const transcript = await api.loadTranscript(projectId);
    // Refresh studies so any participant code reserved during createProject is present in exportContext.
    if (project.studyId) await useApp.getState().refreshStudies();
    const { settings, studies } = useApp.getState();
    const study = studies.find((s) => s.id === project.studyId);
    const context = exportContext(project, study);
    // In a study, its pseudonymisation rules apply as in any export (text, speakers, title, header).
    const extras = await api.loadExtras(projectId);
    const anonymize = mergeRules(extras.anonymize ?? [], study?.pseudonyms ?? []);
    // The study's name with every interview's rules; left out when those cannot be read.
    const studyName = study && (await loadStudyRules(study).then((all) => anonymizeText(study.name, all), () => undefined));
    const outputs: string[] = [];
    const render = (format: BatchFormat) =>
      exportTranscript(transcript, {
        ...context,
        // Times as the player shows them, also when the sound of a video starts later.
        offset: (context.offset ?? 0) + (item.lead ?? 0),
        meta: { ...context.meta, study: studyName },
        format,
        timestamps: config.timestamps,
        numbering: "none",
        uiLanguage: settings.uiLanguage,
        anonymize,
      });
    for (const [index, format] of config.formats.entries()) {
      const result = await render(format);
      const path = await serializedWrite(async () => {
        const dest = await target(plan.planned.get(item.path)![index], config.onExists);
        if (!dest) return null;
        await api.writeFile(dest, result.bytes);
        written.add(dest.toLowerCase());
        return dest;
      });
      if (path) outputs.push(path);
    }
    // The copy of the video comes last: when it does not work out, the text is there already.
    let note: string | undefined;
    const copy = plan.planned.get(item.path)![config.formats.length];
    if (copy) {
      try {
        const dest = await serializedWrite(async () => {
          const free = await target(copy, config.onExists);
          if (free) written.add(free.toLowerCase());
          return free;
        });
        if (dest) {
          const srt = new TextDecoder().decode((await render("srt")).bytes);
          outputs.push(await api.embedSubtitles(item.path, srt, project.language, dest));
        }
      } catch (e) {
        note = errorMessage(e);
      }
    }
    if (own) await discard(projectId);
    if (config.keep) useApp.getState().bumpLibrary();
    update(item.path, { state: "done", outputs, note, kept: undefined });
  } catch (e) {
    // Not written (a full disk, a folder that is gone or read-only): the transcription took
    // long, so it stays, as an interview in the library, instead of being deleted.
    const kept = !own || config.keep || (await api.updateProject(projectId, { batch: false }).then(() => true, () => false));
    if (kept) useApp.getState().bumpLibrary();
    const note = kept ? ` ${translate(useApp.getState().settings.uiLanguage, "batch.keptAfterFail")}` : "";
    update(item.path, { state: "failed", error: errorMessage(e) + note, kept: kept ? projectId : undefined });
  }
}

/** Write a file kept as an interview after a failed write again; false when that interview is gone. */
async function rewrite(item: BatchItem, projectId: string): Promise<boolean> {
  const there = await api.getProject(projectId).then(
    () => true,
    () => false,
  );
  if (!there) {
    // Deleted from the library since: transcribe the recording again.
    update(item.path, { kept: undefined });
    return false;
  }
  await finish(item, projectId, false);
  return true;
}

function onJob(p: JobProgress) {
  const item = itemOf(p.projectId);
  if (!item || !ACTIVE.includes(item.state)) return;
  if (p.state === "running") {
    if (item.state === "queued" || item.state === "transcribing") update(item.path, { state: "transcribing", fraction: p.fraction });
  } else if (p.state === "done") {
    if (item.state !== "exporting") void finish(item, p.projectId);
  } else if (p.state === "error") {
    update(item.path, { state: "failed", error: p.error ?? "" });
    void discard(p.projectId, true);
  } else if (p.state === "cancelled") {
    update(item.path, { state: "stopped", fraction: 0 });
    void discard(p.projectId, true);
  }
}

async function run() {
  // Which files are videos decides which copies are made: wait until that is known.
  if (embeds(useBatch.getState().config)) await waitFor((s) => s.stopping !== null || !s.items.some((i) => i.duration === undefined));
  const setup = useBatch.getState();
  plan = planOf(setup.items, setup.config);
  // Looked up again: started while the files were still being measured, it is not known yet which
  // copies there are.
  const before = await doneBefore(setup.items, setup.config);
  useBatch.setState((s) => ({ items: s.items.map((i) => (i.state === "waiting" ? { ...i, existing: before.get(i.path) ?? false } : i)) }));
  written.clear();
  for (const item of useBatch.getState().items) {
    if (item.state === "done") {
      for (const out of item.outputs) written.add(out.toLowerCase());
    }
  }
  enqueued.clear();
  const unJob = await events.jobProgress(onJob);
  const unImport = await events.importProgress((p) => {
    const item = itemOf(p.projectId);
    if (item?.state === "importing") update(item.path, { fraction: p.fraction });
  });
  // A file that leaves the queue without starting was taken out by something else (the
  // backend cancelling the queue): stop waiting for it.
  const unQueue = await events.queueChanged((ids) => {
    for (const item of useBatch.getState().items) {
      const id = item.projectId;
      if (item.state !== "queued" || !id || !enqueued.has(id) || ids.includes(id)) continue;
      void api.jobStatus(id).then((job) => {
        if (job || itemOf(id)?.state !== "queued") return;
        update(item.path, { state: "stopped", fraction: 0 });
        void discard(id, true);
      });
    }
  });
  try {
    const { items, config } = useBatch.getState();
    const todo = items.filter((i) => i.state === "waiting" && runs(i, config));
    for (const item of todo) {
      if (useBatch.getState().stopping) break;
      if (item.kept && (await rewrite(item, item.kept))) continue;
      // One file waits ready in the queue while the one before it is transcribed: its import
      // overlaps that work, and the decoded audio of only two files is on disk at a time.
      await waitFor((s) => s.stopping !== null || !s.items.some((i) => i.state === "queued"));
      if (useBatch.getState().stopping) break;
      await prepare(item);
    }
    await waitFor((s) => !s.items.some((i) => ACTIVE.includes(i.state)));
  } finally {
    void unJob();
    void unImport();
    void unQueue();
  }
  const { items } = useBatch.getState();
  useBatch.setState({ phase: "finished", stopping: null });
  const done = items.filter((i) => i.state === "done").length;
  const failed = items.filter((i) => i.state === "failed").length;
  const { toast, route, go } = useApp.getState();
  if (route.name !== "batch") {
    const lang = useApp.getState().settings.uiLanguage;
    toast(translate(lang, failed ? "batch.toastDoneFailed" : "batch.toastDone", { n: done, failed }), failed ? "error" : "ok", {
      label: translate(lang, "batch.show"),
      run: () => go({ name: "batch" }),
    });
  }
}

/** Files that were unticked: they stay so when they leave the list with their subfolder and come back. */
const unticked = new Set<string>();

/** The chosen folders again, with or without what is below them. */
function rescan() {
  const { config, roots, addPaths, scanning } = useBatch.getState();
  // A scan that is still running looks at the switch itself when it is done.
  if (scanning) return;
  if (config.recursive) void addPaths(roots);
  else useBatch.setState((s) => ({ items: s.items.filter((i) => subfolderOf(i) === "") }));
}

export const useBatch = create<BatchState>((set, get) => ({
  phase: "setup",
  items: [],
  config: defaultConfig(),
  stopping: null,
  scanning: false,
  roots: [],

  addPaths: async (paths) => {
    if (paths.length === 0 || get().phase !== "setup") return;
    set((s) => ({ scanning: true, roots: [...new Set([...s.roots, ...paths.filter((p) => !isAudioPath(p))])] }));
    const { recursive } = get().config;
    try {
      const found: MediaFile[] = withoutVideoCopies(await api.listMedia(paths, recursive, AUDIO_EXTENSIONS));
      const known = new Set(get().items.map((i) => i.path.toLowerCase()));
      const fresh = found.filter((f) => !known.has(f.path.toLowerCase()));
      const added: BatchItem[] = fresh.map((f) => ({
        path: f.path,
        root: f.root,
        name: stemOf(f.path),
        duration: undefined,
        include: !unticked.has(f.path),
        existing: false,
        state: "waiting",
        fraction: 0,
        outputs: [],
      }));
      set((s) => ({ items: [...s.items, ...added].sort((a, b) => comparePaths(a.path, b.path)) }));
      void refreshExisting();
      void measure(added.map((i) => i.path));
      if (found.length === 0) {
        useApp.getState().toast(translate(useApp.getState().settings.uiLanguage, "batch.noneFound"), "info");
      }
    } catch (e) {
      useApp.getState().toast(errorMessage(e), "error");
    } finally {
      set({ scanning: false });
      // Subfolders were switched on or off in the meantime.
      if (get().config.recursive !== recursive) rescan();
    }
  },

  remove: (path) => {
    set((s) => ({ items: s.items.filter((i) => i.path !== path) }));
    void refreshExisting();
  },
  clear: () => {
    written.clear();
    unticked.clear();
    set({ items: [], roots: [] });
  },
  setInclude: (path, include) => {
    if (include) unticked.delete(path);
    else unticked.add(path);
    update(path, { include });
  },
  setAllIncluded: (include) => {
    for (const { path } of get().items) {
      if (include) unticked.delete(path);
      else unticked.add(path);
    }
    set((s) => ({ items: s.items.map((i) => ({ ...i, include: include && i.duration !== null })) }));
  },

  setConfig: (patch) => {
    const config = { ...get().config, ...patch };
    set({ config });
    saveConfig(config);
    if ("recursive" in patch) rescan();
    if ("formats" in patch || "destination" in patch || "folder" in patch || "embed" in patch || "recursive" in patch) void refreshExisting();
  },

  start: () => {
    const { items, config, phase } = get();
    if (phase === "running" || !items.some((i) => runs(i, config)) || config.formats.length === 0) return;
    set({ phase: "running", stopping: null });
    run().catch((e) => {
      useApp.getState().toast(errorMessage(e), "error");
      set({ phase: "finished", stopping: null });
    });
  },

  stop: async (mode) => {
    if (get().phase !== "running") return;
    set({ stopping: mode });
    for (const item of get().items) {
      if (!item.projectId) continue;
      if (item.state === "importing") await api.cancelImport(item.projectId, 0).catch(() => {});
      if (item.state === "queued") {
        // Out of the queue first, so stopping the running file does not start it.
        await api.cancelJob(item.projectId).catch(() => {});
        update(item.path, { state: "stopped", fraction: 0 });
        await discard(item.projectId, true);
      }
    }
    if (mode === "now") {
      const running = get().items.find((i) => i.state === "transcribing");
      if (running?.projectId) await api.cancelJob(running.projectId).catch(() => {});
    }
  },

  retry: () => {
    set((s) => ({
      phase: "setup",
      items: s.items.map((i) => (i.state === "failed" || i.state === "stopped" ? { ...i, state: "waiting", fraction: 0, error: undefined, projectId: undefined } : i)),
    }));
    get().start();
  },

  reset: () => {
    written.clear();
    unticked.clear();
    set({ phase: "setup", items: [], roots: [], stopping: null });
  },
}));
