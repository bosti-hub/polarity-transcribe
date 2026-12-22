// Thin, typed wrappers around the Tauri commands exposed by src-tauri.

import { convertFileSrc, invoke as tauriInvoke } from "@tauri-apps/api/core";
import { listen as tauriListen } from "@tauri-apps/api/event";
import { mockInvoke, mockListen } from "./mock";
import type {
  AppInfo,
  DownloadProgress,
  ImportedArchive,
  JobProgress,
  InterviewLanguage,
  ModelInfo,
  Project,
  ProjectExtras,
  ProjectPatch,
  Settings,
  Study,
  StudyPatch,
  Participant,
  Transcript,
  VoiceApplied,
  VoiceLearned,
  VoiceOverview,
  VoicesChanged,
  RecordingContext,
  RecordingDevices,
  RecordingStatus,
  ManualText,
  WatchMemory,
} from "./types";

/** The disguised voices of crates/core/src/disguise.rs. */
export type ClipVoice = "tv" | "tv-low" | "tv-high" | "neutral" | "whisper";

/** False when the UI runs in a plain browser for development; a mock backend is used then. */
export const isTauri = "__TAURI_INTERNALS__" in window;

type UnlistenFn = () => void;

function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return isTauri ? tauriInvoke<T>(cmd, args) : (mockInvoke(cmd, args) as Promise<T>);
}

function listen<T>(event: string, cb: (e: { payload: T }) => void): Promise<UnlistenFn> {
  if (isTauri) return tauriListen<T>(event, cb);
  return Promise.resolve(mockListen(event, (payload) => cb({ payload: payload as T })));
}

