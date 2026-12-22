// Creating a study, its settings, and deleting it.

import { AlertTriangle, AudioLines, Share2, ShieldAlert, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Button, Callout, Dialog, Field, IconButton, Switch, TextInput } from "@/components/ui";
import { api, errorMessage, events } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { ModelSection } from "@/components/ModelChoice";
import { exportShare } from "@/lib/share";
import { useApp } from "@/lib/store";
import { InterviewLanguagePicker as LanguagePicker } from "@/components/InterviewLanguagePicker";
import { isInterviewLanguage } from "@/lib/languages";
import { forgetStudyStorage } from "@/lib/localData";
import type { InterviewLanguage, Study, StudyPatch, VoiceOverview } from "@/lib/types";
import { appliedText, formatScore, learnText } from "@/lib/voices";

const fail = (e: unknown) => useApp.getState().toast(errorMessage(e), "error");

const splitList = (text: string) =>
  text
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Create a study. Without `onCreated` the library opens the new study; with it (for example from
 * an interview's details) the caller decides what happens next and the screen stays put.
 */
export function NewStudyDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: (study: Study) => void }) {
  const t = useT();
  const uiLanguage = useApp((s) => s.settings.uiLanguage);
  // Interviews are usually in the language of the previous one, not necessarily the app's.
  const defaultLanguage = (): InterviewLanguage => {
    try {
      const v = localStorage.getItem("pt.interviewLanguage");
      return isInterviewLanguage(v) ? v : uiLanguage;
    } catch {
      return uiLanguage;
    }
  };
  const [name, setName] = useState("");
  const [language, setLanguage] = useState<InterviewLanguage>(defaultLanguage);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName("");
      setLanguage(defaultLanguage());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, uiLanguage]);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const study = await api.createStudy(name.trim(), language);
      try {
        localStorage.setItem("pt.interviewLanguage", language);
      } catch {
        // Remembering is a convenience only.
      }
      const { putStudy, showLibrary, refreshStudies } = useApp.getState();
      putStudy(study);
      if (onCreated) onCreated(study);
      else showLibrary(study.id);
      void refreshStudies();
      onClose();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("study.createTitle")}
      description={t("study.createHint")}
      width={460}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" loading={busy} disabled={!name.trim()} onClick={() => void submit()}>
            {t("study.create")}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label={t("study.name")}>
          <TextInput autoFocus value={name} placeholder={t("study.namePlaceholder")} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">{t("setup.language")}</span>
          <LanguagePicker value={language} onChange={setLanguage} />
        </div>
      </form>
    </Dialog>
  );
}

interface Draft {
  name: string;
  language: InterviewLanguage;
  glossary: string;
  pause: string;
  interviewer: string;
  interviewerLabel: string;
  participantPrefix: string;
  tags: string;
  notes: string;
}

function draftOf(s: Study): Draft {
  return {
    name: s.name,
    language: s.language,
    glossary: s.glossary.join(", "),
    pause: String(s.pauseThreshold),
    interviewer: s.interviewer,
    interviewerLabel: s.interviewerLabel,
    participantPrefix: s.participantPrefix,
    tags: s.tags.join(", "),
    notes: s.notes,
  };
}

