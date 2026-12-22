// The researcher's own transcript (imported, or a corrected version read back) linked to the
// recording once that is transcribed: its words get the recording's times and the codings move
// with them. This happens once, as soon as the transcription is done (the job's last event), and
// whoever reads the interview first waits for it: the editor, the study export, the study's
// search and analysis, a QDPX import. Before, only opening the editor did it, so a study export
// in between held the recogniser's text instead of the researcher's.

import { api } from "./api";
import { translate } from "./i18n";
import { recordingOffset } from "./interviews";
import { hasAudio, remapExtras, syncTranscript } from "./manual";
import { formatClock } from "./transcript";
import type { Language, Project, ProjectExtras, Transcript } from "./types";

export interface Linked {
  project: Project;
  transcript: Transcript;
  extras: ProjectExtras;
  /** Words of the researcher's text found in the recording, of all its words. */
  matched: number;
  words: number;
  /** Stretches of the recording the researcher's text has nothing for. */
  missing: { s: number; e: number }[];
  /** Set by whoever showed the message, so it shows once. */
  announced?: boolean;
}

const running = new Map<string, Promise<Linked | null>>();

/**
 * Link the researcher's text waiting for this interview's transcription; null when nothing waits
 * (or the transcription is not done). Two callers at once share one run, so the codings are moved
 * once: a second run would move them again.
 */
export function linkPending(projectId: string): Promise<Linked | null> {
  const busy = running.get(projectId);
  if (busy) return busy;
  const run = (async (): Promise<Linked | null> => {
    const manual = await api.loadManual(projectId);
    if (!manual?.pending) return null;
    const project = await api.getProject(projectId);
    if (project.status !== "ready" || !hasAudio(project)) return null;
    const save = async (transcript: Transcript, extras: ProjectExtras) => {
      await api.saveTranscript(projectId, transcript);
      await api.saveExtras(projectId, extras);
      await api.saveManual(projectId, { transcript, pending: false });
    };
    if (manual.extras) {
      // Cut short while it was being saved (see below): finished with what it had worked out.
      await save(manual.transcript, manual.extras);
      return { project, transcript: manual.transcript, extras: manual.extras, matched: 0, words: 0, missing: [], announced: true };
    }
    const [recognised, loaded] = await Promise.all([api.loadTranscript(projectId), api.loadExtras(projectId)]);
    const synced = syncTranscript(manual.transcript, recognised);
    const extras = remapExtras(loaded, synced.remap);
    // Text and codings in one file first: these are three writes, and starting again after the
    // second one would move the codings twice.
    await api.saveManual(projectId, { transcript: synced.transcript, extras, pending: true });
    await save(synced.transcript, extras);
    return { project, transcript: synced.transcript, extras, matched: synced.matched, words: synced.words, missing: synced.missing };
  })().finally(() => running.delete(projectId));
  running.set(projectId, run);
  return run;
}

/**
 * Before reading an interview's transcript or codings: the link done, when it still waits. A failed
 * link leaves the files as they were; the editor tries again and shows why.
 */
export async function waitForLink(projectId: string): Promise<void> {
  await linkPending(projectId).catch(() => null);
}

/** An interview's transcript as the researcher should see it: linked first when that still waits. */
export async function loadLinkedTranscript(projectId: string): Promise<Transcript> {
  await waitForLink(projectId);
  return api.loadTranscript(projectId);
}

/** What the researcher is told once: how much of their text was found, and what is missing. */
export function linkedMessage(lang: Language, linked: Linked): string {
  let message = translate(lang, "transcriptImport.synced", { pct: Math.round((100 * linked.matched) / Math.max(1, linked.words)) });
  if (linked.missing.length) {
    const offset = recordingOffset(linked.project);
    const spans = linked.missing.map((m) => `${formatClock(m.s + offset)}–${formatClock(m.e + offset)}`).join(", ");
    message += ` ${translate(lang, "transcriptImport.missing", { spans })}`;
  }
  return message;
}
