// Helpers shared by the library, the setup screen and the editor: where an interview stands,
// its date and its participants.

import { anonymizeCodes, anonymizeText, mergeRules } from "./anonymize";
import type { TKey } from "./i18n";
import type { AnonymizeRule, JobProgress, Project, Study } from "./types";

/** One step in an interview's life, from importing to done. */
export type Stage = "importing" | "setup" | "failed" | "queued" | "processing" | "paused" | "todo" | "checked" | "anonymised" | "done";

/** Groups of stages for filtering the interview list, in workflow order. */
export const STAGE_GROUPS: { id: string; label: TKey; stages: Stage[] }[] = [
  { id: "prepare", label: "home.statusSetup", stages: ["importing", "setup", "failed"] },
  { id: "running", label: "home.statusProcessing", stages: ["queued", "processing", "paused"] },
  { id: "todo", label: "interview.review_todo", stages: ["todo"] },
  { id: "checked", label: "interview.review_checked", stages: ["checked"] },
  { id: "anonymised", label: "interview.review_anonymised", stages: ["anonymised"] },
  { id: "done", label: "interview.review_done", stages: ["done"] },
];

export function stageOf(p: Project, job: JobProgress | undefined, queued: boolean, importing: boolean): Stage {
  if (importing) return "importing";
  if (queued) return "queued";
  switch (p.status) {
    case "setup":
      return "setup";
    case "failed":
      return "failed";
    case "processing":
      return job?.state === "running" ? "processing" : "paused";
    case "ready":
      return p.review;
  }
}

/**
 * What the progress screen shows for an interview: its job (live, or fetched on opening) and its
 * file. While it waits in the queue, how an earlier run of it ended and the text it has now are
 * not this transcription's: it is neither done (which would open the old text to be edited, and
 * the new one would then replace those edits) nor failed nor interrupted.
 */
export function progressState(job: JobProgress | null | undefined, project: Project | null, loaded: boolean, queued: boolean) {
  const state = job?.state ?? null;
  const running = state === "running";
  const waiting = queued && !running;
  const failed = !waiting && (state === "error" || (!job && project?.status === "failed"));
  const done = !waiting && (state === "done" || (loaded && !running && project?.status === "ready"));
  const paused = loaded && !running && !waiting && !failed && !done;
  return { running, queued: waiting, failed, done, paused };
}

/**
 * The screen an interview opens in. While it waits for a transcription or is in one, that is the
 * progress screen, also when it has a text already: the new text would replace what is typed.
 */
export function screenFor(p: Project, job: JobProgress | undefined, queued: boolean): "editor" | "progress" | "setup" {
  if (queued || job?.state === "running" || p.status === "processing") return "progress";
  return p.status === "ready" ? "editor" : "setup";
}

export const STAGE_STYLE: Record<Stage,{ label: TKey; tone: "neutral" | "accent" | "ok" | "warn" | "danger" }> = {
  importing: { label: "library.importing", tone: "neutral" },
  setup: { label: "home.statusSetup", tone: "neutral" },
  failed: { label: "home.statusFailed", tone: "danger" },
  queued: { label: "library.queued", tone: "accent" },
  processing: { label: "home.statusProcessing", tone: "accent" },
  paused: { label: "home.statusPaused", tone: "warn" },
  todo: { label: "interview.review_todo", tone: "warn" },
  checked: { label: "interview.review_checked", tone: "accent" },
  anonymised: { label: "interview.review_anonymised", tone: "accent" },
  done: { label: "interview.review_done", tone: "ok" },
};

