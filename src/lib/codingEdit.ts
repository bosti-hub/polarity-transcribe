import { api } from "./api";
import { adoptCodes, MAX_CODES, mergeCodings, mergeProposals, withoutCodings } from "./coding";
import { withEditorSaved } from "./editorSaves";
import { useApp } from "./store";
import type { Code, Coding, Project, Proposal, ModelLogEntry, ProjectExtras, Study, StudyPatch } from "./types";

export type Fields = { codings: Coding[]; proposals: Proposal[]; modelLog: ModelLogEntry[] };
export type CodingEdit = {
  id: string;
  expected: Code[];
  codes: Code[];
  event?: StudyPatch["codebookEvent"];
  interviews: { id: string; before: Fields; after?: Fields }[];
};

async function commit(edit: CodingEdit, sync?: (id: string, fields: Fields) => void) {
  const saved = await api.applyCodingEdit(edit);
  for (const row of edit.interviews) if (row.after) sync?.(row.id, row.after);
  useApp.getState().putStudy(saved);
  useApp.getState().bumpLibrary();
  return saved;
}

// Read everything before the first write. The backend checks the same snapshot under lock,
// including unchanged rows. Undo is another checked edit, never a blind overwrite.
export function changeCoding(study: Study, codes: Code[], event: CodingEdit["event"],
  change: (before: Fields, id: string, extras: ProjectExtras) => Fields | undefined) {
  return withEditorSaved(async (sync) => {
    const interviews: CodingEdit["interviews"] = [];
    for (const project of await api.listProjects()) {
      if (project.studyId !== study.id) continue;
      const ex = await api.loadExtras(project.id);
      const before = { codings: ex.codings ?? [], proposals: ex.proposals ?? [], modelLog: ex.modelLog ?? [] };
      interviews.push({ id: project.id, before, after: change(before, project.id, ex) });
    }
    const expected = study.codes ?? [];
    const saved = await commit({ id: study.id, expected, codes, event, interviews }, sync);
    return async () => withEditorSaved(async (refresh) => {
      await commit({
        id: study.id, expected: saved.codes ?? [], codes: expected,
        event: event || codes.length < expected.length ? { kind: "undone", from: event?.kind ?? "removed" } : undefined,
        interviews: interviews.map(({ id, before, after }) => after ? { id, before: after, after: before } : { id, before }),
      }, refresh);
    });
  });
}

export async function remapInStudy(study: Study, codes: Code[], event: CodingEdit["event"], merges: { sources: string[]; target: string }[]) {
  const gone = new Set(merges.flatMap((m) => m.sources.filter((id) => id !== m.target)));
  let moved = 0;
  const undo = await changeCoding(study, codes, event, (before) => {
    const hits = before.codings.filter((c) => gone.has(c.code)).length;
    if (!hits && !before.proposals.some((p) => gone.has(p.code))) return;
    moved += hits;
    let { codings, proposals } = before;
    for (const m of merges) {
      codings = mergeCodings(codings, m.sources, m.target);
      proposals = mergeProposals(proposals, m.sources, m.target);
    }
    return { ...before, codings, proposals };
  });
  return { moved, undo };
}

export async function removeInStudy(study: Study, codes: Code[], id: string) {
  let removed = 0;
  const undo = await changeCoding(study, codes, undefined, (before) => {
    const next = withoutCodings(before, new Set([id]));
    if (!next.removed && next.proposals.length === before.proposals.length) return;
    removed += next.removed;
    return { ...before, codings: next.codings, proposals: next.proposals };
  });
  return { removed, undo };
}

let adopting: Promise<unknown> = Promise.resolve();

/**
 * The codes interviews brought along (coded on their own, or moved here from another study) taken
 * into their study's codebook, as the editor does when it opens such an interview. Until then its
 * passages point at codes the study does not have, and would be missing from the analysis, the
 * exports and the methods paragraph without a word. Returns the extras of each interview as they
 * are now, in the same order.
 */
export function adoptOwnCodes(items: { project: Pick<Project, "id" | "studyId">; extras: ProjectExtras }[]): Promise<ProjectExtras[]> {
  const run = adopting.then(async () => {
    const out: ProjectExtras[] = [];
    for (const { project, extras } of items) {
      const study = extras.codes?.length ? useApp.getState().studies.find((s) => s.id === project.studyId) : undefined;
      const merged = study ? adoptCodes(extras.codes ?? [], study.codes ?? [], extras.codings ?? [], extras.proposals ?? []) : undefined;
      if (!study || !merged || merged.codes.length > MAX_CODES) {
        out.push(extras);
        continue;
      }
      // The codebook first: stopped in between, the interview still has its codes and this runs again.
      const saved = await api.updateStudy(study.id, { codes: merged.codes });
      const next = { ...extras, codes: [], codings: merged.codings, proposals: merged.proposals };
      await api.saveExtras(project.id, next);
      useApp.getState().putStudy(saved);
      out.push(next);
    }
    return out;
  });
  adopting = run.catch(() => undefined);
  return run;
}
