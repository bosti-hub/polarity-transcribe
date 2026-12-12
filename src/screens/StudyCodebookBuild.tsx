// Building one codebook for the whole study with a language model (see lib/codebookBuild), in
// three steps: a package with the codebook as it stands (no transcript text), the model's answer
// pasted back, and a check of what it would do (with what is missing called out, and applying
// held back when the answer has no descriptions). When accepted: merges and renames in every
// interview, logged in the codebook log, undone from the toast. An answer that was applied before
// can still give its descriptions.
//
// The numbers C01… of an answer mean the codes in the order the package had. The package names
// itself ("Kenmerk: CB-…", lib/packageRef) and its numbering is remembered, so an answer is read
// with the numbering of its own package; an answer to an unknown package, one that names numbers
// the package did not have, one whose numbers contradict the names, an untagged one after the
// codebook changed, and one applied before are never carried out (descriptions can still be taken).

import { AlertTriangle, Check, ClipboardCopy, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Callout, cx, Dialog, Field, TextInput } from "@/components/ui";
import { remapInStudy, restoreInterviews } from "@/components/MergeCodes";
import { anonymizeText, mergeRules } from "@/lib/anonymize";
import { coderOf } from "@/lib/agreement";
import { api, errorMessage } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import {
  appliedBefore,
  applyCodebookPlan,
  BUILD_REF,
  buildCodebookPackage,
  codebookNumbering,
  codebookRef,
  describedExisting,
  numberingConflicts,
  planCodebook,
  readCodebookAnswer,
  type BuildInterview,
} from "@/lib/codebookBuild";
import { bindAnswer, rememberedPackages, rememberPackage } from "@/lib/packageRef";
import { codeColor, codeLabel } from "@/lib/coding";
import { useT } from "@/lib/i18n";
import { participantCodes } from "@/lib/interviews";
import { useApp } from "@/lib/store";
import type { Code, Project, ProjectExtras, Study } from "@/lib/types";

const AREA =
  "w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20";

type Step = "package" | "answer" | "review";