export function StudySettingsDialog({ study, onClose, onDelete }: { study: Study | null; onClose: () => void; onDelete: (s: Study) => void }) {
  const t = useT();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setDraft(study ? draftOf(study) : null), [study]);
  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  const pause = Number((draft?.pause ?? "").replace(",", "."));
  const pauseValid = Number.isFinite(pause) && pause >= 1 && pause <= 30;

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!study || !draft || !draft.name.trim() || !pauseValid) return;
    const patch: StudyPatch = {
      name: draft.name.trim(),
      language: draft.language,
      glossary: splitList(draft.glossary),
      pauseThreshold: pause,
      interviewer: draft.interviewer,
      interviewerLabel: draft.interviewerLabel,
      participantPrefix: draft.participantPrefix,
      tags: splitList(draft.tags),
      notes: draft.notes,
    };
    setBusy(true);
    try {
      useApp.getState().putStudy(await api.updateStudy(study.id, patch));
      onClose();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={study !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t("library.studySettings")}
      width={620}
      footer={
        <>
          <Button
            variant="ghost"
            className="mr-auto text-danger"
            icon={<Trash2 className="size-4" />}
            onClick={() => {
              if (study) onDelete(study);
              onClose();
            }}
          >
            {t("study.delete")}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" loading={busy} disabled={!draft?.name.trim() || !pauseValid} onClick={() => void submit()}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      {draft && (
        <form onSubmit={submit} className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          <Field label={t("study.name")} className="sm:col-span-2">
            <TextInput value={draft.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium">{t("setup.language")}</span>
            <LanguagePicker value={draft.language} onChange={(language) => set({ language })} />
          </div>
          <Field label={t("setup.pauseThreshold")} hint={t("setup.pauseThresholdHint")}>
            <div className="flex items-center gap-2">
              <TextInput type="number" min={1} max={30} step={0.5} value={draft.pause} aria-invalid={!pauseValid} className="tabular w-24" onChange={(e) => set({ pause: e.target.value })} />
              <span className="text-[13px] text-fg-2">{t("setup.seconds")}</span>
            </div>
          </Field>
          <Field label={t("setup.glossary")} hint={t("study.glossaryHint")} className="sm:col-span-2">
            <TextInput value={draft.glossary} spellCheck placeholder={t("setup.glossaryPlaceholder")} onChange={(e) => set({ glossary: e.target.value })} />
          </Field>
          <Field label={t("study.interviewer")} hint={t("study.interviewerHint")}>
            <TextInput value={draft.interviewer} onChange={(e) => set({ interviewer: e.target.value })} />
          </Field>
          <Field label={t("study.participantPrefix")} hint={t("study.participantPrefixHint")}>
            <TextInput value={draft.participantPrefix} maxLength={8} className="w-24" onChange={(e) => set({ participantPrefix: e.target.value })} />
          </Field>
          <Field label={t("study.interviewerLabel")} hint={t("study.interviewerLabelHint")} className="sm:col-span-2">
            <TextInput value={draft.interviewerLabel} className="max-w-60" onChange={(e) => set({ interviewerLabel: e.target.value })} />
          </Field>
          <Field label={t("study.tags")} hint={t("study.tagsHint")} className="sm:col-span-2">
            <TextInput value={draft.tags} onChange={(e) => set({ tags: e.target.value })} />
          </Field>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-[13px] font-medium">{t("study.notes")}</span>
            <textarea
              value={draft.notes}
              rows={3}
              spellCheck
              onChange={(e) => set({ notes: e.target.value })}
              className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-relaxed outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </label>
          {study && <ModelSection study={study} />}
          {study && <VoiceSection study={study} label={draft.interviewerLabel.trim() || study.interviewerLabel} />}
        </form>
      )}
    </Dialog>
  );
}

interface VoiceResults {
  kind: "learn" | "apply";
  lines: { name: string; text: string; ok: boolean }[];
}

/**
 * Recognising the interviewer by voice (proof of concept). Its switch and buttons act at once,
 * apart from the dialog's Save: they change voice prints, not the study's settings.
 */