export const api = {
  appInfo: () => invoke<AppInfo>("app_info"),

  getSettings: () => invoke<Settings>("get_settings"),
  setSettings: (settings: Settings) => invoke<void>("set_settings", { settings }),

  listProjects: () => invoke<Project[]>("list_projects"),
  /** `batch`: a file of a batch run, hidden from the library (see lib/batch.ts). */
  createProject: (name: string, language: InterviewLanguage, studyId: string | null = null, batch = false) =>
    invoke<Project>("create_project", { name, language, studyId, batch }),
  getProject: (id: string) => invoke<Project>("get_project", { id }),
  updateProject: (id: string, patch: ProjectPatch) => invoke<Project>("update_project", { id, patch }),
  deleteProject: (id: string) => invoke<void>("delete_project", { id }),

  importAudio: (id: string, slot: number, path: string) => invoke<Project>("import_audio", { id, slot, path }),
  cancelImport: (id: string, slot: number) => invoke<void>("cancel_import", { id, slot }),
  removeAudio: (id: string, slot: number) => invoke<Project>("remove_audio", { id, slot }),
  /** Waveform peaks: one byte per 20 ms, square-root companded (0..255). */
  readPeaks: async (id: string, slot: number, right: boolean) =>
    new Uint8Array(await invoke<ArrayBuffer>("read_peaks", { id, slot, right })),
  /** Offset between the two recordings in seconds (file 2 time = file 1 time + offset), or null. */
  quickSync: (id: string) => invoke<number | null>("quick_sync", { id }),

  listModels: () => invoke<ModelInfo[]>("list_models"),
  downloadModel: (id: string) => invoke<void>("download_model", { id }),
  cancelDownload: (id: string) => invoke<void>("cancel_download", { id }),
  deleteModel: (id: string) => invoke<void>("delete_model", { id }),
  importModel: (id: string, path: string) => invoke<void>("import_model", { id, path }),

  startJob: (id: string) => invoke<void>("start_job", { id }),
  /** Transcribe several interviews one after another. */
  queueJobs: (ids: string[]) => invoke<void>("queue_jobs", { ids }),
  jobQueue: () => invoke<string[]>("job_queue"),

  listStudies: () => invoke<Study[]>("list_studies"),
  createStudy: (name: string, language: InterviewLanguage) => invoke<Study>("create_study", { name, language }),
  updateStudy: (id: string, patch: StudyPatch) => invoke<Study>("update_study", { id, patch }),
  /** Delete a study; its interviews are deleted too or kept without a study. */
  deleteStudy: (id: string, deleteInterviews: boolean) => invoke<void>("delete_study", { id, deleteInterviews }),
  /** Add (empty id) or replace a participant. */
  saveParticipant: (studyId: string, participant: Participant) => invoke<Study>("save_participant", { studyId, participant }),
  deleteParticipant: (studyId: string, participantId: string) => invoke<Study>("delete_participant", { studyId, participantId }),

  /** What a study learned about the interviewer's voice (proof of concept). */
  voiceOverview: (studyId: string) => invoke<VoiceOverview>("voice_overview", { studyId }),
  /** Learn the interviewer's voice from every checked interview of the study. */
  learnVoices: (studyId: string) => invoke<VoiceLearned[]>("learn_voices", { studyId }),
  /** Look for the interviewer in every interview of the study that is not checked yet. */
  applyVoices: (studyId: string) => invoke<VoiceApplied[]>("apply_voices", { studyId }),
  /** Forget what was learned from one interview, or (null) everything the study learned. */
  forgetVoices: (studyId: string, projectId: string | null) => invoke<VoiceOverview>("forget_voices", { studyId, projectId }),
  cancelJob: (id: string) => invoke<void>("cancel_job", { id }),
  jobStatus: (id: string) => invoke<JobProgress | null>("job_status", { id }),

  loadTranscript: (id: string) => invoke<Transcript>("load_transcript", { id }),
  saveTranscript: (id: string, transcript: Transcript) => invoke<void>("save_transcript", { id, transcript }),
  applyCodingEdit: (edit: import("./codingEdit").CodingEdit) => invoke<Study>("apply_coding_edit", { edit }),
  loadExtras: (id: string) => invoke<ProjectExtras>("load_extras", { id }),
  saveExtras: (id: string, extras: ProjectExtras) => invoke<void>("save_extras", { id, extras }),
  /** For an interview whose codes and quotes cannot be read: keep that file aside and start with none. */
  setAsideExtras: (id: string) => invoke<void>("set_aside_extras", { id }),
  loadReport: (id: string) => invoke<Record<string, unknown> | null>("load_report", { id }),
  /** The researcher's own transcript waiting to be (or already) linked to the recording. */
  loadManual: (id: string) => invoke<ManualText | null>("load_manual", { id }),
  saveManual: (id: string, manual: ManualText) => invoke<void>("save_manual", { id, manual }),
  /** Before a corrected version replaces the text: keep the current text aside. */
  saveBeforeImport: (id: string) => invoke<void>("save_before_import", { id }),
  /** Puts the text from before the last corrected version back; false when none is kept. */
  undoImport: (id: string) => invoke<boolean>("undo_import", { id }),
  hasBeforeImport: (id: string) => invoke<boolean>("has_before_import", { id }),
  /** A new interview holding a transcript without audio. */
  importTextProject: (name: string, language: InterviewLanguage, studyId: string | null, transcript: Transcript, notes: string) =>
    invoke<Project>("import_text_project", { name, language, studyId, transcript, notes }),
  /** The bytes of a file the user picked. */
  readFileBytes: async (path: string) => new Uint8Array(await invoke<ArrayBuffer>("read_file_bytes", { path })),

  /** Write an exported file to a path the user picked in the save dialog. */
  writeFile: (path: string, bytes: Uint8Array) => invoke<void>("write_file", { path, bytes: Array.from(bytes) }),
  revealInFolder: (path: string) => invoke<void>("reveal_in_folder", { path }),
  /** The recordings among files and folders (subfolders too when `recursive`). */
  listMedia: (paths: string[], recursive: boolean, extensions: string[]) =>
    invoke<MediaFile[]>("list_media", { paths, recursive, extensions }),
  /** Length and kind of a recording, or null when it cannot be read. */
  mediaInfo: (path: string) => invoke<MediaInfo | null>("media_info", { path }),
  /**
   * A copy of the video at `path`, written to `dest`, with the text of an .srt file as a subtitle
   * track. Returns where it went: numbered when a video that the app did not make has that name.
   */
  embedSubtitles: (path: string, srt: string, language: string, dest: string) => invoke<string>("embed_subtitles", { path, srt, language, dest }),
  /** Size, modification time and whether it is still open for writing, per file; null where it does not exist. */
  fileStamps: (paths: string[]) => invoke<(FileStamp | null)[]>("file_stamps", { paths }),
  /** What the app remembers of a watched folder (beside settings.json); null when nothing. */
  loadWatchMemory: (folder: string) => invoke<WatchMemory | null>("load_watch_memory", { folder }),
  saveWatchMemory: (memory: WatchMemory) => invoke<void>("save_watch_memory", { memory }),
  /** Forget what is remembered of `folder` (of any folder when null). */
  forgetWatchMemory: (folder: string | null) => invoke<void>("forget_watch_memory", { folder }),
  /** Whether each path is an existing file. */
  filesExist: (paths: string[]) => invoke<boolean[]>("files_exist", { paths }),
  /** The folder a recording was imported from, or null when it is gone. */
  sourceFolder: (path: string) => invoke<string | null>("source_folder", { path }),
  /** Cut a passage into its own audio file; `bleeps` are spans (transcript timeline) to beep out. */
  exportClip: (id: string, start: number, end: number, dest: string, voice: ClipVoice | null, bleeps: [number, number][] = []) =>
    invoke<void>("export_clip", { id, start, end, dest, voice, bleeps }),
  /** How (the first 15 seconds of) a passage sounds in a voice, as a .wav to play. */
  previewClip: (id: string, start: number, end: number, voice: ClipVoice | null, bleeps: [number, number][] = []) =>
    invoke<ArrayBuffer>("preview_clip", { id, start, end, voice, bleeps }),
  openProjectPage: (page: "home" | "issues" | "license") => invoke<void>("open_project_page", { page }),
  /** A description of this computer and the app for support, without research data. */
  systemInfo: () => invoke<string>("system_info"),
  /** Copy an interview's original recording to `dest`; false when the original no longer exists. */
  copyOriginal: (id: string, dest: string) => invoke<boolean>("copy_original", { id, dest }),
  /** Save the interview's playback audio (trimmed, aligned, mono) at `dest` (.mp3, .m4a or .wav). */
  exportRecording: (id: string, dest: string) => invoke<void>("export_recording", { id, dest }),
  /**
   * Write a whole study (`studyId`) or the interviews `ids` to a ZIP file for a colleague.
   * Returns how many interviews went in (ones not transcribed yet are left out).
   */
  exportArchive: (studyId: string | null, ids: string[], dest: string) => invoke<number>("export_archive", { studyId, ids, dest }),
  /** Import such a ZIP file; `copySuffix` is added to the name of a study or interview already here. */
  importArchive: (path: string, copySuffix: string) => invoke<ImportedArchive>("import_archive", { path, copySuffix }),
  /** Add the example study that comes with the app (nothing happens when it is already here); its id. */
  addDemo: () => invoke<string>("add_demo"),
  hasDemo: () => invoke<boolean>("has_demo"),

  /** Microphones, outputs and free disk space for recording an interview. */
  recordingDevices: () => invoke<RecordingDevices>("recording_devices"),
  /** Start recording the microphone (and the computer's sound when `system`); null = follow default. */
  startRecording: (opts: { microphone: string | null; system: boolean; output: string | null; includeSelf?: boolean; context: RecordingContext }) =>
    invoke<void>("start_recording", opts),
  /** Switch the microphone while a recording is running (null = follow the system default). */
  switchRecordingMicrophone: (microphone: string | null) => invoke<void>("switch_recording_microphone", { microphone }),
  /** Levels, active devices and length of the running recording; null when none runs. */
  recordingStatus: () => invoke<RecordingStatus | null>("recording_status"),
  /** The recording test's chime on an output (null = the default); resolves when it has played. */
  playTestTone: (output: string | null, seconds: number) => invoke<void>("play_test_tone", { output, seconds }),
  /** Stop recording and make it an interview, ready for its setup. */
  stopRecording: () => invoke<Project>("stop_recording"),
  discardRecording: () => invoke<void>("discard_recording"),
  /** Recordings cut short by a crash or by closing the app, made into interviews. */
  recoverRecordings: () => invoke<{ made: Project[]; failed: string[] }>("recover_recordings"),
};

