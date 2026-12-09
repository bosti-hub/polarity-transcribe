// The way to one codebook for a study, as steps that follow from where the study is (not a wizard
// to click through: the steps take days, in other screens). Code each interview openly; build one
// codebook with a language model; check the descriptions; code each interview again with that
// codebook, filling in what is open. Each step says how far it is and has a button for what to do
// next. Folded away, or hidden for a study that works differently.

import { Check, ChevronDown, ChevronRight, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { Button, cx } from "@/components/ui";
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
  const done = [coded.length >= 2, !!built, !!built && codes.length > 0 && undescribed === 0, !!built && coded.length > 0 && coded.every((i) => filled(i.extras))];
  const now = done.indexOf(false);
  const [state, setState] = useState<GuideState>(() => readGuide(study.id) ?? (now === -1 ? "folded" : "open"));
  const set = (s: GuideState) => {
    localStorage.setItem(guideKey(study.id), s);
    setState(s);
    if (s === "hidden") onHide();
  };
  const label = (p: Project) => participantCodes(p, study) || p.name;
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
