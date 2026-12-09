// Building one codebook for the whole study with a language model (see lib/codebookBuild): a
// package with the codebook as it stands (no transcript text), the model's answer read back as a
// proposed codebook with where each code goes, and, when accepted, merges and renames in every
// interview, undone from the toast.

import { Check, ClipboardCopy, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Callout, cx, Dialog, Field, Segmented, TextInput } from "@/components/ui";
import { remapInStudy, restoreInterviews } from "@/components/MergeCodes";
import { anonymizeText, mergeRules } from "@/lib/anonymize";
import { coderOf } from "@/lib/agreement";
import { api, errorMessage } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { applyCodebookPlan, buildCodebookPackage, planCodebook, readCodebookAnswer, type BuildInterview } from "@/lib/codebookBuild";
import { codeColor, codeLabel } from "@/lib/coding";
import { useT } from "@/lib/i18n";
import { participantCodes } from "@/lib/interviews";
import { useApp } from "@/lib/store";
import type { Code, Project, ProjectExtras, Study } from "@/lib/types";

const AREA =
  "w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20";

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
  const [step, setStep] = useState<"package" | "answer">("package");
  const contextKey = `pt.coding.context:${study.id}`;
  const usedModelKey = "pt.coding.usedModel";
  const [context, setContext] = useState("");
  const [usedModel, setUsedModel] = useState("");
  const [answer, setAnswer] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setStep("package");
    setContext(localStorage.getItem(contextKey) ?? "");
    setUsedModel(localStorage.getItem(usedModelKey) ?? "");
    setAnswer("");
    setCopied(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => setCopied(false), [context]);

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
    () => (open ? buildCodebookPackage({ lang, codes, interviews, context, rules: study.pseudonyms }) : ""),
    [open, lang, codes, interviews, context, study.pseudonyms],
  );

  const copy = async () => {
    localStorage.setItem(contextKey, context);
    try {
      await copyText(text);
      setCopied(true);
    } catch (e) {
      useApp.getState().toast(errorMessage(e), "error");
    }
  };

  const read = useMemo(() => (answer.trim() ? readCodebookAnswer(answer, codes) : null), [answer, codes]);
  const plan = useMemo(() => (read ? planCodebook(read, codes, use) : null), [read, codes, usage]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => new Map(codes.map((c) => [c.id, c])), [codes]);
  const placed = read ? read.mapping.size : 0;

  const apply = async () => {
    if (!plan || plan.items.length === 0) return;
    setBusy(true);
    const { putStudy, toast, bumpLibrary } = useApp.getState();
    const before = codes;
    const model = usedModel.trim();
    localStorage.setItem(usedModelKey, model);
    const date = new Date().toLocaleDateString(lang === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
    try {
      const { codes: next, merges } = applyCodebookPlan(codes, plan, (names) =>
        t(model ? "build.noteModel" : "build.note", { date, model, names: names.join(", ") }),
      );
      putStudy({ ...study, codes: next });
      putStudy(await api.updateStudy(study.id, { codes: next }));
      const { before: changed, moved } = await remapInStudy(study.id, merges);
      bumpLibrary();
      onClose();
      toast(t("build.done", { n: next.length, m: moved }), "ok", {
        label: t("merge.undo"),
        run: () =>
          void (async () => {
            putStudy(await api.updateStudy(study.id, { codes: before }));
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

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t("build.title")}
      description={t("build.description")}
      width={640}
      footer={
        step === "package" ? (
          <>
            <Button variant="ghost" onClick={onClose}>
              {t("common.close")}
            </Button>
            <Button variant="primary" onClick={() => setStep("answer")}>
              {t("model.stepAnswer")}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" disabled={busy} onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" icon={<Sparkles className="size-4" />} loading={busy} disabled={!plan || plan.items.length === 0} onClick={() => void apply()}>
              {t("build.apply")}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <Segmented
          size="sm"
          value={step}
          onChange={setStep}
          options={[
            { value: "package", label: t("model.stepPackage") },
            { value: "answer", label: t("model.stepAnswer") },
          ]}
        />
        {step === "package" ? (
          <>
            <Callout>{t("build.what")}</Callout>
            {interviews.length < 2 && <Callout tone="warn">{t("build.fewInterviews")}</Callout>}
            <p className="text-sm text-fg-2">
              {t("build.counts", { codes: codes.length, n: interviews.length, list: interviews.map((iv) => `${iv.label} (${iv.codings.length})`).join(", ") })}
            </p>
            <Field label={t("model.context")}>
              <textarea value={context} rows={2} spellCheck onChange={(e) => setContext(e.target.value)} placeholder={t("model.contextPlaceholder")} className={AREA} />
            </Field>
            <div className="flex items-center gap-2">
              <Button variant="secondary" icon={copied ? <Check className="size-4" /> : <ClipboardCopy className="size-4" />} disabled={codes.length === 0} onClick={() => void copy()}>
                {copied ? t("model.copied") : t("build.copy")}
              </Button>
              <span className="text-xs text-muted">{t("build.copyHint")}</span>
            </div>
            <details className="rounded-lg border border-line text-xs">
              <summary className="cursor-pointer px-3 py-1.5 text-fg-2">{t("model.preview")}</summary>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap border-t border-line px-3 py-2 font-mono text-[11px] leading-relaxed text-fg-2">{text}</pre>
            </details>
          </>
        ) : (
          <>
            <p className="text-sm text-fg-2">{t("build.answerHint")}</p>
            <Field label={t("build.usedModel")}>
              <TextInput value={usedModel} onChange={(e) => setUsedModel(e.target.value)} placeholder={t("model.usedModelPlaceholder")} className="h-8 text-sm" />
            </Field>
            <textarea
              value={answer}
              rows={8}
              spellCheck={false}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="CODE | … | …"
              className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-xs leading-relaxed text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
            {read && plan && (
              <div className="flex flex-col gap-2 text-sm">
                <p>
                  <strong>{t("build.found", { n: plan.items.length, k: plan.items.filter((i) => !i.code.sub).length })}</strong>
                  <span className="text-muted"> · {t("build.placed", { n: placed, total: codes.length })}</span>
                </p>
                {!read.ended && plan.items.length > 0 && <Callout tone="warn">{t("model.notEnded")}</Callout>}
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
                        {item.code.description && <p className="mt-0.5 text-xs text-fg-2">{item.code.description}</p>}
                        {item.code.implied && <p className="mt-0.5 text-xs text-warn">{t("build.implied")}</p>}
                        {item.sources.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-muted">
                            {t("build.from")} {item.sources.map((id) => `${codeLabel(byId.get(id) as Code, codes)} (${use(id)})`).join(", ")}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {plan.kept.length > 0 && (
                  <Callout tone="warn">{t("build.kept", { list: plan.kept.map((c) => `${codeLabel(c, codes)} (${use(c.id)})`).join(", ") })}</Callout>
                )}
                {plan.dropped.length > 0 && <p className="text-xs text-fg-2">{t("build.dropped", { list: plan.dropped.map((c) => codeLabel(c, codes)).join(", ") })}</p>}
                {read.problems.length > 0 && (
                  <details className="rounded-lg border border-line text-xs">
                    <summary className="cursor-pointer px-3 py-1.5 text-fg-2">{t("build.problems", { n: read.problems.length })}</summary>
                    <ul className="max-h-40 overflow-y-auto border-t border-line px-3 py-1.5 font-mono text-[11px] text-muted">
                      {read.problems.map((p, i) => (
                        <li key={i} className="truncate">
                          {p}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <p className="text-xs text-muted">{t("build.undoHint")}</p>
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
