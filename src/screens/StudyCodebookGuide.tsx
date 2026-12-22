// The way to one codebook for a study, as steps that follow from where the study is (not a wizard
// to click through: the steps take days, in other screens). Code each interview openly; build one
// codebook with a language model; check the descriptions; code each interview again with that
// codebook, the whole interview; then let that coding replace the earlier model coding, as a
// researcher coding by hand would code everything again with the final codebook. Each step says
// how far it is and has a button for what to do next. Folded away, or hidden for a study that
// works differently. In a study without a language model (the default) the steps are those of
// coding by hand.

import { Check, ChevronDown, ChevronRight, GitMerge, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { Button, cx, Select } from "@/components/ui";
import { mergeStudyCodes } from "@/components/MergeCodes";
import { changeCoding } from "@/lib/codingEdit";
import { api, errorMessage } from "@/lib/api";
import { answeredParts, appendLog, codeLabel, codeTree, completeRound, laterCodes, olderLayers, roundUndone, withoutLayers } from "@/lib/coding";
import { lastBuilt, sinceCleared } from "@/lib/codebookLog";
import { HelpLink } from "@/help/HelpLink";
import { useT } from "@/lib/i18n";
import { participantCodes } from "@/lib/interviews";
import { useApp } from "@/lib/store";
import type { Code, Project, ProjectExtras, Study } from "@/lib/types";

type GuideState = "open" | "folded" | "hidden";

export const guideKey = (studyId: string) => `pt.guide.codebook:${studyId}`;

export function readGuide(studyId: string): GuideState | null {
  const v = localStorage.getItem(guideKey(studyId));
  return v === "open" || v === "folded" || v === "hidden" ? v : null;
}

export function CodebookGuide({
  model,
  total,
  study,
  items,
  onBuild,
  onShowUndescribed,
  onHide,
}: {
  /** The steps with a language model, or those for coding by hand. */
  model: boolean;
  /** All the study's interviews, also those without a transcript yet (`items` has the others). */
  total: number;
  study: Study;
  items: { project: Project; extras: ProjectExtras }[];
  onBuild: () => void;
  onShowUndescribed: () => void;
  onHide: () => void;
}) {
  const t = useT();
  const lang = useApp((s) => s.settings.uiLanguage);
  const codes = study.codes ?? [];
  const coded = items.filter((i) => (i.extras.codings?.length ?? 0) > 0);
  const built = lastBuilt(study.codebookLog, codes);
  const undescribed = codes.filter((c) => !c.description.trim()).length;
  // What happened to this codebook: nothing from before every code was deleted.
  const bookLog = sinceCleared(study.codebookLog);
  // Coded again after the codebook was built (or got its descriptions): an answer read in a
  // round with the codebook (not an open one).
  const since = Math.max(built?.at ?? 0, ...bookLog.filter((e) => e.kind === "descriptions").map((e) => e.at));
  const filled = (extras: ProjectExtras) => {
    const log = extras.modelLog ?? [];
    return log.some((e) => {
      if ((e.kind !== "accepted" && e.kind !== "answer") || e.at <= since || roundUndone(log, e.round ?? "")) return false;
      const round = extras.rounds?.find((r) => r.id === e.round);
      // Every part of the interview, not only the first one answered.
      return !round || (!round.fresh && answeredParts(log, round).size >= round.parts.length);
    });
  };
  // Step 5: per interview, the complete round with the codebook and the older model layers it can
  // replace. "replace" when it is ready, "waiting" while parts or proposals are open; an interview
  // without older model layers (or that was filled in rather than coded again) has nothing to do.
  const replacing = (extras: ProjectExtras) => {
    const complete = completeRound(extras, since);
    const older = complete ? olderLayers(extras.codings ?? [], extras.rounds ?? [], complete.round) : [];
    const state: "replace" | "waiting" | "none" = !complete || older.length === 0 ? "none" : complete.ready ? "replace" : "waiting";
    return { complete, older, state, n: older.reduce((a, l) => a + l.codings, 0), kept: (extras.codings ?? []).filter((c) => complete && c.round === complete.round.id).length };
  };
  const toReplace = coded.filter((i) => replacing(i.extras).state !== "none");
  // Codes that came in after an interview was coded with the codebook, used elsewhere but not there.
  const later = built ? laterCodes(codes, study.codebookLog ?? [], coded.map((i) => ({ id: i.project.id, extras: i.extras })), since) : new Map<string, { code: Code; usedIn: string[] }[]>();
  const laterCount = [...later.values()].reduce((n, l) => n + l.length, 0);
  const described = codes.length > 0 && undescribed === 0;
  // By hand: put in order once codes have a main code, or were merged or moved. A flat list that
  // needs neither counts once the other steps are done, or this step would stay open for good.
  const merges = bookLog.filter((e) => e.kind === "merged").length - bookLog.filter((e) => e.kind === "undone" && e.from === "merged").length;
  const ordered = codes.length > 0 && (codes.some((c) => c.parent) || merges > 0 || bookLog.some((e) => e.kind === "moved") || (described && coded.length >= total));
  const byHand = [coded.length >= 2, ordered, described, ordered && described && coded.length >= total];
  const done = !model ? byHand : [
    coded.length >= 2,
    !!built,
    !!built && codes.length > 0 && undescribed === 0,
    !!built && coded.length > 0 && coded.every((i) => filled(i.extras)) && laterCount === 0,
    !!built && coded.length > 0 && coded.every((i) => filled(i.extras)) && toReplace.length === 0,
  ];
  const now = done.indexOf(false);
  const [state, setState] = useState<GuideState>(() => readGuide(study.id) ?? (now === -1 ? "folded" : "open"));
  const set = (s: GuideState) => {
    localStorage.setItem(guideKey(study.id), s);
    setState(s);
    if (s === "hidden") onHide();
  };
  const label = (p: Project) => participantCodes(p, study) || p.name;
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A code that came in later, being merged: "project:code", and the code it goes into.
  const [merging, setMerging] = useState<{ key: string; into: string } | null>(null);
  const nameOf = (id: string) => {
    const p = items.find((i) => i.project.id === id)?.project;
    return p ? label(p) : "";
  };

  /** Note in the codebook log that the interview was checked for a code that came in later, or left. */
  const settle = async (project: Project, code: Code, kind: "checked" | "left") => {
    const { putStudy, toast } = useApp.getState();
    const names = [codeLabel(code, codes), label(project)];
    setBusy(true);
    try {
      putStudy(await api.updateStudy(study.id, { codebookEvent: { kind, code: code.id, names, to: project.id } }));
      toast(t("guide.s4Noted"), "ok", {
        label: t("merge.undo"),
        run: () =>
          void api
            .updateStudy(study.id, { codebookEvent: { kind: "undone", from: kind, code: code.id, names, to: project.id } })
            .then(putStudy, (e) => toast(errorMessage(e), "error")),
      });
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  /** Merge a code that came in later into one the interview could have had. */
  const mergeLater = async (code: Code, into: string) => {
    const target = codes.find((c) => c.id === into);
    if (!target) return;
    setBusy(true);
    try {
      await mergeStudyCodes(study, [code.id, into], into, target.name, t, lang);
      setMerging(null);
    } catch (e) {
      useApp.getState().toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  /** Take the older model layers of an interview away, read fresh from disk; the toast can undo it. */
  const replace = async (project: Project) => {
    const { toast } = useApp.getState();
    setBusy(true);
    try {
      let removed = 0;
      const undo = await changeCoding(study, codes, undefined, (before, id, ex) => {
        if (id !== project.id) return;
        const now = replacing(ex);
        if (now.state !== "replace" || !now.complete) throw new Error(t("guide.s5Changed"));
        const next = withoutLayers(before, now.older.map((l) => l.round));
        removed = next.removed;
        const when = new Date(now.complete.round.createdAt).toLocaleString(lang === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
        let modelLog = before.modelLog;
        for (const l of now.older) modelLog = appendLog(modelLog, { kind: "undone", round: l.round, n: l.codings, detail: t("guide.s5Log", { when }) });
        return { codings: next.codings, proposals: next.proposals, modelLog };
      });
      if (!removed) throw new Error(t("guide.s5Changed"));
      setAsking(null);
      toast(t("guide.s5Done", { name: label(project), n: removed }), "ok", {
        label: t("merge.undo"),
        run: () => void undo().catch((e) => toast(errorMessage(e), "error")),
      });
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const askingItem = asking ? coded.find((i) => i.project.id === asking) : undefined;
  const askingNow = askingItem ? replacing(askingItem.extras) : null;
  // Open coding: always remember "open, codebook not fixed yet" so part 2 stays in the same open
  // round even after accepting part 1 adds the study's first codes.
  const openCoding = (id: string) => {
    localStorage.setItem(`pt.coding.fresh:${study.id}`, "1");
    useApp.getState().go({ name: "editor", id, model: true });
  };
  const date = built?.at ? new Date(built.at).toLocaleDateString(lang === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long" }) : "";

  const codeByHand = (primary: boolean) => (
    <div className="flex flex-wrap gap-1.5">
      {items
        .filter((i) => !(i.extras.codings?.length ?? 0))
        .slice(0, 6)
        .map(({ project }) => (
          <Button key={project.id} size="sm" variant={primary ? "primary" : "secondary"} onClick={() => useApp.getState().go({ name: "editor", id: project.id })}>
            {t("guide.s4Open", { name: label(project) })}
          </Button>
        ))}
    </div>
  );
  const handSteps = [
    { title: t("guide.h1"), status: t("guide.s1Status", { n: coded.length, m: items.length }), action: now === 0 ? codeByHand(true) : null },
    { title: t("guide.h2"), status: codes.length === 0 ? "" : t("guide.h2Status", { n: codes.filter((c) => !c.parent).length, k: codes.filter((c) => c.parent).length }), action: null },
    {
      title: t("guide.h3"),
      status: codes.length === 0 ? "" : undescribed === 0 ? t("guide.s3Done") : t("guide.s3Status", { n: undescribed, m: codes.length }),
      action:
        undescribed > 0 && coded.length > 0 ? (
          <Button size="sm" variant={now === 2 ? "primary" : "secondary"} onClick={onShowUndescribed}>
            {t("guide.s3Show", { n: undescribed })}
          </Button>
        ) : null,
    },
    { title: t("guide.h4"), status: t("guide.h4Status", { n: coded.length, m: total }), action: now === 3 ? codeByHand(true) : null },
  ];

  const modelSteps = [
    {
      title: t("guide.s1"),
      status: t("guide.s1Status", { n: coded.length, m: items.length }),
      // Interviews not coded yet, to code openly (the model dialog remembers "open" per study).
      action:
        !built && coded.length < items.length ? (
          <div className="flex flex-wrap gap-1.5">
            {items
              .filter((i) => !(i.extras.codings?.length ?? 0))
              .slice(0, 6)
              .map(({ project }) => (
                <Button key={project.id} size="sm" variant={now === 0 ? "primary" : "secondary"} onClick={() => openCoding(project.id)}>
                  {t("guide.s1Open", { name: label(project) })}
                </Button>
              ))}
          </div>
        ) : null,
    },
    {
      title: t("guide.s2"),
      status: built ? [t("guide.s2Done"), date, built.model].filter(Boolean).join(" · ") : t("guide.s2Status"),
      action:
        !built && done[0] ? (
          <Button size="sm" variant="primary" icon={<Sparkles className="size-3.5" />} onClick={onBuild}>
            {t("build.button")}
          </Button>
        ) : null,
    },
    {
      title: t("guide.s3"),
      status: codes.length === 0 ? "" : undescribed === 0 ? t("guide.s3Done") : t("guide.s3Status", { n: undescribed, m: codes.length }),
      action:
        built && undescribed > 0 ? (
          <Button size="sm" variant={now === 2 ? "primary" : "secondary"} onClick={onShowUndescribed}>
            {t("guide.s3Show", { n: undescribed })}
          </Button>
        ) : null,
    },
    {
      title: t("guide.s4"),
      status: built
        ? [t("guide.s4Status", { n: coded.filter((i) => filled(i.extras)).length, m: coded.length }), laterCount > 0 ? t("guide.s4LaterStatus", { n: laterCount }) : ""]
            .filter(Boolean)
            .join(" · ")
        : "",
      action: built ? (
        <>
        <div className="flex flex-wrap gap-1.5">
          {coded.map(({ project, extras }) =>
            filled(extras) ? (
              <span key={project.id} className="inline-flex h-7 items-center gap-1 rounded-full bg-ok-soft px-2.5 text-xs font-medium text-ok">
                <Check className="size-3" />
                {label(project)}
              </span>
            ) : (
              <Button key={project.id} size="sm" variant={now === 3 ? "primary" : "secondary"} onClick={() => useApp.getState().go({ name: "editor", id: project.id, model: true })}>
                {t("guide.s4Open", { name: label(project) })}
              </Button>
            ),
          )}
        </div>
        {laterCount > 0 && (
          <div className="flex basis-full flex-col gap-1.5 pl-9">
            <p className="text-xs text-fg-2">{t("guide.s4Later")}</p>
            {coded.flatMap(({ project }) =>
              (later.get(project.id) ?? []).map(({ code, usedIn }) => {
                const key = `${project.id}:${code.id}`;
                return (
                  <div key={key} className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs">
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold">{label(project)}</span>
                      {" · "}
                      {t("guide.s4LaterItem", { code: codeLabel(code, codes), in: usedIn.map(nameOf).filter(Boolean).join(", ") })}
                    </span>
                    {merging?.key === key ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Select className="h-7 max-w-64 text-xs" value={merging.into} onChange={(e) => setMerging({ key, into: e.target.value })} aria-label={t("guide.s4Merge")}>
                          <option value="">{t("guide.s4MergePick")}</option>
                          {codeTree(codes)
                            .filter((x) => x.code.id !== code.id)
                            .map((x) => (
                              <option key={x.code.id} value={x.code.id}>
                                {codeLabel(x.code, codes)}
                              </option>
                            ))}
                        </Select>
                        <Button size="sm" variant="primary" disabled={busy || !merging.into} onClick={() => void mergeLater(code, merging.into)}>
                          {t("guide.s4MergeDo")}
                        </Button>
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMerging(null)}>
                          {t("common.cancel")}
                        </Button>
                      </span>
                    ) : (
                      <span className="flex flex-wrap items-center gap-1">
                        <Button size="sm" variant="secondary" icon={<GitMerge className="size-3.5" />} disabled={busy} onClick={() => setMerging({ key, into: "" })}>
                          {t("guide.s4Merge")}
                        </Button>
                        <Button size="sm" variant="ghost" disabled={busy} title={t("guide.s4CheckedHint", { name: label(project) })} onClick={() => void settle(project, code, "checked")}>
                          {t("guide.s4Checked")}
                        </Button>
                        <Button size="sm" variant="ghost" disabled={busy} title={t("guide.s4LeaveHint", { name: label(project) })} onClick={() => void settle(project, code, "left")}>
                          {t("guide.s4Leave")}
                        </Button>
                      </span>
                    )}
                  </div>
                );
              }),
            )}
          </div>
        )}
        </>
      ) : null,
    },
    {
      title: t("guide.s5"),
      status: built ? t("guide.s5Status", { n: coded.length - toReplace.length, m: coded.length }) : "",
      action:
        built && toReplace.length > 0 ? (
          <div className="flex basis-full flex-col gap-2 pl-9">
            <div className="flex flex-wrap gap-1.5">
              {toReplace.map(({ project, extras }) =>
                replacing(extras).state === "replace" ? (
                  <Button key={project.id} size="sm" variant={now === 4 ? "primary" : "secondary"} disabled={busy} onClick={() => setAsking(project.id)}>
                    {t("guide.s5Replace", { name: label(project) })}
                  </Button>
                ) : (
                  <span key={project.id} className="inline-flex h-7 items-center rounded-full bg-surface-3 px-2.5 text-xs text-fg-2">
                    {t("guide.s5Waiting", { name: label(project) })}
                  </span>
                ),
              )}
            </div>
            {askingItem && askingNow?.state === "replace" && (
              <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-xs text-fg-2">
                <p>{t("guide.s5Confirm", { name: label(askingItem.project), n: askingNow.n, k: askingNow.kept })}</p>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="primary" disabled={busy} onClick={() => void replace(askingItem.project)}>
                    {t("guide.s5Do")}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => setAsking(null)}>
                    {t("common.cancel")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : null,
    },
  ];
  const steps = model ? modelSteps : handSteps;

  return (
    <section className="rounded-2xl border border-line bg-surface shadow-card" aria-label={t("guide.title")}>
      <div className="flex items-center gap-2 px-4 py-2.5">
        <button
          type="button"
          onClick={() => set(state === "open" ? "folded" : "open")}
          aria-expanded={state === "open"}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          {state === "open" ? <ChevronDown className="size-4 shrink-0 text-muted" /> : <ChevronRight className="size-4 shrink-0 text-muted" />}
          <span className="text-[13px] font-semibold">{t("guide.title")}</span>
          <span className="truncate text-xs text-muted">{now === -1 ? t("guide.allDone") : t("guide.at", { n: now + 1, m: steps.length, step: steps[now].title })}</span>
        </button>
        <HelpLink topic="coding-codebook" anchor={t("guide.anchor")} />
        <button type="button" onClick={() => set("hidden")} aria-label={t("guide.hide")} title={t("guide.hide")} className="rounded-lg p-1 text-muted hover:bg-surface-3 hover:text-fg">
          <X className="size-3.5" />
        </button>
      </div>
      {state === "open" && (
        <ol className="flex flex-col border-t border-line">
          {steps.map((s, i) => (
            <li key={i} className={cx("flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5", i > 0 && "border-t border-line", i === now && "bg-accent-soft/50")}>
              <span
                className={cx(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  done[i] ? "bg-ok text-white" : i === now ? "bg-accent text-white" : "bg-surface-3 text-fg-2",
                )}
              >
                {done[i] ? <Check className="size-3.5" /> : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cx("text-[13px]", i === now ? "font-semibold" : done[i] ? "text-fg-2" : "text-fg")}>{s.title}</p>
                {s.status && <p className="text-xs text-muted">{s.status}</p>}
              </div>
              {s.action}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
