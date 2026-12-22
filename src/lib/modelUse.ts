// Whether coding with a language model is on offer. Coding by hand is the default: a study offers
// a language model only after the researcher switches it on (Study.languageModel). An interview
// outside a study has no such setting; there it stays on offer once it was used.

import type { ProjectExtras, Study } from "./types";

type Used = Pick<ProjectExtras, "codings" | "proposals" | "rounds" | "modelLog">;

/**
 * A language model was used for coding this interview (the backend has the same rule, `used_model`).
 * "cleared" only says that every code was deleted, which also happens to work done by hand.
 */
export function usedModel(extras: Used): boolean {
  return Boolean(extras.modelLog?.some((e) => e.kind !== "cleared") || extras.rounds?.length || extras.proposals?.length || extras.codings?.some((c) => c.origin === "model"));
}

/** Whether to show the ways to code with a language model. What a model already gave stays visible either way. */
export function modelOffered(study: Pick<Study, "languageModel"> | null | undefined, extras: Used): boolean {
  return study ? study.languageModel === true : usedModel(extras);
}
