// Study-wide tools in the library: all saved quotes, search across every transcript, and a
// generated methods paragraph.

import { AlertTriangle, Copy, Download, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Callout, Dialog, Segmented, Spinner, Switch } from "@/components/ui";
import type { QuoteExportItem } from "@/components/QuoteExport";
import { anonymizeText, mergeRules, pseudonymSpans, wholeWord } from "@/lib/anonymize";
import { copyText } from "@/lib/clipboard";
import { waitForLink } from "@/lib/link";
import { readStudyRules } from "@/lib/studyRules";
import { metaLine, pseudonymisedPassage } from "@/lib/coding";
import { hasAudio } from "@/lib/manual";
import { api, errorMessage } from "@/lib/api";
import { translate, useT } from "@/lib/i18n";
import { interviewDate, participantCodes, quoteParticipant, recordingOffset } from "@/lib/interviews";
import { useApp } from "@/lib/store";
import { MOD, shortcutLabel } from "@/lib/keys";
import { codingFacts } from "@/lib/codingFacts";
import { adoptOwnCodes } from "@/lib/codingEdit";
import { methodsText, type MethodsFacts } from "@/lib/methods";
import { formatClock, itemText, speakerName } from "@/lib/transcript";
import { dutchOrEnglish } from "@/lib/languages";
import type { AnonymizeRule, Language, Project, ProjectExtras, Study, Transcript } from "@/lib/types";

const fail = (e: unknown) => useApp.getState().toast(errorMessage(e), "error");

export interface StudyDatum {
  project: Project;
  transcript?: Transcript;
  extras?: ProjectExtras;
}
/** The interviews that could be read, and those that could not. */
export type StudyData = StudyDatum[] & { unreadable: Project[] };

/** Says which interviews are missing from a view of the study because their files are damaged. */
export function Unreadable({ projects }: { projects: Project[] }) {
  const t = useT();
  if (projects.length === 0) return null;
  return (
    <Callout tone="warn" icon={<AlertTriangle />}>
      {t("unreadable.notice", { names: projects.map((p) => p.name).join(", "), n: projects.length })}{" "}
      {projects.map((p) => (
        <button key={p.id} type="button" className="mr-2 font-medium text-accent hover:underline" onClick={() => useApp.getState().go({ name: "editor", id: p.id })}>
          {t("unreadable.open", { name: p.name })}
        </button>
      ))}
    </Callout>
  );
}

/** Transcripts and extras of the transcribed interviews, loaded once per view. */
export function useStudyData(projects: Project[], need: { transcripts?: boolean; extras?: boolean }) {
  const ready = useMemo(() => projects.filter((p) => p.status === "ready"), [projects]);
  // An import that only changes interviews' extras (codings) bumps the library version.
  const version = useApp((s) => s.libraryVersion);
  const studyScope = `${projects[0]?.studyId ?? ""}|${Boolean(need.transcripts)}|${Boolean(need.extras)}`;
  const key = `${version}|${ready.map((p) => `${p.id}:${p.updatedAt}`).join()}`;
  const [data, setData] = useState<StudyData | null>(null);
  const lastScope = useRef(studyScope);
  useEffect(() => {
    let alive = true;
    // Keep previous data mounted during same-study refreshes (e.g. settling a difference in CompareView)
    // so scroll position and UI state are not wiped; only reset to loading when switching studies.
    if (lastScope.current !== studyScope) {
      lastScope.current = studyScope;
      setData(null);
    }
    Promise.all(
      ready.map(async (project) => {
        // The researcher's own text linked first, so its codings are read after they moved.
        // One interview with a damaged file must not take the others with it (see Unreadable).
        try {
          await waitForLink(project.id);
          return {
            project,
            transcript: need.transcripts ? await api.loadTranscript(project.id) : undefined,
            extras: need.extras ? await api.loadExtras(project.id) : undefined,
          };
        } catch {
          return { unreadable: project };
        }
      }),
    ).then(async (all) => {
      const read = all.filter((d): d is StudyDatum => !("unreadable" in d));
      const extras = need.extras ? await adoptOwnCodes(read.map((d) => ({ project: d.project, extras: d.extras! }))).catch((e) => void fail(e)) : undefined;
      if (!alive) return;
      const list = extras ? read.map((d, i) => ({ ...d, extras: extras[i] })) : read;
      setData(Object.assign(list, { unreadable: all.flatMap((d) => ("unreadable" in d && d.unreadable ? [d.unreadable] : [])) }));
    }, fail);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, studyScope]);
  return data;
}

