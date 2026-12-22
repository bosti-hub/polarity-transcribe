// Shared data shapes. These mirror the Rust structs in crates/core and src-tauri.

/** The interface language, and the language of the app's own words in a transcript. */
export type Language = "nl" | "en";

/** The language an interview is spoken in: a code from src/lib/languages.ts ("nl", "de"). */
export type InterviewLanguage = string;

export type StereoKind = "mono" | "safety_track" | "room_stereo" | "split_speakers";
export type Channel = "mix" | "left" | "right";

export interface StereoVerdict {
  kind: StereoKind;
  confidence: number;
  correlation: number;
  levelDiffDb: number;
  leftDominant: number;
  rightDominant: number;
  clippedLeft: number;
  clippedRight: number;
  monoChannel: Channel;
}

export interface Source {
  fileName: string;
  originalPath: string;
  duration: number;
  /** 1, or 2 when left and right differ. */
  channels: number;
  /** Gain the trimmer applies when playing `source{n}.m4a` (absent in older projects: 1). */
  previewGain?: number;
  stereo: StereoVerdict;
  trimStart: number;
  trimEnd: number;
  /** Last-modified time of the original file (ms): usually when it was recorded. */
  modifiedMs?: number | null;
}

export type ProjectStatus = "setup" | "processing" | "ready" | "failed";
export type Layout = "single" | "split_stereo" | "dual_file";

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  language: InterviewLanguage;
  /** The language of the app's own words when it is not the interview language's default. */
  tagLanguage?: Language;
  sources: (Source | null)[];
  splitStereo: boolean | null;
  speakerCount: number;
  pauseThreshold: number;
  /** Fillers ("[uhm]") and pause tags are written out; off for a lecture. */
  verbatim: boolean;
  glossary: string[];
  model: string | null;
  status: ProjectStatus;
  duration: number;
  /** Where the transcript starts in the main recording (seconds), when known apart from the start trim. */
  transcriptStart?: number;
  error: string | null;
  /** Absolute path of the project folder. */
  dir: string;
  layout: Layout;
  /** The decoded recordings are here, so it can be transcribed again (not for an imported interview). */
  hasRecordings: boolean;
  /** A file of a batch run: not in the library, deleted once its transcript is exported. */
  batch?: boolean;

  // ---- interview details
  studyId: string | null;
  /** Participants (ids within the study) who are interviewed. */
  participantIds: string[];
  /** YYYY-MM-DD; null = the recording's file date. */
  interviewDate: string | null;
  interviewer: string;
  tags: string[];
  /** Field notes, memo. */
  notes: string;
  review: Review;
}

/** Manual progress after transcription. */
export type Review = "todo" | "checked" | "anonymised" | "done";

export interface ProjectPatch {
  name?: string;
  language?: InterviewLanguage;
  stereoMode?: "auto" | "split" | "mono";
  speakerCount?: number;
  pauseThreshold?: number;
  verbatim?: boolean;
  glossary?: string[];
  model?: string;
  trims?: { slot: number; start: number; end: number }[];
  /** Move to another study; "" takes the interview out of its study. */
  studyId?: string;
  participantIds?: string[];
  /** "YYYY-MM-DD", or "" for the recording's file date. */
  interviewDate?: string;
  interviewer?: string;
  tags?: string[];
  notes?: string;
  review?: Review;
  /** `false` makes a batch run's file an ordinary interview (kept when its export failed). */
  batch?: false;
}

// ---------------------------------------------------------------- studies

export interface Participant {
  id: string;
  /** Pseudonymous code used in transcripts and exports ("R03"). */
  code: string;
  /** Attribute values by attribute name. */
  attributes: Record<string, string>;
  notes: string;
}

export interface Study {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  language: InterviewLanguage;
  /** The language of the app's own words when it is not the interview language's default. */
  tagLanguage?: Language;
  glossary: string[];
  pauseThreshold: number;
  /** Default interviewer for new interviews. */
  interviewer: string;
  /** Speaker label of the interviewer in transcripts. */
  interviewerLabel: string;
  /** Prefix of participant codes ("R" gives R01, R02, ...). */
  participantPrefix: string;
  /** Names of the participant attributes (columns). */
  attributes: string[];
  tags: string[];
  participants: Participant[];
  notes: string;
  /** Replacements applied to every interview of the study when exporting. */
  pseudonyms: AnonymizeRule[];
  /** Terms checked and left as they are in every interview (not identifying). */
  keepTerms: string[];
  /** Recognise the interviewer by voice (proof of concept, off by default). */
  voiceRecognition: boolean;
  /** Coding with a language model is on offer in this study; off until the researcher switches it on. */
  languageModel?: boolean;
  /** The study's codebook (missing in studies saved by older versions). */
  codes?: Code[];
  /** What happened to the codebook, oldest first (missing when nothing was logged yet). */
  codebookLog?: CodebookEvent[];
  /** Custom annotation tags shared across interviews of the study (e.g. "[kucht]"). */
  customTags?: string[];
  /** Built-in annotation tags hidden for interviews of the study. */
  hiddenTags?: string[];
}

