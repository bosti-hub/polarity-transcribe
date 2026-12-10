// The way to one codebook for a study, as steps that follow from where the study is (not a wizard
// to click through: the steps take days, in other screens). Code each interview openly; build one
// codebook with a language model; check the descriptions; code each interview again with that
// codebook, the whole interview; then let that coding replace the earlier model coding, as a
// researcher coding by hand would code everything again with the final codebook. Each step says
// how far it is and has a button for what to do next. Folded away, or hidden for a study that
// works differently.

import { Check, ChevronDown, ChevronRight, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { Button, cx } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { appendLog, completeRound, olderLayers, withoutLayers } from "@/lib/coding";
import { lastBuilt } from "@/lib/codebookLog";
import { HelpLink } from "@/help/HelpLink";
import { useT } from "@/lib/i18n";
import { participantCodes } from "@/lib/interviews";
import { useApp } from "@/lib/store";
import type { Project, ProjectExtras, Study } from "@/lib/types";

type GuideState = "open" | "folded" | "hidden";

export const guideKey = (studyId: string) => `pt.guide.codebook:${studyId}`;

export function readGuide(studyId: string): GuideState | null {
  const v = localStorage.getItem(guideKey(studyId));
  return v === "open" || v === "folded" || v === "hidden" ? v : null;
}

export function CodebookGuide({
  study,
  items,
  onBuild,
  onShowUndescribed,
  onHide,
}: {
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
  // Coded again after the codebook was built (or got its descriptions): an answer read in a
  // round with the codebook (not an open one).
  const since = Math.max(built?.at ?? 0, ...(study.codebookLog ?? []).filter((e) => e.kind === "descriptions").map((e) => e.at));
  const filled = (extras: ProjectExtras) =>
    (extras.modelLog ?? []).some((e) => (e.kind === "accepted" || e.kind === "answer") && e.at > since && !extras.rounds?.find((r) => r.id === e.round)?.fresh);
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
  const done = [
    coded.length >= 2,
    !!built,
    !!built && codes.length > 0 && undescribed === 0,
    !!built && coded.length > 0 && coded.every((i) => filled(i.extras)),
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

  /** Take the older model layers of an interview away, read fresh from disk; the toast can undo it. */
  const replace = async (project: Project) => {
    const { toast, bumpLibrary } = useApp.getState();
    setBusy(true);
    try {
      const ex = await api.loadExtras(project.id);
      const now = replacing(ex);
      if (now.state !== "replace" || !now.complete) {
        toast(t("guide.s5Changed"), "error");
        return;
      }
      const before = { codings: ex.codings ?? [], proposals: ex.proposals ?? [], modelLog: ex.modelLog ?? [] };
      const next = withoutLayers({ codings: before.codings, proposals: before.proposals }, now.older.map((l) => l.round));
      const when = new Date(now.complete.round.createdAt).toLocaleString(lang === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
      let modelLog = before.modelLog;
      for (const l of now.older) modelLog = appendLog(modelLog, { kind: "undone", round: l.round, n: l.codings, detail: t("guide.s5Log", { when }) });
      await api.saveExtras(project.id, { ...ex, codings: next.codings, proposals: next.proposals, modelLog });
      bumpLibrary();
      setAsking(null);
      toast(t("guide.s5Done", { name: label(project), n: next.removed }), "ok", {
        label: t("merge.undo"),
        run: async () => {
          try {
            const latest = await api.loadExtras(project.id);
            await api.saveExtras(project.id, { ...latest, ...before });
            useApp.getState().bumpLibrary();
          } catch (e) {
            useApp.getState().toast(errorMessage(e), "error");
          }
        },
      });
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const askingItem = asking ? coded.find((i) => i.project.id === asking) : undefined;
  const askingNow = askingItem ? replacing(askingItem.extras) : null;
  // Open coding: the model dialog opens with "Open, codebook not fixed yet" when there are codes.
  const openCoding = (id: string) => {
    if (codes.length > 0) localStorage.setItem(`pt.coding.fresh:${study.id}`, "1");
    useApp.getState().go({ name: "editor", id, model: true });
  };
  const date = built?.at ? new Date(built.at).toLocaleDateString(lang === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long" }) : "";

  const steps = [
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
      status: built ? t("guide.s4Status", { n: coded.filter((i) => filled(i.extras)).length, m: coded.length }) : "",
      action: built ? (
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