/** Where an interview's exports start: the folder of its first recording, while it is still there. */
export async function sourceFolderOf(project: Pick<Project, "sources">): Promise<string | null> {
  const path = project.sources.find((s) => s)?.originalPath;
  if (!path || !isTauri) return null;
  return api.sourceFolder(path).catch(() => null);
}

/** URL the webview can load for a file inside a project folder. */
export function projectFileUrl(project: Pick<Project, "dir">, name: string, cacheKey?: number | string): string {
  if (!isTauri) return mockAudioUrl();
  const sep = project.dir.includes("\\") ? "\\" : "/";
  const url = convertFileSrc(`${project.dir}${sep}${name}`);
  return cacheKey === undefined ? url : `${url}?v=${cacheKey}`;
}

/** A file's size in bytes, modification time (ms) and whether another program still has it open for writing (Windows). */
export interface FileStamp {
  size: number;
  modified: number;
  writing: boolean;
}

/** What a recording is: seconds of sound, and for a video how long after its start the sound starts. */
export interface MediaInfo {
  duration: number;
  video: boolean;
  lead: number;
}

/** A recording found by `listMedia`; `root` is the chosen folder it was found in. */
export interface MediaFile {
  path: string;
  root: string | null;
}

export interface ImportProgress {
  projectId: string;
  slot: number;
  fraction: number;
}