/**
 * One change to the codebook, kept in the study's log (written by the app's backend). Which fields
 * are set depends on the kind: added and removed (names), renamed (from, to), moved (names; from
 * and to are the old and new main code, "" for none), described (names; text is the new
 * description), merged (names into to), built (model; text is the model's answer, package the
 * package; before and n codes), descriptions (taken from an answer: model, text, n), imported (n
 * codes added), cleared (n codes), undone (from: the kind of change undone).
 */
export interface CodebookEvent {
  at: number;
  kind: "added" | "removed" | "renamed" | "moved" | "described" | "merged" | "built" | "descriptions" | "imported" | "cleared" | "undone" | "checked" | "left";
  code?: string;
  names?: string[];
  from?: string;
  to?: string;
  model?: string;
  text?: string;
  package?: string;
  before?: number;
  n?: number;
}

export interface StudyPatch {
  name?: string;
  language?: InterviewLanguage;
  glossary?: string[];
  pauseThreshold?: number;
  interviewer?: string;
  interviewerLabel?: string;
  participantPrefix?: string;
  attributes?: string[];
  tags?: string[];
  notes?: string;
  pseudonyms?: AnonymizeRule[];
  keepTerms?: string[];
  voiceRecognition?: boolean;
  languageModel?: boolean;
  codes?: Code[];
  /** What the change to the codes is when the app makes it as one step (logged instead of the changes code by code). */
  codebookEvent?: Omit<CodebookEvent, "at">;
  customTags?: string[];
  hiddenTags?: string[];
}

// ---------------------------------------------------------------- voice recognition (proof of concept)

/** auto: named without asking; ask: suggested, the researcher confirms; unknown: not found. */
export type VoiceDecision = "auto" | "ask" | "unknown";

/** Looking for the study's interviewer among the speakers of an interview (in report.json). */
export interface VoiceNaming {
  person: string;
  /** The speaker who sounds most like the interviewer. */
  speaker: string;
  /** Similarity with the learned voice (1 = identical). */
  score: number;
  decision: VoiceDecision;
  /** How many learned prints the speakers were compared with. */
  prints: number;
  scores: { speaker: string; score: number; seconds: number }[];
}

/** One learned voice print, without the numbers themselves. */
export interface VoicePrintInfo {
  person: string;
  projectId: string;
  /** The interview it was learned from. */
  projectName: string;
  /** Seconds of clean speech it was made from. */
  seconds: number;
  /** How alike the two halves of that speech sounded. */
  consistency: number;
  createdAt: number;
}

export interface VoiceOverview {
  modelInstalled: boolean;
  prints: VoicePrintInfo[];
}

export type VoiceLearnOutcome = "learned" | "no_speaker" | "too_little" | "mixed" | "no_audio" | "no_model" | "error";

export interface VoiceLearned {
  projectId: string;
  name: string;
  outcome: VoiceLearnOutcome;
  seconds: number | null;
  consistency: number | null;
}

export interface VoiceApplied {
  projectId: string;
  name: string;
  /** "none": no speaker had enough clean speech to compare. */
  outcome: VoiceDecision | "none";
  speaker: string | null;
  speakerName: string | null;
  score: number | null;
  renamed: boolean;
}

/** Sent after the app learned (or failed to learn) a voice from an interview marked checked. */
export interface VoicesChanged {
  studyId: string;
  learned: VoiceLearned[];
}

export interface AppInfo {
  version: string;
  dataDir: string;
  os: string;
  cpuThreads: number;
  cpuName: string;
  ramGb: number;
  /** False on CPUs too old to run the recogniser (no AVX2). */
  cpuSupported: boolean;
  gpuBuild: boolean;
  /** The graphics card transcription would use, or null for the processor. */
  gpu: string | null;
  /** Whether that device is built into the processor. */
  gpuIntegrated: boolean;
  /** Integrated graphics not used because they are not faster than the processor. */
  gpuSlower: string | null;
  /** Installed from the Microsoft Store, which provides the updates (the app's own updater is off). */
  store: boolean;
}

