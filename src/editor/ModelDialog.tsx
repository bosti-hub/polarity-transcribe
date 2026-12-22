// Coding with a language model of the researcher's choice, without the app connecting to it:
// step 1 makes a package (instructions and the pseudonymised transcript in numbered fragments,
// whole or in parts) to paste or attach in a chat; step 2 reads the answer back as proposals.
// Pseudonymisation is not optional here: the rules are always applied, and nothing can be copied
// or saved before the researcher confirms the transcript is pseudonymised and checked.

import { Check, CheckCircle2, ClipboardCopy, FolderDown, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Callout, cx, Dialog, Field, Segmented, TextInput } from "@/components/ui";
import { anonymizeText, anonymizeTranscript, findDetails, type OutsideText } from "@/lib/anonymize";
import { safeGetItem, safeSetItem } from "@/lib/localData";
import { coderOf } from "@/lib/agreement";
import {
  answeredParts,
  buildFragments,
  partsToCode,
  answerTags,
  buildPrompt,
  codedMarks,
  earlierCodeNames,
  fragmentLabel,
  inProgressRound,
  isOpenRound,
  keepRounds,
  packageFingerprint,
  packageTag,
  roundHasTag,
  partText,
  pasteText,
  readAnswer,
  roundFor,
  sameFragments,
  splitParts,
  stampColors,
  type ReadAnswer,
} from "@/lib/coding";
import { useT } from "@/lib/i18n";
import { copyText } from "@/lib/clipboard";
import { FirstTime } from "@/components/FirstTime";
import { HelpLink } from "@/help/HelpLink";
import { api, errorMessage } from "@/lib/api";
import { looksLikeInterviewer, participantCodes } from "@/lib/interviews";
import { pickFolder } from "@/lib/platform";
import { useApp } from "@/lib/store";
import { formatClock } from "@/lib/transcript";
import type { AnonymizeRule, Code, Coding, CodingScope, Language, ModelLogEntry, Project, Proposal, Round, Study, Transcript } from "@/lib/types";

type Step = "package" | "answer" | "log";

/** Interviews longer than this go in parts by default. */
const PARTS_FROM_MINUTES = 20;
const PART_MINUTES = 15;

