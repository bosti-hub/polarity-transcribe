// What the app knows about how a study was coded, for the methods paragraph: the codebook, who
// coded, how far two coders agree, and what a language model did. Counted from what is stored now,
// so rounds that were taken away again, and everything from before all codes were deleted, do not
// count; that there was such work is still said (`traces`).

import { codersIn, compare, together } from "./agreement";
import { roundUndone } from "./coding";
import { describedBy, lastBuilt } from "./codebookLog";
import { usedModel } from "./modelUse";
import type { ModelLogEntry, ProjectExtras, Study, Transcript } from "./types";

/** The names a language model gets as second coder (`studyCoding.modelName` in both languages). */
const MODEL_CODERS = new Set(["Taalmodel", "Language model"]);

export interface CodingFacts {
  /** Main codes and subcodes in the codebook. */
  mains: number;
  subs: number;
  /** Passages coded by people (all together, overlapping ones of the same code once); a language model's as second coder only when nobody else coded. */
  passages: number;
  /** Interviews with those passages. */
  interviews: number;
  /** People who coded. */
  coders: number;
  /** Two people compared over the interviews both coded. */
  agreement: { interviews: number; agreement: number; kappa: number | null } | null;
  /** What a language model did; null when nothing of it is in the codebook or the coding now. */
  model: {
    /** The models the researcher named for the answers read in the interviews. */
    names: string[];
    /** Interviews it was used for. */
    interviews: number;
    /** Codings that came from a proposal the researcher accepted, of all codings by people. */
    accepted: number;
    of: number;
    rejected: number;
    /** It built the codebook. */
    codebook: boolean;
    /** The model that built it, when the researcher named one. */
    builder?: string;
    /** Its descriptions of codes were taken over: the model's name ("" = not named). */
    describer?: string;
    /** It coded as a second coder. */
    coder: boolean;
    /** Codings it made as second coder that are now in a person's coding (the two were merged). */
    taken?: number;
  } | null;
  /** The app has a record of work with a language model, also when nothing of it is left. */
  traces?: boolean;
  /** A language model gave a third opinion on differences (remembered on this computer only). */
  opinions?: boolean;
  /** A language model is on offer in the study. */
  offered: boolean;
}

/** An interview's log since all codes were deleted, without the rounds that were taken away again. */
function kept(all: ModelLogEntry[]): ModelLogEntry[] {
  const log = all.slice(all.map((e) => e.kind).lastIndexOf("cleared") + 1);
  return log.filter((e) => !e.round || !roundUndone(log, e.round));
}

/**
 * The answers read in as a second coder. Before 1.0.1 the log did not say so: an answer that gave
 * something, in a round of which nothing was decided or is waiting.
 */
function coderAnswers(log: ModelLogEntry[], extras: ProjectExtras): ModelLogEntry[] {
  const asProposals = new Set([...log.filter((e) => e.kind !== "answer" && e.kind !== "package").map((e) => e.round), ...(extras.proposals ?? []).map((p) => p.round)]);
  return log.filter((e) => e.kind === "answer" && (e.as === "coder" || (!!e.round && (e.n ?? 0) > 0 && !asProposals.has(e.round))));
}

export function codingFacts(study: Study, items: { id: string; transcript: Transcript | null; extras: ProjectExtras }[], me: string, opinions = false): CodingFacts | null {
  const codes = study.codes ?? [];
  const known = new Set(codes.map((c) => c.id));
  const all = items.map((i) => ({ ...i, codings: (i.extras.codings ?? []).filter((c) => known.has(c.code)) }));
  const coded = all.filter((i) => i.codings.length > 0);
  if (coded.length === 0) return null;

  const human = (coder: string | undefined) => !MODEL_CODERS.has(coder ?? "");
  const byPeople = coded.flatMap((i) => i.codings).filter((c) => human(c.coder));
  const people = codersIn(byPeople, me);
  const comparable = coded.filter((i) => i.transcript).map((i) => ({ projectId: i.id, transcript: i.transcript!, codings: i.codings }));
  const compared = people.length === 2 ? compare(comparable, codes, people[0], people[1], me) : null;
  const counted = coded.map((i) => together(byPeople.length > 0 ? i.codings.filter((c) => human(c.coder)) : i.codings).length).filter((n) => n > 0);

  const built = lastBuilt(study.codebookLog, codes);
  const names = new Set<string>();
  let interviews = 0;
  let rejected = 0;
  let accepted = 0;
  let taken = 0;
  for (const i of all) {
    const log = kept(i.extras.modelLog ?? []);
    const answers = log.filter((e) => e.kind === "answer");
    const sum = (kind: ModelLogEntry["kind"]) => log.filter((e) => e.kind === kind).reduce((n, e) => n + (e.n ?? 0), 0);
    rejected += sum("rejected");
    if (answers.length > 0 || i.codings.some((c) => c.origin === "model" || !human(c.coder))) interviews++;
    for (const e of answers) if (e.model?.trim()) names.add(e.model.trim());
    // A person's codings that a model made: accepted proposals, or a second coder's merged with theirs.
    const own = i.codings.filter((c) => human(c.coder) && c.origin === "model").length;
    const fromProposals = coderAnswers(log, i.extras).length > 0 ? Math.min(own, sum("accepted")) : own;
    accepted += fromProposals;
    taken += own - fromProposals;
  }
  const describer = describedBy(study.codebookLog) ?? undefined;
  const coder = coded.some((i) => i.codings.some((c) => !human(c.coder)));

  return {
    mains: codes.filter((c) => !c.parent).length,
    subs: codes.filter((c) => c.parent).length,
    passages: counted.reduce((a, b) => a + b, 0),
    interviews: counted.length,
    coders: people.length,
    agreement: compared && compared.interviews.length > 0 ? { interviews: compared.interviews.length, agreement: compared.total.agreement, kappa: compared.total.kappa } : null,
    model:
      interviews > 0 || built || describer !== undefined
        ? { names: [...names], interviews, accepted, of: byPeople.length, rejected, codebook: !!built, builder: built?.model.trim() || undefined, describer, coder, ...(taken > 0 ? { taken } : {}) }
        : null,
    traces: items.some((i) => usedModel(i.extras)) || (study.codebookLog ?? []).some((e) => e.kind === "built" || e.kind === "descriptions"),
    ...(opinions ? { opinions } : {}),
    offered: study.languageModel === true,
  };
}