// ---------------------------------------------------------------- models

export interface ModelInfo {
  id: string;
  /** Translation key suffix: "standard" | "light" | "max". */
  tier: "standard" | "light" | "max";
  sizeBytes: number;
  installed: boolean;
  /** Bytes already on disk for a partial download. */
  partialBytes: number;
  recommended: boolean;
  /** The small voice model that comes with every speech model still has to be fetched. */
  extrasMissing: boolean;
}

export interface DownloadProgress {
  id: string;
  receivedBytes: number;
  totalBytes: number;
  /** Bytes per second, smoothed. */
  speed: number;
  state: "downloading" | "verifying" | "done" | "error" | "paused";
  error?: string;
}

// ---------------------------------------------------------------- jobs

export type JobStage =
  | "prepare"
  | "sync"
  | "voice"
  | "speakers"
  | "transcribe"
  | "diarize"
  | "finish";

export interface JobProgress {
  projectId: string;
  stage: JobStage;
  /** 0..1 within the stage. */
  stageFraction: number;
  /** 0..1 overall. */
  fraction: number;
  /** Estimated seconds remaining, if known. */
  etaSeconds: number | null;
  /** Most recently recognised text, for the live preview. */
  preview: string | null;
  state: "running" | "paused" | "done" | "error" | "cancelled";
  error?: string;
}

// ---------------------------------------------------------------- transcript

export interface Speaker {
  /** Stable id, e.g. "S1". */
  id: string;
  name: string;
}

/** A recognised or typed word. `t` includes attached punctuation; fillers are stored bracketed. */
export interface WordItem {
  k: "w";
  t: string;
  /** Start / end in seconds on the project timeline. */
  s: number;
  e: number;
  /** Recogniser confidence 0..1 (1 for anything a person typed or confirmed). */
  c: number;
  /** Hesitation filler such as "[uhm]". */
  f?: boolean;
}

/** A measured silence, rendered as "[stilte 3.5s]" / "[silence 3.5s]". */
export interface PauseItem {
  k: "p";
  s: number;
  e: number;
}

/** A short listening sound by another speaker, rendered inline as "[Name: hm-hm]". */
export interface BackchannelItem {
  k: "b";
  sp: string;
  t: string;
  s: number;
  e: number;
}

/** A behavioural note such as "[lacht]". `t` includes the brackets. */
export interface NoteItem {
  k: "n";
  t: string;
  /** Time of the nearest word, if known. */
  s?: number;
}

export type Item = WordItem | PauseItem | BackchannelItem | NoteItem;

export interface Paragraph {
  id: string;
  speaker: string;
  start: number;
  end: number;
  items: Item[];
}

export interface Transcript {
  version: 1;
  language: InterviewLanguage;
  /** The language of the app's own words (tags, speaker names) when it is not the default. */
  tagLanguage?: Language;
  /** Length of the transcribed region in seconds. */
  duration: number;
  speakers: Speaker[];
  paragraphs: Paragraph[];
}

export interface AnonymizeRule {
  find: string;
  replace: string;
}

/** Per-project editor state that is not part of the transcript text. */
export interface ProjectExtras {
  anonymize: AnonymizeRule[];
  customTags: string[];
  /** Built-in labels removed from this interview's list. */
  hiddenTags?: string[];
  /** Transcript time (seconds) up to which the text has been checked against the audio. */
  reviewedUntil?: number | null;
  /** Passages saved as quotes. */
  quotes?: Quote[];
  /** Terms checked and left as they are in this interview (not identifying). */
  keepTerms?: string[];
  /** The codebook of an interview outside a study (an interview in a study uses the study's). */
  codes?: Code[];
  /** Passages coded with a code. */
  codings?: Coding[];
  /** Codes a language model suggested, waiting to be accepted or rejected. */
  proposals?: Proposal[];
  /** The last packages made for a language model (newest last), to read its answers back. */
  rounds?: Round[];
  /** What was shared with a language model and what came back of it (oldest first). */
  modelLog?: ModelLogEntry[];
}

