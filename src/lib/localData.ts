// Safe localStorage helpers and cleanup of per-interview / per-study keys when data is deleted.

export function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Remembering choices in localStorage is a convenience only.
  }
}

export function safeRemoveItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Best-effort cleanup.
  }
}

/** A language model's verdicts on passages of one interview, from those kept for its study. */
function forgetOpinions(studyId: string, projectId: string): void {
  const key = `pt.opinions:${studyId}`;
  try {
    const all = JSON.parse(safeGetItem(key) ?? "[]") as [string, unknown][];
    const left = all.filter(([passage]) => !passage.startsWith(`${projectId}|`));
    if (left.length < all.length) safeSetItem(key, JSON.stringify(left));
  } catch {
    safeRemoveItem(key);
  }
}

/** Remove all browser-profile entries tied to a deleted interview (and what its study, if any, kept of it). */
export function forgetProjectStorage(projectId: string, studyId?: string | null): void {
  if (!projectId) return;
  if (studyId) forgetOpinions(studyId, projectId);
  for (const key of [
    `pt.coding.context:${projectId}`,
    `pt.coding.scope:${projectId}`,
    `pt.coding.fresh:${projectId}`,
    `pt.coding.pseudoOk:${projectId}`,
    `pt.sparseSeen.${projectId}`,
  ]) {
    safeRemoveItem(key);
  }
}

/** Remove all browser-profile entries tied to a deleted study (and optionally its deleted interviews). */
export function forgetStudyStorage(studyId: string, deletedProjectIds: string[] = []): void {
  if (!studyId) return;
  for (const key of [
    `pt.opinions:${studyId}`,
    `pt.coding.context:${studyId}`,
    `pt.coding.scope:${studyId}`,
    `pt.coding.fresh:${studyId}`,
    `pt.guide.codebook:${studyId}`,
    `pt.build.packages:${studyId}`,
    `pt.tie.packages:${studyId}`,
  ]) {
    safeRemoveItem(key);
  }
  for (const pid of deletedProjectIds) {
    forgetProjectStorage(pid);
  }
}