function VoiceSection({ study, label }: { study: Study; label: string }) {
  const t = useT();
  const lang = useApp((s) => s.settings.uiLanguage);
  const [on, setOn] = useState(study.voiceRecognition);
  const [overview, setOverview] = useState<VoiceOverview | null>(null);
  const [busy, setBusy] = useState<"toggle" | "learn" | "apply" | null>(null);
  const [results, setResults] = useState<VoiceResults | null>(null);

  const refresh = useCallback(() => {
    api.voiceOverview(study.id).then(setOverview, fail);
  }, [study.id]);
  useEffect(() => {
    setOn(study.voiceRecognition);
    setResults(null);
  }, [study]);
  useEffect(() => {
    if (on) refresh();
    else setOverview(null);
  }, [on, refresh]);
  // A voice learned in the background (an interview marked checked) shows up here as well.
  useEffect(() => {
    const un = events.voicesChanged((c) => {
      if (c.studyId === study.id) refresh();
    });
    return () => void un.then((f) => f());
  }, [study.id, refresh]);

  const toggle = async (value: boolean) => {
    setBusy("toggle");
    try {
      useApp.getState().putStudy(await api.updateStudy(study.id, { voiceRecognition: value }));
      setOn(value);
      setResults(null);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };
  const learn = async () => {
    setBusy("learn");
    try {
      const rows = await api.learnVoices(study.id);
      setResults({ kind: "learn", lines: rows.map((r) => ({ name: r.name, text: learnText(t, r, label, lang), ok: r.outcome === "learned" })) });
      refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };
  const apply = async () => {
    setBusy("apply");
    try {
      const rows = await api.applyVoices(study.id);
      setResults({ kind: "apply", lines: rows.map((r) => ({ name: r.name, text: appliedText(t, r, lang), ok: r.outcome === "auto" })) });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };
  const forget = async (projectId: string | null) => {
    try {
      setOverview(await api.forgetVoices(study.id, projectId));
    } catch (e) {
      fail(e);
    }
  };

  const prints = overview?.prints ?? [];
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line p-3.5 sm:col-span-2">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[13px] font-medium">
            <AudioLines className="size-4 text-accent" />
            {t("study.voice.title")}
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{t("study.voice.hint")}</p>
        </div>
        <Switch checked={on} disabled={busy !== null} onChange={(v) => void toggle(v)} label={t("study.voice.title")} />
      </div>
      {on && (
        <>
          <Callout tone="warn" icon={<ShieldAlert />}>
            {t("study.voice.privacy")}
          </Callout>
          {overview && !overview.modelInstalled && (
            <Callout tone="danger" icon={<AlertTriangle />}>
              {t("study.voice.noModel")}
            </Callout>
          )}
          <div>
            <div className="mb-1 text-xs font-medium text-fg-2">{t("study.voice.learnedFrom")}</div>
            {prints.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {prints.map((p) => (
                  <li key={p.projectId} className="flex items-center gap-2 rounded-lg bg-surface-2 py-1 pr-1 pl-2.5 text-[13px]">
                    <span className="min-w-0 flex-1 truncate">{p.projectName || p.projectId}</span>
                    <span className="tabular text-xs text-muted">{t("study.voice.print", { seconds: Math.round(p.seconds), consistency: formatScore(p.consistency, lang) })}</span>
                    <IconButton size="sm" label={t("study.voice.forget")} onClick={() => void forget(p.projectId)}>
                      <Trash2 className="size-3.5" />
                    </IconButton>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs leading-relaxed text-muted">
                {t("study.voice.empty")} {t("study.voice.howToLearn", { label })}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" loading={busy === "learn"} disabled={busy !== null} onClick={() => void learn()}>
              {t("study.voice.learn")}
            </Button>
            <Button type="button" size="sm" loading={busy === "apply"} disabled={busy !== null || prints.length === 0} onClick={() => void apply()}>
              {t("study.voice.apply")}
            </Button>
            {prints.length > 0 && (
              <Button type="button" size="sm" variant="ghost" className="ml-auto text-danger" disabled={busy !== null} onClick={() => void forget(null)}>
                {t("study.voice.forgetAll")}
              </Button>
            )}
          </div>
          {results && (
            <ul className="selectable flex flex-col gap-0.5 text-xs leading-relaxed">
              {results.lines.length === 0 ? (
                <li className="text-muted">{t(results.kind === "learn" ? "study.voice.learnNone" : "study.voice.applyNone")}</li>
              ) : (
                results.lines.map((l, i) => (
                  <li key={i} className={l.ok ? "text-fg" : "text-muted"}>
                    <span className="font-medium">{l.name}</span>: {l.text}
                  </li>
                ))
              )}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Deleting a study. Keeping the interviews needs one step (they keep their codes); deleting them
 * too asks a second time, with a way to save a ZIP first, because that cannot be undone.
 */
export function DeleteStudyDialog({ study, interviews, onClose, onDone }: { study: Study | null; interviews: number; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState<"all" | "study" | null>(null);
  const [sure, setSure] = useState(false);
  useEffect(() => setSure(false), [study]);

  const run = async (deleteInterviews: boolean) => {
    if (!study) return;
    setBusy(deleteInterviews ? "all" : "study");
    try {
      const deletedProjects = deleteInterviews
        ? (await api.listProjects().catch(() => [])).filter((p) => p.studyId === study.id).map((p) => p.id)
        : [];
      await api.deleteStudy(study.id, deleteInterviews);
      forgetStudyStorage(study.id, deletedProjects);
      const { refreshStudies, showLibrary, library } = useApp.getState();
      await refreshStudies();
      if (library === study.id) showLibrary("all");
      onDone();
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  if (sure && study)
    return (
      <Dialog
        open
        onOpenChange={(o) => !o && !busy && onClose()}
        title={t("library.deleteSureTitle")}
        description={t("library.deleteSure", { name: study.name, n: interviews })}
        width={600}
        dismissable={!busy}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSure(false)} disabled={busy !== null}>
              {t("common.back")}
            </Button>
            <Button variant="danger" loading={busy === "all"} icon={<Trash2 className="size-4" />} onClick={() => void run(true)}>
              {t("library.deleteSureYes")}
            </Button>
          </>
        }
      >
        <div className="flex items-center gap-4 rounded-xl border border-line px-3.5 py-3">
          <span className="min-w-0 flex-1 text-sm text-fg-2">{t("library.deleteSureBackup")}</span>
          <Button variant="soft" icon={<Share2 className="size-4" />} disabled={busy !== null} onClick={() => void exportShare(t, { study, inStudy: interviews })}>
            {t("export.zipSave")}
          </Button>
        </div>
      </Dialog>
    );

  return (
    <Dialog
      open={study !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t("library.deleteStudyTitle")}
      description={study ? t("library.deleteStudyBody", { name: study.name, n: interviews }) : undefined}
      width={600}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="soft" loading={busy === "study"} onClick={() => void run(false)}>
            {t("library.deleteStudyOnly")}
          </Button>
          {interviews > 0 && (
            <Button variant="danger" icon={<Trash2 className="size-4" />} disabled={busy !== null} onClick={() => setSure(true)}>
              {t("library.deleteStudyAll")}
            </Button>
          )}
        </>
      }
    >
      {interviews > 0 && (
        <div className="[&>div]:bg-surface-2 [&>div]:text-fg-2">
          <Callout tone="warn" icon={<AlertTriangle />}>
            {t("home.deleteNote")}
          </Callout>
        </div>
      )}
    </Dialog>
  );
}