/**
 * A transcript of the researcher's own (typed or corrected outside the app), and whether it still
 * has to be linked to the recording. Once linked only the marker is kept: the text given with
 * `pending: false` is not stored (it is in the transcript then).
 */
export type ManualText =
  | {
      transcript: Transcript;
      pending: true;
      /** Set while the link is being saved: the extras with the codings moved to the recording's times. */
      extras?: ProjectExtras;
    }
  | { transcript?: Transcript; pending: false };

/** What the app remembers of the watched folder (src/lib/watch.ts). */
export interface WatchMemory {
  folder: string;
  /** Recordings never to be taken (again): there when the folder was chosen, read in, or given up on. */
  seen: string[];
  /** Recordings being read in, or whose reading failed: the interview made for each, and the tries. */
  waiting: { path: string; projectId?: string | null; tries: number }[];
}

// ---------------------------------------------------------------- coding

/** A code of the codebook. Codings refer to it by id, so renaming keeps its passages. */
export interface Code {
  id: string;
  name: string;
  /** When the code applies (also given to a language model). */
  description: string;
  /** Index into the palette of code colours. */
  color: number;
  /** Notes made while analysing. */
  memo: string;
  /** Id of the main code this is a subcode of; empty or missing for a main code. */
  parent?: string;
  /** When the code came into the study's codebook (set by the app when it saves it); missing for a code from before. */
  createdAt?: number;
}

/** A passage coded with a code, anchored in transcript time so it survives editing. */
export interface Coding {
  id: string;
  /** Id of the code. */
  code: string;
  s: number;
  e: number;
  speaker: string;
  memo: string;
  createdAt: number;
  /** "model" when it came from a language model's suggestion that was accepted. */
  origin?: "model";
  /** Who coded it (a coder's name); missing = the researcher using this copy of the app. */
  coder?: string;
  /**
   * The package (round) whose proposal it was accepted from, while it is still in the language
   * model's layer: changing or keeping it removes this, and undoing the round removes the coding.
   */
  round?: string;
}

/** A line of the log of what was shared with a language model and what came back of it. */
export interface ModelLogEntry {
  id: string;
  at: number;
  /**
   * package: a package copied or saved; answer: an answer read in; accepted / rejected:
   * proposals decided on; merged: a round's layer merged into the own coding; undone: a round's
   * layer deleted. kept: "keep" in the first test build of layers (see restoreKeptRounds).
   * cleared: every code of the study deleted ("Delete all codes"), with this interview's codings.
   */
  kind: "package" | "answer" | "accepted" | "rejected" | "merged" | "kept" | "undone" | "cleared";
  /** A package: the part it held (0-based; missing = all parts). */
  part?: number;
  /** An answer: the parts it covered (0-based). */
  parts?: number[];
  /** An answer read in as a second coder's codings instead of proposals. */
  as?: "coder";
  /** A "kept" entry whose codings were put back into their layer. */
  restored?: boolean;
  round?: string;
  /** How many (proposals, codings). */
  n?: number;
  /** The model the researcher said they used. */
  model?: string;
  /** The text shared (package) or pasted (answer). */
  text?: string;
  /** A short summary (what the answer gave, what undoing removed). */
  detail?: string;
}

/** A code a language model suggested for one fragment of a package. */
export interface Proposal {
  id: string;
  round: string;
  /** The fragment's number in the package. */
  n: number;
  /** Id of an existing code; empty for a new code the model proposed (`newCode`). */
  code: string;
  newCode?: string;
  /** The colour fixed for the new code when the answer was read (see stampColors). */
  color?: number;
  reason: string;
  s: number;
  e: number;
  speaker: string;
}

/** A package for a language model: which numbered fragment is which passage. */
export interface Round {
  id: string;
  createdAt: number;
  fragments: RoundFragment[];
  /** The parts it was sent in: first and last fragment number of each. */
  parts: [number, number][];
  /** The speakers whose words were to be coded. */
  speakers: string[];
  /** Codes made when its proposals were accepted (removed again when the round is undone). */
  createdCodes?: string[];
  /** How broadly the model was asked to code (missing in rounds made before there was a choice). */
  scope?: CodingScope;
  /**
   * A round that fills in an interview coded before: the fragments that had no code yet when it
   * was made. Only these are read from its answer; the others were sent as context.
   */
  open?: number[];
  /** The researcher's extra instruction for this round, as shared (pseudonymised). */
  extra?: string;
  /** Coded openly although the study had a codebook (to build one codebook for the study later). */
  fresh?: boolean;
  /**
   * The whole interview coded with the codebook (not open coding, not filling in). Its layer
   * stands on its own, so it can replace the layers of the rounds before it.
   */
  complete?: boolean;
}

