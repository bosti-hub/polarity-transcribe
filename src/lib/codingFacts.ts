// What the app knows about how a study was coded, for the methods paragraph: the codebook, who
// coded, how far two coders agree, and what a language model did. Counted from what is stored now,
// so rounds that were taken away again do not count.

import { codersIn, compare, together } from "./agreement";
import { roundUndone } from "./coding";
import { describedBy, lastBuilt } from "./codebookLog";
import type { ProjectExtras, Study, Transcript } from "./types";

/** The names a language model gets as second coder (`studyCoding.modelName` in both languages). */
const MODEL_CODERS = new Set(["Taalmodel", "Language model"]);

export interface CodingFacts {
  /** Main codes and subcodes in the codebook. */
  mains: number;
  subs: number;
  /** Coded passages (all coders together, overlapping ones of the same code once). */
  passages: number;
  /** Interviews with coded passages. */
  interviews: number;
  /** People who coded. */
  coders: number;
  /** Two people compared over the interviews both coded. */
  agreement: { interviews: number; agreement: number; kappa: number | null } | null;
  /** What a language model did; null when the app has no record of one. */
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
  } | null;
  /** A language model is on offer in the study (a third opinion on differences leaves no trace in the coding). */
  offered: boolean;
}

export function codingFacts(study: Study, items: { id: string; transcript: Transcript | null; extras: ProjectExtras }[], me: string): CodingFacts | null {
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

  const built = lastBuilt(study.codebookLog, codes);
  const names = new Set<string>();
  let interviews = 0;
  let rejected = 0;
  for (const i of all) {
    // Deleting all codes started the coding again: what a model did before that left nothing.
    const full = i.extras.modelLog ?? [];
    const log = full.slice(full.findLastIndex((e) => e.kind === "cleared") + 1);
    // An answer read in a round that was taken away again left nothing in the coding.
    const kept = log.filter((e) => !e.round || !roundUndone(log, e.round));
    const answers = kept.filter((e) => e.kind === "answer");
    rejected += kept.filter((e) => e.kind === "rejected").reduce((n, e) => n + (e.n ?? 0), 0);
    if (answers.length > 0 || i.codings.some((c) => c.origin === "model")) interviews++;
    for (const e of answers) if (e.model?.trim()) names.add(e.model.trim());
  }
  const describer = describedBy(study.codebookLog) ?? undefined;
  const accepted = byPeople.filter((c) => c.origin === "model").length;
  const coder = coded.some((i) => i.codings.some((c) => !human(c.coder)));

  return {
    mains: codes.filter((c) => !c.parent).length,
    subs: codes.filter((c) => c.parent).length,
    passages: coded.reduce((n, i) => n + together(i.codings).length, 0),
    interviews: coded.length,
    coders: people.length,
    agreement: compared && compared.interviews.length > 0 ? { interviews: compared.interviews.length, agreement: compared.total.agreement, kappa: compared.total.kappa } : null,
    model:
      interviews > 0 || built || describer !== undefined
        ? { names: [...names], interviews, accepted, of: byPeople.length, rejected, codebook: !!built, builder: built?.model.trim() || undefined, describer, coder }
        : null,
    offered: study.languageModel === true,
  };
}