/**
 * Every interview's rules and the study's, for what belongs to the study (see lib/studyRules), and
 * the interviews whose rules cannot be read (no pseudonymised file then); null while they load.
 */
export function useStudyRules(study: Study | null, projects: Project[]): { rules: AnonymizeRule[]; missing: Project[] } | null {
  const version = useApp((s) => s.libraryVersion);
  const key = `${version}|${study?.id ?? ""}|${projects.map((p) => `${p.id}:${p.updatedAt}`).join()}`;
  const [loaded, setLoaded] = useState<{ study: string; rules: AnonymizeRule[]; missing: Project[] } | null>(null);
  useEffect(() => {
    if (!study) return;
    let alive = true;
    // The study's own rules are added below, as they are now.
    readStudyRules({ ...study, pseudonyms: [] }, projects).then((read) => alive && setLoaded({ study: study.id, ...read }), fail);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return useMemo(() => (study && loaded?.study === study.id ? { rules: mergeRules(loaded.rules, study.pseudonyms), missing: loaded.missing } : null), [loaded, study]);
}

export function openAt(projectId: string, at: number) {
  useApp.getState().go({ name: "editor", id: projectId, at });
}

// ------------------------------------------------------------------ quotes

/** All quotes of a study, sorted by participant, date and time; pseudonymised or not (`everyRule`: every interview's, for the notes, which can name anyone in the study). */
export function studyQuoteItems(data: { project: Project; transcript?: Transcript; extras?: ProjectExtras }[], study: Study, pseudo: boolean, everyRule: AnonymizeRule[]): QuoteExportItem[] {
  const out: (QuoteExportItem & { date: number })[] = [];
  for (const { project, transcript, extras } of data) {
    const all = mergeRules(extras?.anonymize ?? [], study.pseudonyms);
    const rules = pseudo ? all : [];
    const noteRules = pseudo ? mergeRules(all, everyRule) : [];
    for (const q of extras?.quotes ?? []) {
      out.push({
        projectId: project.id,
        s: q.s,
        e: q.e,
        // Without the transcript (the study's quote list), nothing to beep.
        spans: transcript ? pseudonymSpans(transcript, all, q.s - 2, q.e + 2) : [],
        noAudio: !hasAudio(project),
        date: interviewDate(project).getTime(),
        line: {
          text: transcript ? pseudonymisedPassage(transcript, q.s, q.e, q.text, rules) : anonymizeText(q.text, rules),
          // Without the transcript the speaker is unknown: the interview's participants.
          participant: transcript ? quoteParticipant(project, study, speakerName(transcript, q.speaker), rules) : anonymizeText(participantCodes(project, study), rules),
          interview: anonymizeText(project.name, rules),
          time: formatClock(q.s + recordingOffset(project)),
          note: anonymizeText(q.note, noteRules),
        },
      });
    }
  }
  return out.sort((a, b) => a.line.participant.localeCompare(b.line.participant) || a.date - b.date || a.s - b.s);
}

export function StudyQuotes({ study, projects, onExport }: { study: Study; projects: Project[]; onExport: () => void }) {
  const t = useT();
  const data = useStudyData(projects, { extras: true });
  const everyRule = useStudyRules(study, projects)?.rules;
  const [pseudonymise, setPseudonymise] = useState(true);

  const lines = useMemo(() => (data && everyRule ? studyQuoteItems(data, study, pseudonymise, everyRule) : null), [data, study, pseudonymise, everyRule]);

  if (!lines) return <Loading />;
  const hasRules = study.pseudonyms.length > 0 || (data ?? []).some((d) => (d.extras?.anonymize.length ?? 0) > 0);
  return (
    <div className="flex flex-col gap-3">
      <Unreadable projects={data?.unreadable ?? []} />
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-[13px] text-fg-2">{t("quotes.studyHint")}</p>
        {hasRules && (
          <label className="flex items-center gap-2 text-[13px]">
            {t("export.anonymize")}
            <Switch checked={pseudonymise} onChange={setPseudonymise} label={t("export.anonymize")} />
          </label>
        )}
        <Button size="sm" variant="secondary" icon={<Download className="size-3.5" />} disabled={!lines.length} onClick={onExport}>
          {t("quotes.export")}
        </Button>
      </div>
      {lines.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center text-[13px] text-fg-2">{t("quotes.studyEmpty", { key: shortcutLabel(`${MOD}+U`) })}</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          {lines.map(({ projectId, s: at, line: q }, i) => (
            <li key={i}>
              <button onClick={() => openAt(projectId, at)} className="w-full px-4 py-3 text-left hover:bg-surface-2">
                <p className="text-[13px] leading-relaxed italic">“{q.text}”</p>
                <p className="mt-1 text-xs text-muted">{[q.participant, q.interview, q.time].filter(Boolean).join(" · ")}</p>
                {q.note && <p className="mt-1 text-xs text-fg-2">{q.note}</p>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ search

interface Hit {
  projectId: string;
  interview: string;
  participant: string;
  speaker: string;
  at: number;
  time: string;
  before: string;
  match: string;
  after: string;
}

const MAX_HITS = 500;

export function StudySearch({ study, projects }: { study: Study; projects: Project[] }) {
  const t = useT();
  const data = useStudyData(projects, { transcripts: true });
  const [query, setQuery] = useState("");
  const [whole, setWhole] = useState(false);
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  const hits = useMemo(() => {
    const q = debounced.trim();
    if (!data || q.length < 2) return null;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = whole ? wholeWord(q)! : new RegExp(escaped, "giu");
    const out: Hit[] = [];
    for (const { project, transcript } of data) {
      if (!transcript) continue;
      for (const p of transcript.paragraphs) {
        // The turn's text, and where each item starts in it (for the time of a hit).
        let text = "";
        const starts: { at: number; s: number }[] = [];
        for (const it of p.items) {
          if (text) text += " ";
          starts.push({ at: text.length, s: "s" in it && typeof it.s === "number" ? it.s : p.start });
          text += itemText(it, transcript);
        }
        for (const m of text.matchAll(re)) {
          const item = [...starts].reverse().find((x) => x.at <= m.index) ?? starts[0];
          out.push({
            projectId: project.id,
            interview: project.name,
            participant: participantCodes(project, study),
            speaker: speakerName(transcript, p.speaker),
            at: item?.s ?? p.start,
            time: formatClock((item?.s ?? p.start) + recordingOffset(project)),
            before: text.slice(Math.max(0, m.index - 70), m.index),
            match: m[0],
            after: text.slice(m.index + m[0].length, m.index + m[0].length + 70),
          });
          if (out.length >= MAX_HITS) return out;
        }
      }
    }
    return out;
  }, [data, debounced, whole, study]);

  const interviews = new Set(hits?.map((h) => h.projectId)).size;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("studySearch.placeholder")}
            aria-label={t("studySearch.placeholder")}
            className="h-9 w-full rounded-lg border border-line-strong bg-surface pr-3 pl-9 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </div>
        <label className="flex items-center gap-1.5 text-[13px] text-fg-2">
          <input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} className="accent-[var(--accent)]" />
          {t("editor.wholeWord")}
        </label>
      </div>
      <Unreadable projects={data?.unreadable ?? []} />
      {!data ? (
        <Loading />
      ) : hits === null ? (
        <p className="text-[13px] text-muted">{t("studySearch.hint", { n: data.length })}</p>
      ) : hits.length === 0 ? (
        <p className="text-[13px] text-muted">{t("editor.noHits")}</p>
      ) : (
        <>
          <p className="text-xs text-muted">{t("studySearch.count", { n: hits.length >= MAX_HITS ? `${MAX_HITS}+` : hits.length, m: interviews })}</p>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            {hits.map((h, i) => (
              <li key={i}>
                <button onClick={() => openAt(h.projectId, h.at)} className="w-full px-4 py-2.5 text-left hover:bg-surface-2">
                  <p className="text-xs text-muted">{metaLine([h.participant, h.interview, h.speaker, h.time])}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed">
                    {h.before.length >= 70 && "…"}
                    {h.before}
                    <mark className="rounded bg-warn-soft px-0.5 text-fg">{h.match}</mark>
                    {h.after}
                    {h.after.length >= 70 && "…"}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex justify-center py-16">
      <Spinner className="size-5" />
    </div>
  );
}

// ------------------------------------------------------------------ methods paragraph

/** Where a language model's opinions on differences are remembered, by passage and code. */
export const opinionsKey = (studyId: string) => `pt.opinions:${studyId}`;

/** Whether a language model gave an opinion on differences about codes the study still has. */
function askedOpinion(study: Study): boolean {
  try {
    const keys = (JSON.parse(localStorage.getItem(opinionsKey(study.id)) ?? "[]") as [string, unknown][]).map(([k]) => k);
    return keys.some((k) => (study.codes ?? []).some((c) => k.endsWith(`|${c.id}`)));
  } catch {
    return false;
  }
}

export function MethodsDialog({ study, projects, onClose }: { study: Study | null; projects: Project[]; onClose: () => void }) {
  const t = useT();
  const uiLanguage = useApp((s) => s.settings.uiLanguage);
  const version = useApp((s) => s.info?.version ?? "");
  const [lang, setLang] = useState<Language>(dutchOrEnglish(study?.language ?? uiLanguage, uiLanguage));
  const [facts, setFacts] = useState<MethodsFacts | null>(null);
  const [text, setText] = useState("");
  const [edited, setEdited] = useState(false);
  const [replacement, setReplacement] = useState(false);
  const [keySeparate, setKeySeparate] = useState(false);
  const [withAgreement, setWithAgreement] = useState(false);
  const [unreadable, setUnreadable] = useState<Project[]>([]);
  const me = useApp((s) => s.settings.coderName) || t("coding.me");

  const ready = useMemo(() => projects.filter((p) => p.status === "ready"), [projects]);
  // Stable key so frequent transcription progress ticks for unrelated projects never wipe user edits.
  const readyKey = useMemo(
    () => `${study?.id ?? ""}|${study?.pauseThreshold ?? ""}|${study?.pseudonyms.length ?? 0}|${ready.map((p) => `${p.id}:${p.review}:${p.duration}`).join(",")}`,
    [study?.id, study?.pauseThreshold, study?.pseudonyms.length, ready],
  );

  useEffect(() => {
    if (!study) {
      setFacts(null);
      setText("");
      setEdited(false);
      return;
    }
    setReplacement(false);
    setKeySeparate(false);
    setWithAgreement(false);
    setLang(dutchOrEnglish(study.language, uiLanguage));
    setEdited(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [study?.id]);

  useEffect(() => {
    if (!study) return;
    let alive = true;
    Promise.all(
      ready.map((p) => Promise.all([api.loadReport(p.id).catch(() => null), api.loadExtras(p.id).catch(() => null), api.loadTranscript(p.id).catch(() => null)])),
    ).then(async (loaded) => {
      // An interview coded before it came into this study: its codes first, or its passages do not count.
      const own = ready.flatMap((project, i) => (loaded[i][1] ? [{ project, extras: loaded[i][1]! }] : []));
      const now = await adoptOwnCodes(own).catch((e) => {
        fail(e);
        return own.map((o) => o.extras);
      });
      if (!alive) return;
      const adopted = new Map(own.map((o, i) => [o.project.id, now[i]]));
      const book = useApp.getState().studies.find((s) => s.id === study.id) ?? study;
      const reports = loaded.map(([r]) => r);
      const extras = loaded.map(([, ex]) => ex);
      setUnreadable(ready.filter((_, i) => !extras[i] || !loaded[i][2]));
      const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))];
      const hasAnyPseudonyms = study.pseudonyms.length > 0 || extras.some((ex) => (ex?.anonymize.length ?? 0) > 0);
      const manual = ready.filter((p, i) => !reports[i] && !hasAudio(p)).length;
      setFacts({
        n: ready.length,
        // A typed transcript without a recording has only estimated times.
        seconds: ready.reduce((sum, p, i) => sum + (!reports[i] && !hasAudio(p) ? 0 : p.duration), 0),
        checked: ready.filter((p) => p.review !== "todo").length,
        version,
        unknownModels: reports.filter((r) => !r?.model).length - manual,
        models: uniq(reports.map((r) => r?.model as string | undefined)),
        methods: uniq(reports.map((r) => r?.method as string | undefined)),
        pause: study.pauseThreshold,
        pseudonyms: hasAnyPseudonyms,
        manual,
        coding: codingFacts(
          book,
          loaded.flatMap(([, ex, transcript], i) => (ex ? [{ id: ready[i].id, transcript, extras: adopted.get(ready[i].id) ?? ex }] : [])),
          me,
          askedOpinion(book),
        ),
      });
    }, fail);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyKey, version]);

  useEffect(() => {
    if (facts && !edited) setText(methodsText({ ...facts, confirmedReplacement: replacement, confirmedKey: keySeparate, withAgreement }, lang));
  }, [facts, lang, edited, replacement, keySeparate, withAgreement]);

  const copy = async () => {
    try {
      await copyText(text);
      useApp.getState().toast(translate(uiLanguage, "methods.copied"), "ok");
    } catch (e) {
      fail(e);
    }
  };

  return (
    <Dialog
      open={study !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t("methods.title")}
      description={t("methods.hint")}
      width={640}
      footer={
        <>
          <div className="mr-auto">
            <Segmented<Language>
              size="sm"
              value={lang}
              onChange={(nextLang) => {
                setEdited(false);
                setLang(nextLang);
              }}
              options={[
                { value: "nl", label: t("common.dutch") },
                { value: "en", label: t("common.english") },
              ]}
            />
          </div>
          <Button variant="ghost" onClick={onClose}>
            {t("common.close")}
          </Button>
          <Button variant="primary" icon={<Copy className="size-4" />} disabled={!facts?.n || !text} onClick={() => void copy()}>
            {t("methods.copy")}
          </Button>
        </>
      }
    >
      {unreadable.length > 0 && (
        <div className="mb-3">
          <Unreadable projects={unreadable} />
        </div>
      )}
      {facts?.coding?.agreement && !edited && (
        <label className="mb-2 block text-sm">
          <input type="checkbox" checked={withAgreement} onChange={(e) => setWithAgreement(e.target.checked)} /> {t("methods.withAgreement")}
          <span className="block pl-5 text-xs text-muted">{t("methods.withAgreementHint")}</span>
        </label>
      )}
      {facts?.pseudonyms && facts.n > 0 && !edited && (
        <div className="mb-3 grid gap-2 text-sm">
          <label><input type="checkbox" checked={replacement} onChange={(e) => {
            setReplacement(e.target.checked);
            setKeySeparate(false);
          }} /> {t("methods.confirmReplacement")}</label>
          <label><input type="checkbox" disabled={!replacement} checked={keySeparate} onChange={(e) => setKeySeparate(e.target.checked)} /> {t("methods.confirmKey")}</label>
        </div>
      )}
      {facts?.n === 0 ? <p>{t("studyExport.none")}</p> : facts ? (
        <textarea
          value={text}
          onChange={(e) => {
            setEdited(true);
            setText(e.target.value);
          }}
          rows={facts.coding ? 16 : 11}
          className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-relaxed outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
        />
      ) : (
        <Loading />
      )}
    </Dialog>
  );
}