/** How broadly a language model codes: only the research question, also clear experiences, or as much as it can. */
export type CodingScope = "focused" | "normal" | "broad";

export interface RoundFragment {
  n: number;
  s: number;
  e: number;
  speaker: string;
}

/** A saved passage: its text when saved, where it is in the audio, and a note. */
export interface Quote {
  id: string;
  text: string;
  /** Start and end in transcript time (seconds). */
  s: number;
  e: number;
  /** Speaker id of the turn the quote starts in. */
  speaker: string;
  note: string;
  createdAt: number;
}

// ---------------------------------------------------------------- settings

export type HelpLevel = "beginner" | "expert";

export interface Settings {
  uiLanguage: Language;
  theme: "system" | "light" | "dark";
  /** Model id used for new transcriptions. */
  model: string | null;
  /** Trade a little accuracy for ~30% more speed. */
  fastMode: boolean;
  /** 0 = automatic. */
  threads: number;
  useGpu: boolean;
  showDoubts: boolean;
  /** Words below this confidence are marked as uncertain. */
  doubtThreshold: number;
  onboarded: boolean;
  /** Look for a newer version on GitHub at startup. */
  checkUpdates: boolean;
  /** Seconds playback jumps back when resuming after a pause (0 = off). */
  rewindSeconds: number;
  /** Extra keys (for example a foot pedal); "" = none. Format: "Ctrl+Alt+Shift+Code". */
  keyPlayPause: string;
  keyBack: string;
  keyForward: string;
  /** Underline spelling mistakes in the editor. */
  spellcheck: boolean;
  /** Legacy opt-out, only consulted when finishing onboarding. */
  showTutorial: boolean;
  /** The researcher's own word list: names and terms for every transcription. */
  glossary: string[];
  /** A folder whose new recordings become interviews while the app runs (lib/watch.ts); "" = none. */
  watchFolder: string;
  /** The study they go into; "" = the library. */
  watchStudy: string;
  /** Transcribe them straight away. */
  watchTranscribe: boolean;
  /** The researcher's name as a coder, stored with each coding; "" = not given. */
  coderName: string;
  /** How much the manual explains: beginners get the background open, experienced users the details. */
  helpLevel: HelpLevel;
}

/** What an imported ZIP file brought in. */
export interface ImportedArchive {
  /** The study the interviews are in now, if any. */
  studyId: string | null;
  /** The study was created by the import. */
  newStudy: boolean;
  interviews: number;
}

export type DeviceTransport = "built_in" | "bluetooth" | "usb" | "virtual" | "other";

/** A microphone or a sound output (pt_core::record::Device). */
export interface AudioDevice {
  id: string;
  name: string;
  isDefault: boolean;
  transport: DeviceTransport;
}

export type SystemAudioMode = "global" | "per_device" | "unavailable";

export interface RecordingDevices {
  microphones: AudioDevice[];
  outputs: AudioDevice[];
  /** Whether the computer's sound can be recorded here (macOS 14.6 and newer, Windows). */
  systemAudio: "available" | "needs_newer_macos" | "unavailable";
  /** Global (device-independent) on macOS 14.6+ and Windows 11; per-device fallback on Windows 10. */
  systemAudioMode: SystemAudioMode;
  /** Free space in bytes on the volume holding recordings, if known. */
  freeBytes: number | null;
}

export type RecordingTrack = "microphone" | "system";

export type SwitchReason = "default_changed" | "fallback" | "reconnected" | "manual";

export interface TrackSwitch {
  seq: number;
  reason: SwitchReason;
  device: string;
}

export interface RecordingTrackStatus {
  track: RecordingTrack;
  level: number;
  seconds: number;
  deviceId: string;
  device: string;
  defaultAtStart: string | null;
  transport: DeviceTransport;
  rate: number;
  lastSwitch: TrackSwitch | null;
  problem: string | null;
}

export interface RecordingStatus {
  seconds: number;
  freeBytes: number | null;
  tracks: RecordingTrackStatus[];
}

/** What a recording becomes: stored with it, so a recording cut short still becomes this interview. */
export interface RecordingContext {
  name: string;
  language: InterviewLanguage;
  studyId: string | null;
}