export function StudyCodebookBuild({
  open,
  onClose,
  study,
  items,
}: {
  open: boolean;
  onClose: () => void;
  study: Study;
  items: { project: Project; extras: ProjectExtras }[];
}) {
  const t = useT();
  const lang = useApp((s) => s.settings.uiLanguage);
  const me = useApp((s) => s.settings.coderName) || t("coding.me");
  const codes = useMemo(() => study.codes ?? [], [study.codes]);
  const [step, setStep] = useState<Step>("package");
  const contextKey = `pt.coding.context:${study.id}`;
  const usedModelKey = "pt.coding.usedModel";
  const [context, setContext] = useState("");
  const [usedModel, setUsedModel] = useState("");
  const [answer, setAnswer] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [anyway, setAnyway] = useState(false);
  const [replace, setReplace] = useState(false);
  const [forceBuild, setForceBuild] = useState(false);
  const pasted = useRef(false);
  useEffect(() => {
    if (!open) return;
    setStep("package");
    setContext(localStorage.getItem(contextKey) ?? "");
    setUsedModel(localStorage.getItem(usedModelKey) ?? "");
    setAnswer("");
    setCopied(false);
    setAnyway(false);
    setReplace(false);
    setForceBuild(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => setCopied(false), [context]);
  useEffect(() => setForceBuild(false), [answer]);

  // The interviews with codings of the researcher's own (a second coder's layer is left out).
  const interviews = useMemo((): (BuildInterview & { id: string })[] => {
    const seen = new Map<string, number>();
    return items
      .map(({ project, extras }, i) => {
        const codings = (extras.codings ?? []).filter((c) => coderOf(c, me) === me);
        let label = anonymizeText(participantCodes(project, study), study.pseudonyms) || `${t("build.interview")} ${i + 1}`;
        const n = (seen.get(label) ?? 0) + 1;
        seen.set(label, n);
        if (n > 1) label = `${label} (${n})`;
        return { id: project.id, label, codings, proposals: extras.proposals ?? [], rules: mergeRules(extras.anonymize ?? [], study.pseudonyms) };
      })
      .filter((iv) => iv.codings.length > 0);
  }, [items, study, me, t]);

  // How often each code is used by anyone (every coder, and waiting proposals): which code of a
  // group is kept, and whether a code the model left out may go.
  const usage = useMemo(() => {
    const m = new Map<string, number>();
    for (const { extras } of items) for (const c of [...(extras.codings ?? []), ...(extras.proposals ?? [])]) m.set(c.code, (m.get(c.code) ?? 0) + 1);
    return m;
  }, [items]);
  const use = (id: string) => usage.get(id) ?? 0;

  const text = useMemo(
    // Every interview's rules and the study's, as the study's exports use them: a code named after
    // someone in one interview must not show the name next to the pseudonym of another.
    () => (open ? buildCodebookPackage({ lang, codes, interviews, context, rules: mergeRules(items.flatMap((i) => i.extras.anonymize ?? []), study.pseudonyms) }) : ""),
    [open, lang, codes, interviews, context, items, study.pseudonyms],
  );

  // The numbering of this package, remembered whenever it can have been copied.
  const storeKey = `pt.build.packages:${study.id}`;
  const numbering = useMemo(() => codebookNumbering(codes), [codes]);
  const ref = useMemo(() => codebookRef(codes), [codes]);
  const remember = () => rememberPackage(storeKey, ref, numbering);
  const locale = lang === "nl" ? "nl-NL" : "en-GB";
  const when = (at: number) => new Date(at).toLocaleString(locale, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

  const copy = async () => {
    localStorage.setItem(contextKey, context);
    try {
      await copyText(text);
      remember();
      setCopied(true);
      setStep("answer");
    } catch (e) {
      useApp.getState().toast(errorMessage(e), "error");
    }
  };

  // Which package the answer belongs to, and so what its numbers mean.
  const binding = useMemo(
    () => (answer.trim() ? bindAnswer(answer, BUILD_REF, { ref, items: numbering }, rememberedPackages(storeKey)) : null),
    [answer, ref, numbering, storeKey],
  );
  const read = useMemo(() => (binding && "items" in binding ? readCodebookAnswer(answer, codes, binding.items) : null), [binding, answer, codes]);
  const latest = useMemo(() => (open ? rememberedPackages(storeKey)[0] : undefined), [open, storeKey, copied]); // eslint-disable-line react-hooks/exhaustive-deps
  const appliedAt = useMemo(() => (answer.trim() ? appliedBefore(answer, study.codebookLog ?? []) : null), [answer, study.codebookLog]);
  const conflicts = useMemo(() => (read ? numberingConflicts(read, codes) : []), [read, codes]);
  const conflictList = conflicts
    .slice(0, 3)
    .map(({ code, to }) => t("build.goesTo", { code: codeLabel(code, codes), to: to.sub ? `${to.main} / ${to.sub}` : to.main }))
    .join("; ");
  const refBlock =
    binding?.status === "unknown" ? t("build.foreignRef", { ref: binding.refs.join(", ") }) : binding?.status === "several" ? t("build.severalRefs", { refs: binding.refs.join(", ") }) : null;
  // Reasons not to carry the answer out: its numbers may mean other codes than it meant.
  const blockers: string[] = [];
  if (refBlock) blockers.push(refBlock);
  if (read && binding && "items" in binding) {
    if (read.beyond.length > 0) blockers.push(t("build.beyond", { list: numberList(read.beyond, binding.items.length), n: binding.items.length }));
    if (binding.status === "none" && latest && latest.ref !== ref) blockers.push(t("build.changedSince", { when: when(latest.at) }));
    if (binding.status === "none" && conflicts.length >= 2) blockers.push(t("build.conflicts", { list: conflictList }));
    if (appliedAt) blockers.push(t("build.appliedBefore", { when: when(appliedAt) }));
  }
  const plan = useMemo(() => (read ? planCodebook(read, codes, use) : null), [read, codes, usage]); // eslint-disable-line react-hooks/exhaustive-deps
  // The same codebook as now: the answer was applied before (only its descriptions are new).
  const existing = useMemo(() => (read ? describedExisting(read, codes) : null), [read, codes]);
  const byId = useMemo(() => new Map(codes.map((c) => [c.id, c])), [codes]);
  // Pasting an answer that can be read goes on to the check by itself.
  useEffect(() => {
    if (pasted.current && read && read.codes.length > 0) setStep("review");
    pasted.current = false;
  }, [read]);

  const defined = read ? read.codes.filter((c) => !c.implied) : [];
  const described = read ? read.codes.filter((c) => c.description.trim()).length : 0;
  const total = read ? read.codes.length : 0;
  const placed = read ? read.mapping.size : 0;
  const noDescriptions = total > 0 && described === 0;
  const already = !!existing?.similar && !forceBuild;
  const toFill = existing ? existing.matches.filter((m) => !m.code.description.trim()) : [];
  const toReplace = existing ? existing.matches.filter((m) => m.code.description.trim() && m.code.description.trim() !== m.description) : [];

  const finish = () => {
    localStorage.setItem(usedModelKey, usedModel.trim());
    // The next round in each interview applies this codebook (not open coding).
    localStorage.setItem(`pt.coding.fresh:${study.id}`, "0");
  };

  const apply = async () => {
    if (!plan || plan.items.length === 0 || blockers.length > 0) return;
    setBusy(true);
    const { putStudy, toast, bumpLibrary } = useApp.getState();
    const before = codes;
    const model = usedModel.trim();
    finish();
    const date = new Date().toLocaleDateString(lang === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
    try {
      const { codes: next, merges } = applyCodebookPlan(codes, plan, (names) =>
        t(model ? "build.noteModel" : "build.note", { date, model, names: names.join(", ") }),
      );
      putStudy({ ...study, codes: next });
      putStudy(
        await api.updateStudy(study.id, { codes: next, codebookEvent: { kind: "built", model, text: answer.trim(), package: text, before: codes.length, n: next.length } }),
      );
      const { before: changed, moved } = await remapInStudy(study.id, merges);
      bumpLibrary();
      onClose();
      toast(t("build.done", { n: next.length, m: moved }), "ok", {
        label: t("merge.undo"),
        run: () =>
          void (async () => {
            putStudy(await api.updateStudy(study.id, { codes: before, codebookEvent: { kind: "undone", from: "built" } }));
            await restoreInterviews(changed);
            useApp.getState().bumpLibrary();
            useApp.getState().toast(t("build.undone"), "info");
          })().catch((e) => useApp.getState().toast(errorMessage(e), "error")),
      });
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  /** An answer applied before: only its descriptions, for codes without one (or all, when asked). */
  const takeDescriptions = async () => {
    const list = replace ? [...toFill, ...toReplace] : toFill;
    if (list.length === 0) return;
    setBusy(true);
    const { putStudy, toast } = useApp.getState();
    const before = codes;
    finish();
    try {
      const next = codes.map((c) => {
        const m = list.find((x) => x.code.id === c.id);
        return m ? { ...c, description: m.description } : c;
      });
      putStudy({ ...study, codes: next });
      putStudy(await api.updateStudy(study.id, { codes: next, codebookEvent: { kind: "descriptions", model: usedModel.trim(), text: answer.trim(), n: list.length } }));
      onClose();
      toast(t("build.descriptionsDone", { n: list.length }), "ok", {
        label: t("merge.undo"),
        run: () =>
          void api
            .updateStudy(study.id, { codes: before, codebookEvent: { kind: "undone", from: "descriptions" } })
            .then((s) => {
              putStudy(s);
              useApp.getState().toast(t("build.undone"), "info");
            })
            .catch((e) => useApp.getState().toast(errorMessage(e), "error")),
      });
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const steps: { value: Step; label: string; enabled: boolean }[] = [
    { value: "package", label: t("build.step1"), enabled: true },
    { value: "answer", label: t("build.step2"), enabled: true },
    { value: "review", label: t("build.step3"), enabled: !!read && total > 0 },
  ];

  const footer =
    step === "package" ? (
      <>
        <Button variant="ghost" onClick={onClose}>
          {t("common.close")}
        </Button>
        <Button variant="secondary" onClick={() => setStep("answer")}>
          {t("build.haveAnswer")}
        </Button>
      </>
    ) : step === "answer" ? (
      <>
        <Button variant="ghost" onClick={() => setStep("package")}>
          {t("common.back")}
        </Button>
        <Button variant="primary" disabled={!read || total === 0} onClick={() => setStep("review")}>
          {t("build.check")}
        </Button>
      </>
    ) : (
      <>
        <Button variant="ghost" disabled={busy} onClick={() => setStep("answer")}>
          {t("common.back")}
        </Button>
        {already && blockers.length === 0 && (
          <Button variant="ghost" disabled={busy} onClick={() => setForceBuild(true)}>
            {t("build.alreadyApply")}
          </Button>
        )}
        {already ? (
          <Button variant="primary" icon={<Check className="size-4" />} loading={busy} disabled={(replace ? toFill.length + toReplace.length : toFill.length) === 0} onClick={() => void takeDescriptions()}>
            {t("build.takeDescriptions", { n: replace ? toFill.length + toReplace.length : toFill.length })}
          </Button>
        ) : (
          <Button variant="primary" icon={<Sparkles className="size-4" />} loading={busy} disabled={!plan || plan.items.length === 0 || blockers.length > 0 || (noDescriptions && !anyway)} onClick={() => void apply()}>
            {t("build.apply")}
          </Button>
        )}
      </>
    );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()} title={t("build.title")} description={t("build.description")} width={680} footer={footer}>
      <div className="flex flex-col gap-4">
        <ol className="flex items-center gap-1.5 text-[13px]" aria-label={t("build.steps")}>
          {steps.map((s, i) => {
            const at = steps.findIndex((x) => x.value === step);
            return (
              <li key={s.value} className="flex items-center gap-1.5">
                {i > 0 && <span className="h-px w-5 bg-line-strong" />}
                <button
                  type="button"
                  disabled={!s.enabled}
                  aria-current={step === s.value ? "step" : undefined}
                  onClick={() => setStep(s.value)}
                  className={cx(
                    "flex items-center gap-1.5 rounded-full px-2.5 py-1 disabled:opacity-40",
                    step === s.value ? "bg-accent-soft font-semibold text-accent" : "text-fg-2 hover:bg-surface-3",
                  )}
                >
                  <span
                    className={cx(
                      "flex size-5 items-center justify-center rounded-full text-[11px] font-semibold",
                      i < at ? "bg-ok text-white" : step === s.value ? "bg-accent text-white" : "bg-surface-3 text-fg-2",
                    )}
                  >
                    {i < at ? <Check className="size-3" /> : i + 1}
                  </span>
                  {s.label}
                </button>
              </li>
            );
          })}
        </ol>

        {step === "package" && (
          <>
            <Callout>{t("build.what")}</Callout>
            {interviews.length < 2 && <Callout tone="warn">{t("build.fewInterviews")}</Callout>}
            <p className="text-sm text-fg-2">
              {t("build.counts", {
                codes: codes.length,
                n: interviews.length,
                list: interviews.map((iv) => t("build.interviewCount", { label: iv.label, n: iv.codings.length })).join(", "),
              })}
            </p>
            <Field label={t("model.context")} hint={t("build.contextHint")}>
              <textarea value={context} rows={2} spellCheck onChange={(e) => setContext(e.target.value)} placeholder={t("model.contextPlaceholder")} className={AREA} />
            </Field>
            <div className="flex items-center gap-2">
              <Button variant="primary" icon={copied ? <Check className="size-4" /> : <ClipboardCopy className="size-4" />} disabled={codes.length === 0} onClick={() => void copy()}>
                {copied ? t("model.copied") : t("build.copy")}
              </Button>
              <span className="text-xs text-muted">{t("build.copyHint")}</span>
            </div>
            <details className="rounded-lg border border-line text-xs" onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && remember()}>
              <summary className="cursor-pointer px-3 py-1.5 text-fg-2">{t("model.preview")}</summary>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap border-t border-line px-3 py-2 font-mono text-[11px] leading-relaxed text-fg-2">{text}</pre>
            </details>
          </>
        )}

        {step === "answer" && (
          <>
            {copied && <Callout tone="ok">{t("build.copiedNext")}</Callout>}
            <Field label={t("build.answer")} hint={t("build.answerHint")}>
              <textarea
                value={answer}
                rows={10}
                spellCheck={false}
                autoFocus
                aria-label={t("build.answer")}
                onPaste={() => (pasted.current = true)}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={t("build.placeholder")}
                className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-xs leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </Field>
            {refBlock && <Blocked reasons={[refBlock]} />}
            {read && total === 0 && <Callout tone="warn">{t("build.nothingRead")}</Callout>}
            <Field label={t("build.usedModel")}>
              <TextInput value={usedModel} onChange={(e) => setUsedModel(e.target.value)} placeholder={t("model.usedModelPlaceholder")} className="h-8 text-sm" />
            </Field>
          </>
        )}

        {step === "review" && read && plan && (
          <div className="flex flex-col gap-3 text-sm">
            {already ? (
              <>
                <Callout>{t("build.already", { n: codes.length })}</Callout>
                <ul className="flex flex-col gap-1">
                  <Health ok={toFill.length > 0 || toReplace.length > 0} text={toFill.length > 0 ? t("build.fill", { n: toFill.length }) : t("build.fillNone")} />
                  {toReplace.length > 0 && <Health ok text={t("build.differ", { n: toReplace.length })} />}
                </ul>
                {toReplace.length > 0 && (
                  <label className="flex items-center gap-2 text-[13px]">
                    <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="size-4 accent-[var(--accent)]" />
                    {t("build.replace", { n: toReplace.length })}
                  </label>
                )}
              </>
            ) : blockers.length > 0 ? (
              <Blocked reasons={blockers} />
            ) : (
              <>
                <ul className="flex flex-col gap-1">
                  {binding?.status === "current" && <Health ok text={t("build.refCurrent")} />}
                  {binding?.status === "earlier" && <Health ok text={t("build.refEarlier", { when: when(binding.at) })} />}
                  {binding?.status === "none" && <Health ok={false} text={t("build.refNone")} />}
                  {read.gone.length > 0 && <Health ok={false} text={t("build.gone", { n: read.gone.length })} />}
                  {conflicts.length === 1 && <Health ok={false} text={t("build.conflict", { list: conflictList })} />}
                  <Health ok text={t("build.found", { n: total, k: plan.items.filter((i) => !i.code.sub).length })} />
                  <Health ok={placed === codes.length} text={t("build.placed", { n: placed, total: codes.length })} />
                  <Health ok={described === total} bad={described === 0} text={t("build.described", { n: described, total })} />
                  {total - defined.length > 0 && <Health ok={false} text={t("build.impliedCount", { n: total - defined.length })} />}
                  {read.problems.length > 0 && <Health ok={false} text={t("build.problems", { n: read.problems.length })} />}
                  {!read.ended && <Health ok={false} text={t("build.notEnded")} />}
                </ul>
                {noDescriptions && (
                  <Callout tone="warn">
                    <span className="block">{t("build.noDescriptions")}</span>
                    <label className="mt-2 flex items-center gap-2">
                      <input type="checkbox" checked={anyway} onChange={(e) => setAnyway(e.target.checked)} className="size-4 accent-[var(--accent)]" />
                      {t("build.anyway")}
                    </label>
                  </Callout>
                )}
                {read.problems.length > 0 && (
                  <div className="rounded-lg border border-line text-xs">
                    <p className="border-b border-line px-3 py-1.5 text-fg-2">{t("build.problemsHint")}</p>
                    <ul className="max-h-32 overflow-y-auto px-3 py-1.5 font-mono text-[11px] text-muted">
                      {read.problems.map((p, i) => (
                        <li key={i} className="truncate">
                          {p}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line">
                  {plan.items.map((item) => {
                    const keep = item.keep ? byId.get(item.keep) : undefined;
                    return (
                      <li key={item.code.key} className={cx("px-3 py-2", item.code.sub && "pl-8")}>
                        <div className="flex items-center gap-2">
                          {keep && <span className="size-2.5 shrink-0 rounded-full" style={{ background: codeColor(keep) }} />}
                          <span className={cx("min-w-0 flex-1", !item.code.sub && "font-semibold")}>{item.code.sub || item.code.main}</span>
                          {item.sources.length === 0 && <span className="shrink-0 rounded bg-accent-soft px-1.5 text-[11px] text-accent">{t("build.new")}</span>}
                        </div>
                        {item.code.description ? (
                          <p className="mt-0.5 text-xs text-fg-2">{item.code.description}</p>
                        ) : (
                          <p className="mt-0.5 text-xs text-warn">{item.code.implied ? t("build.implied") : t("build.noDescription")}</p>
                        )}
                        {item.sources.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-muted">
                            {t("build.from")} {item.sources.map((id) => `${codeLabel(byId.get(id) as Code, codes)} (${use(id)})`).join(", ")}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {plan.kept.length > 0 && <Callout tone="warn">{t("build.kept", { list: plan.kept.map((c) => `${codeLabel(c, codes)} (${use(c.id)})`).join(", ") })}</Callout>}
                {plan.dropped.length > 0 && <p className="text-xs text-fg-2">{t("build.dropped", { list: plan.dropped.map((c) => codeLabel(c, codes)).join(", ") })}</p>}
                <p className="text-xs text-muted">{t("build.undoHint")}</p>
              </>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** Why an answer is not carried out, and what to do instead. */
function Blocked({ reasons }: { reasons: string[] }) {
  const t = useT();
  return (
    <Callout tone="danger">
      <span className="block font-medium">{t("build.blocked")}</span>
      <ul className="mt-1 list-disc pl-5">
        {reasons.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
      <span className="mt-2 block">{t("build.blockedHint")}</span>
    </Callout>
  );
}

/** "C25–C40" for a run of numbers, else "C07, C09". */
function numberList(numbers: number[], total: number): string {
  const c = (n: number) => `C${String(n).padStart(Math.max(2, String(total).length), "0")}`;
  const run = numbers.every((n, i) => i === 0 || n === numbers[i - 1] + 1);
  return run && numbers.length > 2 ? `${c(numbers[0])}–${c(numbers[numbers.length - 1])}` : numbers.map(c).join(", ");
}

/** One line of the check: fine, worth a look, or a problem. */
function Health({ ok, bad, text }: { ok: boolean; bad?: boolean; text: string }) {
  return (
    <li className="flex items-start gap-2">
      {ok ? (
        <Check className="mt-0.5 size-4 shrink-0 text-ok" />
      ) : bad ? (
        <X className="mt-0.5 size-4 shrink-0 text-danger" />
      ) : (
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
      )}
      <span className={cx(!ok && bad && "font-medium text-danger")}>{text}</span>
    </li>
  );
}