/** The interview date: set by hand, else the recording file's date, else when it was added. */
export function interviewDate(p: Project): Date {
  if (p.interviewDate) {
    const [y, m, d] = p.interviewDate.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  const fileDate = p.sources.find((s) => s?.modifiedMs)?.modifiedMs;
  return new Date(fileDate ?? p.createdAt);
}

/** "YYYY-MM-DD" in local time. */
export function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toLowerCase();

/** Whether a speaker's name means the interviewer: the study's or the interview's interviewer, or a word for one. */
export function looksLikeInterviewer(name: string, study: Study | undefined, project: Project): boolean {
  const n = plain(name);
  if (!n) return false;
  const known = [study?.interviewerLabel, study?.interviewer, project.interviewer].filter((x): x is string => !!x?.trim()).map(plain);
  return known.includes(n) || /^(interviewer|interviewster|interviewee?r|onderzoeker|researcher|moderator|gespreksleider)\b/.test(n);
}

/**
 * Who said a quote, for the participant column of a quote list: the participant whose code the
 * speaker is named by; the interview's one participant, unless the interviewer said it; else the
 * interview's participant codes, or the speaker's name. With `rules` (pseudonymised), a name
 * shown is pseudonymised and the interviewer goes by the study's label for the interviewer.
 */
export function quoteParticipant(p: Project, study: Study | undefined, speakerName: string, rules: AnonymizeRule[]): string {
  const named = study?.participants.find((x) => x.code?.trim() && plain(x.code) === plain(speakerName));
  if (named) return anonymizeText(named.code, rules);
  const name = anonymizeText(speakerName, rules);
  if (looksLikeInterviewer(speakerName, study, p)) return (rules.length > 0 && study?.interviewerLabel?.trim()) || name;
  const own = study ? p.participantIds.map((id) => study.participants.find((x) => x.id === id)?.code).filter((c): c is string => !!c) : [];
  return anonymizeText(own.join(", "), rules) || name;
}

/** Codes of the interview's participants ("R01, R02"). */
export function participantCodes(p: Project, study: Study | undefined): string {
  if (!study) return "";
  return p.participantIds
    .map((id) => study.participants.find((x) => x.id === id)?.code)
    .filter(Boolean)
    .join(", ");
}

/**
 * What the study itself adds to an export, with `rules` applied (every interview's and the
 * study's, see lib/studyRules): its name, notes and interviewer, the codebook, the tags, and the
 * participants with the names of their attributes ("Band met Jan") as well as the values.
 */
export function pseudonymisedStudy(study: Study, rules: AnonymizeRule[]): Study {
  if (rules.length === 0) return study;
  const safe = (s: string | undefined) => anonymizeText(s ?? "", rules);
  const names = new Map<string, string>();
  for (const a of study.attributes) {
    // Two attributes that become the same keep a column each.
    const base = safe(a).trim() || "…";
    let name = base;
    for (let n = 2; [...names.values()].includes(name); n++) name = `${base} (${n})`;
    names.set(a, name);
  }
  return {
    ...study,
    name: safe(study.name),
    notes: safe(study.notes),
    interviewer: safe(study.interviewer),
    attributes: [...names.values()],
    tags: (study.tags ?? []).map(safe),
    participants: study.participants.map((p) => ({
      ...p,
      code: safe(p.code),
      notes: safe(p.notes),
      attributes: Object.fromEntries([...names].map(([a, name]) => [name, safe(p.attributes[a])])),
    })),
    codes: anonymizeCodes(study.codes ?? [], rules),
  };
}

/**
 * The participants table as it leaves the app (the CSV on the Participants tab): each interview's
 * name with its own rules (`own`, by interview id) and the study's, the participants with all of
 * them together, as the study export does.
 */
export function pseudonymisedTable(study: Study, projects: Project[], own: Map<string, AnonymizeRule[]>): { study: Study; projects: Project[] } {
  const all = mergeRules([...own.values()].flat(), study.pseudonyms);
  return {
    study: pseudonymisedStudy(study, all),
    projects: projects.map((p) => ({ ...p, name: anonymizeText(p.name, mergeRules(own.get(p.id) ?? [], study.pseudonyms)) })),
  };
}

/**
 * Where the transcribed part starts in the original recording (the start trim of the main
 * recording when it was transcribed), so exported times can match the file the researcher keeps.
 */
export function recordingOffset(p: Project): number {
  return p.transcriptStart ?? p.sources.find((s) => s !== null)?.trimStart ?? 0;
}

/** Date, interview details and time offset for exporting an interview. */
export function exportContext(p: Project, study: Study | undefined) {
  return {
    projectName: p.name,
    date: interviewDate(p),
    meta: { study: study?.name, participant: participantCodes(p, study), interviewer: p.interviewer },
    offset: recordingOffset(p),
  };
}

/** Interviews that can be transcribed right away: a recording, nothing running or queued. */
export function canQueue(p: Project, stage: Stage): boolean {
  return (stage === "setup" || stage === "failed" || stage === "paused") && p.sources.some(Boolean);
}