/** Speaker names that mean the interviewer: their words are context, not coded. */
export function ModelDialog({
  open,
  onOpenChange,
  lang,
  codes,
  getTranscript,
  rules,
  outside,
  codeRules,
  keep,
  glossary,
  study,
  project,
  rounds,
  codings,
  proposals,
  onRounds,
  log,
  onLog,
  onProposals,
  onCoder,
  onCheck,
  onHelp,
  logOnly = false,
}: {
  /** Only the log (step 3): a study where the language model is switched off again. */
  logOnly?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Language of the instructions (the interface language). */
  lang: Language;
  codes: Code[];
  getTranscript: () => Transcript;
  /** All pseudonymisation rules of the interview and its study. */
  rules: AnonymizeRule[];
  /** What the pseudonymisation check reads besides the text (title, notes, memos, codes). */
  outside: OutsideText[];
  /**
   * For what belongs to the study (the codebook, the research context): every interview's rules
   * and the study's, as the study's exports use; null while they load (nothing can be copied yet).
   */
  codeRules: AnonymizeRule[] | null;
  keep: string[];
  glossary: string[];
  study: Study | undefined;
  project: Project;
  rounds: Round[];
  codings: Coding[];
  proposals: Proposal[];
  onRounds: (rounds: Round[]) => void;
  /** What was shared with a language model and what came back of it. */
  log: ModelLogEntry[];
  onLog: (entry: Omit<ModelLogEntry, "id" | "at">) => void;
  onProposals: (proposals: Proposal[]) => void;
  /** The answer as the codings of a second coder (the language model), to compare with. */
  onCoder: (codings: Coding[]) => void;
  /** Close and open the pseudonymisation check. */
  onCheck: () => void;
  onHelp?: (topic: string) => void;
}) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [step, setStep] = useState<Step>("package");

  // What the package holds is fixed when the dialog opens.
  const snapshot = useMemo(() => {
    if (!open) return null;
    const real = getTranscript();
    const anon = anonymizeTranscript(real, rules).transcript;
    return {
      realSpeakers: real.speakers,
      anon,
      fragments: buildFragments(anon),
      details: findDetails(real, { glossary, rules, keep, outside, speakerWhere: t("check.inSpeakerName") }).length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const contextKey = `pt.coding.context:${study?.id ?? project.id}`;
  const [context, setContext] = useState("");
  // How broadly to code: one choice per study (or interview outside a study), so counts compare.
  const scopeKey = `pt.coding.scope:${study?.id ?? project.id}`;
  const [scope, setScopeState] = useState<CodingScope>("normal");
  const setScope = (v: CodingScope) => {
    setScopeState(v);
    safeSetItem(scopeKey, v);
  };
  // With a codebook: use it, or code openly as if there were none yet (one choice per study, so
  // every interview of a first phase is coded the same way).
  const freshKey = `pt.coding.fresh:${study?.id ?? project.id}`;
  const [fresh, setFreshState] = useState(false);
  const setFresh = (v: boolean) => {
    setFreshState(v);
    safeSetItem(freshKey, v ? "1" : "0");
  };
  // Code the whole interview, or only the fragments that have no code yet.
  const [mode, setMode] = useState<"all" | "open">("all");
  const [extra, setExtra] = useState("");
  const [speakers, setSpeakers] = useState<string[]>([]);
  const [inParts, setInParts] = useState(true);
  // Open coding: let the model group its codes under main codes.
  const [groups, setGroups] = useState(true);
  const usedModelKey = "pt.coding.usedModel";
  const [usedModel, setUsedModel] = useState(() => safeGetItem(usedModelKey) ?? "");
  const [how, setHow] = useState<"paste" | "attach">("paste");
  const [confirmed, setConfirmed] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  // An answer without a package reference: the researcher says which interview it is for.
  const [sure, setSure] = useState(false);
  useEffect(() => setSure(false), [answer]);
  // Read the answer as proposals to decide on, or as a second coder to compare with (only inside a study with a codebook).
  const canSecondCoder = !!study && codes.length > 0;
  const [as, setAs] = useState<"proposals" | "coder">("proposals");
  const effectiveAs = canSecondCoder ? as : "proposals";
  const modelName = t("studyCoding.modelName");
  const meName = useApp((s) => s.settings.coderName) || t("coding.me");

  // The confirmation that the text is pseudonymised holds for exactly what the package shares:
  // open coding does not send the codebook, so codes created from part 1 must not reset the check
  // before part 2. When coding with a codebook, code names/descriptions are included too.
  const pseudoKey = `pt.coding.pseudoOk:${project.id}`;
  const openCoding = codes.length === 0 || fresh;
  const fingerprint = useMemo(
    () => (snapshot ? packageFingerprint(snapshot.fragments, snapshot.anon.speakers, codes, openCoding) : ""),
    [snapshot, codes, openCoding],
  );
  const [confirmedBefore, setConfirmedBefore] = useState<"same" | "changed" | null>(null);
  const checkedFpRef = useRef<string>("");
  useEffect(() => {
    if (!open || !snapshot) {
      checkedFpRef.current = "";
      return;
    }
    // A round still in progress keeps its way of coding (including open vs. fixed codebook), so
    // accepting part 1 never flips part 2 into a second layer or asks to re-confirm open coding.
    const active = inProgressRound(rounds, log);
    const nextFresh = active ? isOpenRound(active) : safeGetItem(freshKey) === "1";
    setFreshState(nextFresh);
    const nextOpen = codes.length === 0 || nextFresh;
    const initialFp = packageFingerprint(snapshot.fragments, snapshot.anon.speakers, codes, nextOpen);
    checkedFpRef.current = initialFp;
    const before = safeGetItem(pseudoKey);
    setConfirmedBefore(before === null ? null : before === initialFp ? "same" : "changed");
    setConfirmed(before === initialFp);
    setCopied(null);
    setContext(safeGetItem(contextKey) ?? "");
    const savedScope = safeGetItem(scopeKey);
    setScopeState(savedScope === "focused" || savedScope === "broad" ? savedScope : "normal");
    setMode(active?.open ? "open" : "all");
    setExtra(active ? (active.extra ?? "") : "");
    const all = snapshot.anon.speakers.filter((s) => snapshot.anon.paragraphs.some((p) => p.speaker === s.id));
    // Check interviewer identity against both the original and pseudonymised names so a pseudonymised
    // interviewer ("Floris" -> "[I]") is still recognised as interviewer and excluded from coding.
    const realName = (id: string) => snapshot.realSpeakers.find((x) => x.id === id)?.name ?? "";
    const coded = all.filter((s) => !looksLikeInterviewer(realName(s.id), study, project) && !looksLikeInterviewer(s.name, study, project));
    setSpeakers((coded.length ? coded : all).map((s) => s.id));
    setInParts(snapshot.anon.duration > PARTS_FROM_MINUTES * 60);
    // Open at the answer while a part was copied and its answer is not read in yet; else at the package.
    const lastRound = rounds[rounds.length - 1];
    const waiting =
      !!lastRound &&
      log.some((e) => {
        if (e.kind !== "package" || e.round !== lastRound.id) return false;
        const answered = answeredParts(log, lastRound);
        return e.part === undefined ? answered.size < lastRound.parts.length : !answered.has(e.part);
      });
    setStep(logOnly ? "log" : waiting ? "answer" : "package");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, snapshot]);

  // If the researcher switches between open coding and fixed codebook while the dialog is open,
  // re-evaluate whether the confirmation matches what will now be shared.
  useEffect(() => {
    if (!open || !snapshot || !fingerprint || fingerprint === checkedFpRef.current) return;
    checkedFpRef.current = fingerprint;
    const before = safeGetItem(pseudoKey);
    setConfirmedBefore(before === null ? null : before === fingerprint ? "same" : "changed");
    setConfirmed(before === fingerprint);
  }, [open, snapshot, fingerprint, pseudoKey]);

  // Clear "Copied" badge when package contents change so the researcher knows to copy again.
  useEffect(() => {
    setCopied(null);
  }, [speakers, context, inParts, how, groups, scope, mode, extra, fresh]);

  const anon = snapshot?.anon;
  const fragments = useMemo(() => snapshot?.fragments ?? [], [snapshot]);
  const parts = useMemo(() => splitParts(fragments, inParts ? PART_MINUTES : null), [fragments, inParts]);
  const names = (id: string) => anon?.speakers.find((s) => s.id === id)?.name || id;
  const present = anon ? anon.speakers.filter((s) => anon.paragraphs.some((p) => p.speaker === s.id)) : [];
  // The codebook and the context are the study's: a code named after someone in another interview
  // is pseudonymised here too, as in the study's exports.
  const studyRules = codeRules ?? rules;
  const safeCodes = useMemo(
    () => (studyRules.length ? codes.map((c) => ({ ...c, name: anonymizeText(c.name, studyRules), description: anonymizeText(c.description, studyRules) })) : codes),
    [codes, studyRules],
  );
  const safeExtra = useMemo(() => anonymizeText(extra, studyRules), [extra, studyRules]);

  // Fill in: which fragments of the coded speakers already have a code (shown as context), and
  // which are open. A fill-in round already copied keeps its open fragments, so accepting the
  // answer to part 1 does not turn part 2 into another round.
  // Open coding: no codebook yet, or the researcher codes this interview openly on purpose.
  const fill = mode === "open" && !openCoding;
  const marks = useMemo(() => {
    if (!fill) return undefined;
    const named = codedMarks(fragments, speakers, codes, codings, proposals);
    // Code names are the study's, here as in the codebook above the transcript: every rule.
    for (const [n, list] of named) named.set(n, list.map((x) => anonymizeText(x, studyRules)));
    return named;
  }, [fill, fragments, speakers, codes, codings, proposals, studyRules]);
  const openNow = useMemo(() => (marks ? fragments.filter((f) => speakers.includes(f.speaker) && !marks.has(f.n)).map((f) => f.n) : []), [marks, fragments, speakers]);
  const activeRound = useMemo(() => inProgressRound(rounds, log), [rounds, log]);
  const keptOpen = useMemo(() => {
    if (!fill || !activeRound?.open || activeRound.scope !== scope || !sameFragments(activeRound, fragments, parts, speakers)) return null;
    if ((activeRound.extra ?? "") !== safeExtra.trim()) return null;
    return activeRound.open;
  }, [fill, activeRound, scope, fragments, parts, speakers, safeExtra]);
  const openList = fill ? (keptOpen ?? openNow) : undefined;
  const shownMarks = useMemo(() => {
    if (!marks || !openList) return undefined;
    const isOpen = new Set(openList);
    const out = new Map<number, string[]>();
    for (const f of fragments) if (speakers.includes(f.speaker) && !isOpen.has(f.n)) out.set(f.n, marks.get(f.n) ?? []);
    return out;
  }, [marks, openList, fragments, speakers]);
  // Mark every open-coding round with `fresh: true` even when the study started with 0 codes, so
  // part 2 stays in the same round after accepting part 1 creates codes. Keep compatibility with
  // an already-started pre-fix open round whose `fresh` flag was left unset.
  const legacyOpen = Boolean(activeRound && !activeRound.fresh && !activeRound.complete && !activeRound.open);
  // A round over the whole interview with the codebook: its layer can replace the ones before it.
  const roundHow = { scope, open: openList, extra: safeExtra, fresh: openCoding && !legacyOpen, complete: !openCoding && !fill };
  const coderCount = fragments.filter((f) => speakers.includes(f.speaker)).length;
  const coderNames = present.filter((s) => speakers.includes(s.id)).map((s) => s.name).join(", ");
  const lastScope = [...rounds].reverse().find((r) => r.scope)?.scope;

  const prompt = useMemo(
    () =>
      buildPrompt({
        lang,
        codes: openCoding ? [] : safeCodes,
        coded: present.filter((s) => speakers.includes(s.id)).map((s) => s.name),
        others: present.filter((s) => !speakers.includes(s.id)).map((s) => s.name),
        context: anonymizeText(context, studyRules),
        parts: parts.length,
        groups: openCoding && groups,
        scope,
        fill,
        extra: safeExtra,
        tagged: true,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, safeCodes, speakers, context, studyRules, parts.length, anon, groups, openCoding, scope, fill, safeExtra],
  );
  // The round this package belongs to, or will be once shared: its id is in each part's reference.
  const planned = useMemo(
    () => roundFor(fragments, parts, speakers, rounds, roundHow, log),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fragments, parts, speakers, rounds, scope, openList, safeExtra, fresh, codes.length, fill, log],
  );
  const texts = useMemo(
    () => parts.map((p, i) => partText(fragments, p, i, parts.length, names, lang, shownMarks, packageTag(planned.round.id, i))),
    [parts, fragments, lang, anon, shownMarks, planned], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const ready = confirmed && codeRules !== null && speakers.length > 0 && fragments.length > 0 && (!fill || (openList?.length ?? 0) > 0);

  /** Remember which fragment is which passage, so the answer can be read back. */
  const remember = (shared: string, part?: number) => {
    const { round, isNew } = planned;
    if (isNew) onRounds(keepRounds([...rounds, round], codings, proposals));
    safeSetItem(contextKey, context);
    safeSetItem(pseudoKey, fingerprint);
    const detail = [
      t("model.logHow", { level: scopeName(scope) }),
      ...(openList ? [t("model.logFill", { n: openList.length })] : []),
      ...(roundHow.extra.trim() ? [t("model.logExtra")] : []),
      ...(roundHow.fresh ? [t("model.logFresh")] : []),
    ].join(" · ");
    onLog({ kind: "package", round: round.id, text: shared, detail, ...(part !== undefined ? { part } : {}) });
  };

  // The round this package belongs to (null while nothing of it was shared yet).
  const current = planned.isNew ? null : planned.round;

  // Which parts of this package were copied, and which came back answered (from the log).
  const progress = useMemo(() => {
    const sent = new Set<number>();
    if (!current) return { sent, answered: new Set<number>() };
    for (const e of log) {
      if (e.round !== current.id || e.kind !== "package") continue;
      if (e.part === undefined) parts.forEach((_, i) => sent.add(i));
      else sent.add(e.part);
    }
    return { sent, answered: answeredParts(log, current) };
  }, [current, parts, log]);
  // A fill-in round: parts without open fragments need nothing.
  const todo = useMemo(() => partsToCode({ parts, open: openList }), [parts, openList]);
  const nextPart = parts.findIndex((_, i) => todo[i] && !progress.answered.has(i));

  /** Part i as one message: the instructions, the new codes proposed for the other parts, the part. */
  const partPaste = (i: number) => {
    const names = current ? earlierCodeNames(current, i, proposals, codes).map((n) => anonymizeText(n, studyRules)) : [];
    return pasteText(prompt, texts[i] ?? "", i, texts.length, lang, { names, open: openCoding });
  };
  // The part shown under "See what you share": the one last copied, else the next to do.
  const [previewPart, setPreviewPart] = useState<number | null>(null);
  useEffect(() => setPreviewPart(null), [open, inParts]);
  const shownPart = Math.min(texts.length - 1, Math.max(0, previewPart ?? nextPart));

  const copy = async (key: string, text: string, part?: number) => {
    if (!ready) return;
    remember(text, part);
    if (part !== undefined) setPreviewPart(part);
    try {
      await copyText(text);
      setCopied(key);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const save = async () => {
    if (!ready) return;
    const folder = await pickFolder();
    if (!folder) return;
    remember([prompt, ...texts].join("\n\n"));
    const sep = folder.includes("\\") ? "\\" : "/";
    const who = anonymizeText(participantCodes(project, study), studyRules).replace(/[^\p{L}\p{N}, -]/gu, "");
    const base = `${t("model.fileName")}${who ? ` ${who}` : ""}`;
    try {
      for (let i = 0; i < texts.length; i++) {
        const name = texts.length > 1 ? `${base} - ${t("model.filePart", { i: i + 1, n: texts.length })}.txt` : `${base}.txt`;
        await api.writeFile(`${folder}${sep}${name}`, new TextEncoder().encode(texts[i]));
      }
      toast(t("model.saved", { folder }), "ok");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  /** The log as a text file, oldest first, with everything that was shared and pasted. */
  const saveLog = async () => {
    const locale = lang === "nl" ? "nl-NL" : "en-GB";
    const folder = await pickFolder();
    if (!folder) return;
    const sep = folder.includes("\\") ? "\\" : "/";
    const who = anonymizeText(participantCodes(project, study), studyRules).replace(/[^\p{L}\p{N}, -]/gu, "");
    const path = `${folder}${sep}${t("model.logFile")}${who ? ` ${who}` : ""}.txt`;
    const lines: string[] = [`${t("model.logFile")} – ${anonymizeText(project.name, rules)}`, ""];
    for (const e of log) {
      lines.push(`=== ${new Date(e.at).toLocaleString(locale)} · ${logLabel(t, e)}${e.round ? ` · ${t("model.logRound", { id: e.round.slice(0, 8) })}` : ""}${e.model ? ` · ${e.model}` : ""}`);
      if (e.detail) lines.push(e.detail);
      if (e.text) lines.push("", e.text.trimEnd());
      lines.push("");
    }
    try {
      await api.writeFile(path, new TextEncoder().encode(lines.join("\n")));
      toast(t("model.logSaved", { path }), "ok");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  // ---- step 2: the answer, read against the package it fits best (the newest on a tie)
  const tags = useMemo(() => answerTags(answer), [answer]);
  // References that point at no package of this interview: the answer belongs somewhere else.
  const foreign = tags.filter((tag) => !rounds.some((r) => roundHasTag(r, tag)));
  // Answers to two packages pasted together: each package numbers its fragments in its own way, so
  // reading them all against one would put codes on the wrong text. One at a time.
  const mixed = new Set(tags.map((tag) => tag.round)).size > 1;
  const read = useMemo((): { result: ReadAnswer; round: Round } | null => {
    if (!answer.trim() || rounds.length === 0 || mixed) return null;
    const myCodings = codings.filter((c) => coderOf(c, meName) === meName);
    const tagged = rounds.filter((r) => tags.some((tag) => roundHasTag(r, tag)));
    if (tags.length > 0 && tagged.length === 0) return null;
    let best: { result: ReadAnswer; round: Round } | null = null;
    for (const round of [...(tagged.length ? tagged : rounds)].reverse()) {
      const result = readAnswer(
        answer,
        round,
        safeCodes,
        effectiveAs === "coder" ? { codings: codings.filter((c) => c.coder === modelName), proposals: [] } : { codings: myCodings, proposals },
      );
      const score = result.proposals.length + result.known;
      if (!best || score > best.result.proposals.length + best.result.known) best = { result, round };
    }
    return best;
  }, [answer, tags, mixed, rounds, safeCodes, codings, proposals, effectiveAs, modelName, meName]);

  const untagged = answer.trim() !== "" && tags.length === 0;
  const addableCount =
    read && foreign.length === 0 && (!untagged || sure) ? (effectiveAs === "coder" ? read.result.proposals.filter((p) => p.code).length : read.result.proposals.length) : 0;

  const add = () => {
    if (!read || addableCount === 0) return;
    safeSetItem(usedModelKey, usedModel.trim());
    onLog({
      kind: "answer",
      round: read.round.id,
      n: addableCount,
      model: usedModel.trim() || undefined,
      parts: read.result.covered.flatMap((c, i) => (c ? [i] : [])),
      ...(effectiveAs === "coder" ? { as: "coder" as const } : {}),
      text: answer,
      detail: t("model.answerDetail", { n: addableCount, k: read.result.known, u: read.result.problems.length }),
    });
    if (effectiveAs === "coder") {
      // Only codes of the codebook: a model's new code names are not added to it this way.
      const made: Coding[] = read.result.proposals
        .filter((p) => p.code)
        .map((p) => ({ id: crypto.randomUUID(), code: p.code, s: p.s, e: p.e, speaker: p.speaker, memo: p.reason, createdAt: Date.now(), origin: "model", coder: modelName }));
      onCoder(made);
      toast(t("model.addedCoder", { n: made.length, name: modelName }), "ok");
      setAnswer("");
      onOpenChange(false);
      return;
    }
    // Each new code's colour is fixed now, so accepting in any order keeps the colours shown.
    onProposals(stampColors(codes, proposals, read.result.proposals));
    toast(t("model.added", { n: read.result.proposals.length }), "ok");
    setAnswer("");
    onOpenChange(false);
  };

  function scopeName(s: CodingScope): string {
    return t(s === "focused" ? "model.scopeFocused" : s === "broad" ? "model.scopeBroad" : "model.scopeNormal");
  }

  const partLabel = (i: number) => {
    const [a, b] = parts[i];
    const total = fragments.length ? fragments[fragments.length - 1].n : 0;
    const from = fragments.find((f) => f.n === a);
    const to = fragments.find((f) => f.n === b);
    return `${from ? formatClock(from.s) : ""}–${to ? formatClock(to.e) : ""} · ${fragmentLabel(a, total)}–${fragmentLabel(b, total)}`;
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("model.title")}
      description={logOnly ? undefined : t("model.description")}
      width={620}
      footer={
        step === "log" ? (
          <>
            <Button variant="secondary" className="mr-auto" icon={<FolderDown className="size-3.5" />} disabled={log.length === 0} onClick={() => void saveLog()}>
              {t("model.logSave")}
            </Button>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.close")}
            </Button>
          </>
        ) : step === "answer" ? (
          <>
            <HelpLink
              topic="coding-llm"
              className="mr-auto"
              onOpen={(topic) => {
                onOpenChange(false);
                if (onHelp) onHelp(topic);
                else useApp.getState().go({ name: "help", topic });
              }}
            />
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.close")}
            </Button>
            <Button onClick={add} disabled={addableCount === 0}>
              {t(effectiveAs === "coder" ? "model.addCodings" : "model.addProposals", { n: addableCount })}
            </Button>
          </>
        ) : (
          <>
            <HelpLink
              topic="coding-llm"
              className="mr-auto"
              onOpen={(topic) => {
                onOpenChange(false);
                if (onHelp) onHelp(topic);
                else useApp.getState().go({ name: "help", topic });
              }}
            />
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.close")}
            </Button>
            <Button variant="secondary" onClick={() => setStep("answer")} disabled={rounds.length === 0}>
              {t("model.stepAnswer")}
            </Button>
          </>
        )
      }
    >
      {!logOnly && <div className="mb-4">
        <Segmented
          value={step}
          onChange={setStep}
          options={[
            { value: "package", label: t("model.stepPackage") },
            { value: "answer", label: t("model.stepAnswer") },
            { value: "log", label: t("model.stepLog") },
          ]}
        />
      </div>}

      {step === "package" && anon && (
        <div className="flex flex-col gap-4">
          <FirstTime
            id="model"
            text={t("tips.model")}
            topic="coding-llm"
            onHelp={(topic) => {
              onOpenChange(false);
              if (onHelp) onHelp(topic);
              else useApp.getState().go({ name: "help", topic });
            }}
          />
          <Callout>{t("model.which")}</Callout>
          {codes.length === 0 && <Callout tone="warn">{t("model.openCoding")}</Callout>}
          {openCoding && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={groups} onChange={(e) => setGroups(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
              <span>
                {t("model.groups")}
                <span className="block text-xs text-muted">{t("model.groupsHint")}</span>
              </span>
            </label>
          )}

          <Field label={t("model.speakers")}>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {present.map((s) => (
                <label key={s.id} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={speakers.includes(s.id)}
                    onChange={(e) => setSpeakers(e.target.checked ? [...speakers, s.id] : speakers.filter((x) => x !== s.id))}
                    className="size-4 accent-[var(--accent)]"
                  />
                  {s.name}
                </label>
              ))}
            </div>
            {speakers.length === 0 && <p className="mt-1 text-xs text-danger">{t("model.noSpeakers")}</p>}
          </Field>

          <Field label={t("model.context")}>
            <textarea
              value={context}
              rows={2}
              spellCheck
              onChange={(e) => setContext(e.target.value)}
              placeholder={t("model.contextPlaceholder")}
              className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </Field>

          <Field label={t("model.scope")} hint={study ? t("model.scopeSaved") : undefined}>
            <Segmented
              size="sm"
              value={scope}
              onChange={setScope}
              options={[
                { value: "focused", label: t("model.scopeFocused") },
                { value: "normal", label: t("model.scopeNormal") },
                { value: "broad", label: t("model.scopeBroad") },
              ]}
            />
            <p className="mt-1 text-xs text-fg-2">{t(scope === "focused" ? "model.scopeFocusedHint" : scope === "broad" ? "model.scopeBroadHint" : "model.scopeNormalHint")}</p>
            {lastScope && lastScope !== scope && <p className="mt-1 text-xs text-warn">{t("model.scopeEarlier", { level: scopeName(lastScope) })}</p>}
          </Field>

          {codes.length > 0 && (
            <Field label={t("model.codebookUse")}>
              <Segmented
                size="sm"
                value={fresh ? "fresh" : "fixed"}
                onChange={(v) => setFresh(v === "fresh")}
                options={[
                  { value: "fixed", label: t("model.codebookFixed") },
                  { value: "fresh", label: t("model.codebookFresh") },
                ]}
              />
              <p className="mt-1 text-xs text-fg-2">{t(fresh ? "model.codebookFreshHint" : "model.codebookFixedHint")}</p>
            </Field>
          )}

          {codes.length > 0 && !fresh && (codings.length > 0 || proposals.length > 0) && (
            <Field label={t("model.mode")}>
              <Segmented
                size="sm"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "all", label: t("model.modeAll") },
                  { value: "open", label: t("model.modeOpen") },
                ]}
              />
              {fill && (
                <p className={cx("mt-1 text-xs", openList && openList.length > 0 ? "text-fg-2" : "text-warn")}>
                  {openList && openList.length > 0 ? t("model.modeOpenHint", { open: openList.length, all: coderCount, who: coderNames }) : t("model.modeOpenNone", { who: coderNames })}
                  {keptOpen && <span className="block text-muted">{t("model.modeOpenKept")}</span>}
                </p>
              )}
            </Field>
          )}

          <Field label={t("model.extra")} hint={t("model.extraHint")}>
            <textarea
              value={extra}
              rows={2}
              spellCheck
              onChange={(e) => setExtra(e.target.value)}
              placeholder={t("model.extraPlaceholder")}
              className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </Field>

          <Field label={t("model.split")} hint={t("model.splitHint")}>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                size="sm"
                value={inParts ? "parts" : "whole"}
                onChange={(v) => setInParts(v === "parts")}
                options={[
                  { value: "parts", label: t("model.parts") },
                  { value: "whole", label: t("model.whole") },
                ]}
              />
              <span className="text-xs text-muted">
                {parts.length > 1 ? t("model.summary", { fragments: fragments.length, parts: parts.length }) : t("model.summaryOne", { fragments: fragments.length })}
              </span>
            </div>
          </Field>

          <section className={cx("rounded-xl border p-3", confirmed ? "border-ok/40 bg-ok/5" : "border-line bg-surface-2")}>
            <h4 className="flex items-center gap-1.5 text-[13px] font-semibold">
              <ShieldCheck className="size-4" />
              {t("model.pseudo")}
            </h4>
            <ul className="mt-1.5 flex flex-col gap-1 text-xs leading-relaxed text-fg-2">
              <li>{rules.length > 0 ? t("model.pseudoRules", { n: rules.length }) : t("model.pseudoNoRules")}</li>
              <li className={cx(snapshot && snapshot.details > 0 && "text-warn")}>
                {snapshot && snapshot.details > 0 ? t("model.pseudoDetails", { n: snapshot.details }) : t("model.pseudoClean")}{" "}
                {snapshot && snapshot.details > 0 && (
                  <button className="font-medium text-accent underline-offset-2 hover:underline" onClick={onCheck}>
                    {t("model.checkNow")}
                  </button>
                )}
              </li>
            </ul>
            <label className="mt-2.5 flex items-start gap-2 text-sm">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
              <span>{t("model.confirm")}</span>
            </label>
            {confirmedBefore === "same" && confirmed && <p className="mt-1 ml-6 text-xs text-muted">{t("model.confirmKept")}</p>}
            {confirmedBefore === "changed" && !confirmed && <p className="mt-1 ml-6 text-xs text-warn">{t("model.confirmChanged")}</p>}
          </section>

          <div className={cx("flex flex-col gap-3", !ready && "pointer-events-none opacity-50")} aria-disabled={!ready}>
            <Field label={t("model.how")}>
              <Segmented
                size="sm"
                value={how}
                onChange={setHow}
                options={[
                  { value: "paste", label: t("model.paste") },
                  { value: "attach", label: t("model.attach") },
                ]}
              />
            </Field>
            {how === "paste" ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs leading-relaxed text-muted">{texts.length > 1 ? t("model.pasteHint") : t("model.pasteHintOne")}</p>
                {texts.length > 1 && progress.answered.size > 0 && (
                  <Callout tone="ok">
                    {nextPart < 0
                      ? t("model.partsAllDone")
                      : t("model.partsNext", { done: [...progress.answered].filter((i) => todo[i]).sort((a, b) => a - b).map((i) => i + 1).join(", "), next: nextPart + 1 })}
                  </Callout>
                )}
                {texts.map((_, i) => (
                  <div key={i} className={cx("flex items-center gap-2 rounded-lg border px-3 py-1.5", !todo[i] ? "border-line opacity-60" : progress.answered.has(i) ? "border-ok/40 bg-ok/5" : "border-line")}>
                    {progress.answered.has(i) && <CheckCircle2 className="size-4 shrink-0 text-ok" aria-hidden />}
                    <span className="text-sm font-medium">{texts.length > 1 ? t("model.part", { i: i + 1 }) : t("model.partOne")}</span>
                    <span className="flex-1 truncate text-xs text-muted tabular-nums">
                      {!todo[i] ? (
                        t("model.partNothingOpen")
                      ) : progress.answered.has(i) ? (
                        <span className="font-medium text-ok">{t("model.partAnswered")}</span>
                      ) : progress.sent.has(i) ? (
                        t("model.partSent")
                      ) : (
                        partLabel(i)
                      )}
                    </span>
                    <Button
                      size="sm"
                      disabled={!ready || !todo[i]}
                      variant={copied === `part${i}` ? "soft" : texts.length > 1 && progress.answered.size > 0 && i === nextPart ? "primary" : "secondary"}
                      icon={copied === `part${i}` ? <Check className="size-3.5" /> : <ClipboardCopy className="size-3.5" />}
                      onClick={() => void copy(`part${i}`, partPaste(i), i)}
                    >
                      {copied === `part${i}` ? t("model.copied") : t("model.copy")}
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-xs leading-relaxed text-muted">{t("model.attachHint")}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={!ready}
                    variant={copied === "prompt" ? "soft" : "secondary"}
                    icon={copied === "prompt" ? <Check className="size-3.5" /> : <ClipboardCopy className="size-3.5" />}
                    onClick={() => void copy("prompt", prompt)}
                  >
                    {copied === "prompt" ? t("model.copied") : t("model.copyPrompt")}
                  </Button>
                  <Button size="sm" disabled={!ready} variant="secondary" icon={<FolderDown className="size-3.5" />} onClick={() => void save()}>
                    {texts.length > 1 ? t("model.saveFiles") : t("model.saveFile")}
                  </Button>
                </div>
              </div>
            )}
          </div>
          {!confirmed && <p className="-mt-1 text-xs text-muted">{t("model.confirmFirst")}</p>}

          {confirmed && (
            <details className="rounded-lg border border-line">
              <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-fg-2">
                {texts.length > 1 ? t("model.previewPart", { i: shownPart + 1 }) : t("model.preview")}
              </summary>
              {texts.length > 1 && (
                <div className="flex flex-wrap items-center gap-1 border-t border-line px-3 py-1.5">
                  {texts.map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setPreviewPart(i)}
                      aria-pressed={i === shownPart}
                      className={cx(
                        "rounded-md px-2 py-0.5 text-xs tabular-nums",
                        i === shownPart ? "bg-accent text-accent-fg" : "text-fg-2 hover:bg-surface-2",
                      )}
                    >
                      {t("model.part", { i: i + 1 })}
                    </button>
                  ))}
                </div>
              )}
              <textarea
                readOnly
                rows={12}
                value={how === "paste" ? partPaste(shownPart) : `${prompt}\n\n${texts[shownPart] ?? ""}`}
                className="block w-full resize-y border-t border-line bg-surface-2 px-3 py-2 font-mono text-[11px] leading-relaxed text-fg-2 outline-none"
              />
            </details>
          )}
        </div>
      )}

      {step === "answer" && (
        <div className="flex flex-col gap-3">
          {rounds.length === 0 ? (
            <Callout tone="warn">{t("model.noRound")}</Callout>
          ) : (
            <>
              <p className="text-sm text-fg-2">{t("model.answerHint")}</p>
              {canSecondCoder && (
                <Field label={t("model.readAs")} hint={effectiveAs === "coder" ? t("model.readAsCoderHint") : t("model.readAsProposalsHint")}>
                  <Segmented
                    size="sm"
                    value={effectiveAs}
                    onChange={setAs}
                    options={[
                      { value: "proposals", label: t("model.readAsProposals") },
                      { value: "coder", label: t("model.readAsCoder", { name: modelName }) },
                    ]}
                  />
                </Field>
              )}
              <Field label={t("model.usedModel")}>
                <TextInput value={usedModel} onChange={(e) => setUsedModel(e.target.value)} placeholder={t("model.usedModelPlaceholder")} className="h-8 text-sm" />
              </Field>
              <textarea
                value={answer}
                rows={10}
                spellCheck={false}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="F012 | … | …"
                className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-xs leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
              {mixed && foreign.length === 0 && <Callout tone="danger">{t("model.mixedRounds", { tags: [...new Set(tags.map((x) => `PT-${x.round.toUpperCase()}`))].join(", ") })}</Callout>}
              {foreign.length > 0 && (
                <Callout tone="danger">{t("model.foreignTag", { tag: foreign.map((x) => `PT-${x.round.toUpperCase()}-${x.part + 1}`).join(", ") })}</Callout>
              )}
              {read && untagged && (
                <Callout tone="warn">
                  <span className="block">{t("model.untagged", { name: project.name })}</span>
                  <label className="mt-2 flex items-center gap-2">
                    <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="size-4 accent-[var(--accent)]" />
                    {t("model.untaggedOk")}
                  </label>
                </Callout>
              )}
              {read && foreign.length === 0 && <AnswerSummary read={read} latest={rounds[rounds.length - 1]} asCoder={effectiveAs === "coder"} before={answeredParts(log, read.round)} />}
            </>
          )}
        </div>
      )}

      {step === "log" && <ModelLog log={log} />}
    </Dialog>
  );
}

function AnswerSummary({
  read,
  latest,
  asCoder,
  before,
}: {
  read: { result: ReadAnswer; round: Round };
  latest: Round;
  asCoder: boolean;
  /** Parts of this round read in with an earlier answer. */
  before: Set<number>;
}) {
  const t = useT();
  const { result, round } = read;
  const shownCount = asCoder ? result.proposals.filter((p) => p.code).length : result.proposals.length;
  const count = (kind: string) => result.problems.filter((p) => p.kind === kind);
  const todo = partsToCode(round);
  const all = round.parts.map((_, i) => i).filter((i) => todo[i]);
  const done = all.filter((i) => result.covered[i]);
  const earlier = all.filter((i) => !result.covered[i] && before.has(i));
  const missing = all.filter((i) => !result.covered[i] && !before.has(i));
  const list = (ix: number[]) => ix.map((i) => i + 1).join(", ");
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p>
        <strong>{shownCount > 0 ? t("model.found", { n: shownCount }) : t("model.nothing")}</strong>
        {result.known > 0 && <span className="text-muted"> · {t("model.known", { n: result.known })}</span>}
      </p>
      {round.id !== latest.id && <Callout tone="warn">{t("model.olderRound", { date: new Date(round.createdAt).toLocaleString() })}</Callout>}
      {result.newCodes.length > 0 && (
        <p className="text-xs text-fg-2">
          {t(asCoder ? "model.newCodesSkipped" : "model.newCodes", { list: result.newCodes.map((c) => `${c.name} (${c.count})`).join(", ") })}
        </p>
      )}
      {round.parts.length > 1 && (
        <p className="text-xs text-fg-2">
          {done.length > 0 && t("model.partsDone", { list: list(done) })} {earlier.length > 0 && t("model.partsBefore", { list: list(earlier) })}{" "}
          {missing.length > 0 && <span className="text-warn">{t("model.partsMissing", { list: list(missing) })}</span>}
        </p>
      )}
      {!result.ended && result.proposals.length > 0 && <Callout tone="warn">{t("model.notEnded")}</Callout>}
      {result.problems.length > 0 && (
        <details className="rounded-lg border border-line text-xs">
          <summary className="cursor-pointer px-3 py-1.5 text-fg-2">
            {[
              count("unread").length && t("model.unread", { n: count("unread").length }),
              count("unknownFragment").length && t("model.unknownFragment", { n: count("unknownFragment").length }),
              count("notCoded").length && t("model.notCoded", { n: count("notCoded").length }),
              count("alreadyCoded").length && t("model.alreadyCoded", { n: count("alreadyCoded").length }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </summary>
          <ul className="max-h-40 overflow-y-auto border-t border-line px-3 py-1.5 font-mono text-[11px] text-muted">
            {result.problems.map((p, i) => (
              <li key={i} className="truncate">
                {p.line}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

type T = ReturnType<typeof useT>;

/** What a log entry is, in words. */
function logLabel(t: T, e: ModelLogEntry): string {
  switch (e.kind) {
    case "package":
      return t("model.logPackage");
    case "answer":
      return t("model.logAnswer");
    case "accepted":
      return t("model.logAccepted", { n: e.n ?? 0 });
    case "rejected":
      return t("model.logRejected", { n: e.n ?? 0 });
    case "merged":
      return t("model.logMerged", { n: e.n ?? 0 });
    case "kept":
      return t(e.restored ? "model.logKeptRestored" : "model.logKept", { n: e.n ?? 0 });
    case "undone":
      return t("model.logUndone");
    case "cleared":
      return t("model.logCleared");
  }
}

/** Step 3: the log, newest first, with the text that was shared or pasted behind each line. */
function ModelLog({ log }: { log: ModelLogEntry[] }) {
  const t = useT();
  const newest = useMemo(() => [...log].reverse(), [log]);
  const locale = useApp((s) => s.settings.uiLanguage) === "nl" ? "nl-NL" : "en-GB";
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-fg-2">{t("model.logHint")}</p>
      {newest.length === 0 ? (
        <Callout>{t("model.logEmpty")}</Callout>
      ) : (
        <ul className="flex max-h-[55vh] flex-col gap-1.5 overflow-y-auto">
          {newest.map((e) => (
            <li key={e.id} className={cx("rounded-lg border px-3 py-2 text-xs", e.kind === "cleared" ? "border-danger/40 bg-danger/5" : "border-line")}>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className={cx("font-medium", e.kind === "cleared" ? "text-danger" : "text-fg")}>{logLabel(t, e)}</span>
                <span className="text-muted tabular-nums">{new Date(e.at).toLocaleString(locale)}</span>
                {e.round && <span className="font-mono text-[11px] text-muted">{t("model.logRound", { id: e.round.slice(0, 8) })}</span>}
                {e.model && <span className="rounded bg-surface-2 px-1.5 text-[11px] text-fg-2">{e.model}</span>}
              </div>
              {e.detail && <p className="mt-0.5 text-fg-2">{e.detail}</p>}
              {e.text && (
                <details className="mt-1">
                  <summary className="cursor-pointer text-[11px] text-accent">{t("model.logShow")}</summary>
                  <textarea
                    readOnly
                    rows={8}
                    value={e.text}
                    className="mt-1 block w-full resize-y rounded border border-line bg-surface-2 px-2 py-1.5 font-mono text-[11px] leading-relaxed text-fg-2 outline-none"
                  />
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