export const events = {
  importProgress: (cb: (p: ImportProgress) => void): Promise<UnlistenFn> =>
    listen<ImportProgress>("import-progress", (e) => cb(e.payload)),
  jobProgress: (cb: (p: JobProgress) => void): Promise<UnlistenFn> =>
    listen<JobProgress>("job-progress", (e) => cb(e.payload)),
  downloadProgress: (cb: (p: DownloadProgress) => void): Promise<UnlistenFn> =>
    listen<DownloadProgress>("download-progress", (e) => cb(e.payload)),
  /** Interviews waiting to be transcribed, in order. */
  queueChanged: (cb: (ids: string[]) => void): Promise<UnlistenFn> => listen<string[]>("queue-changed", (e) => cb(e.payload)),
  /** A choice in the macOS menu bar that the web UI handles ("help", "settings"). */
  menu: (cb: (id: string) => void): Promise<UnlistenFn> => listen<string>("menu", (e) => cb(e.payload)),
  /** The app learned (or could not learn) the interviewer's voice from an interview marked checked. */
  voicesChanged: (cb: (c: VoicesChanged) => void): Promise<UnlistenFn> => listen<VoicesChanged>("voices-changed", (e) => cb(e.payload)),
};

export { errorMessage } from "./errors";

let mockAudio: string | null = null;

/** Two minutes of soft noise bursts as a WAV blob, so players work in browser development. */
function mockAudioUrl(): string {
  if (mockAudio) return mockAudio;
  const rate = 8000;
  const n = rate * 120;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const text = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  text(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const burst = Math.floor(i / (rate * 0.4)) % 3 !== 2;
    const tone = Math.sin((2 * Math.PI * (180 + 40 * Math.sin(i / 3000)) * i) / rate);
    v.setInt16(44 + i * 2, burst ? tone * 2500 : 0, true);
  }
  mockAudio = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  return mockAudio;
}
