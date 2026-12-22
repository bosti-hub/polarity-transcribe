// Export a whole study into a folder: one transcript per interview in the chosen format, and
// optionally the participants table, a REFI-QDA project and the original recordings.

import { FolderDown, Share2, ShieldAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Callout, Dialog, Progress, Switch } from "@/components/ui";
import { useQuoteExport, type QuoteSource } from "@/components/QuoteExport";
import { ExportTabs, FormatOptions, FormatPicker, useNotation, ZipPanel, type ExportTab } from "@/editor/ExportDialog";
import { EXTENSION, exportTranscript, prepare, type ExportFormat, type ExportOptions } from "@/export";
import { sanitizeFileName, uniqueFileName as uniqueName } from "@/export/common";
import { buildQdpx, type QdpxInterview } from "@/export/qdpx";
import { anonymizeText, anonymizeTranscript, mergeRules } from "@/lib/anonymize";
import { formatCsv } from "@/lib/csv";
import { HelpLink } from "@/help/HelpLink";
import { api, errorMessage } from "@/lib/api";
import { loadLinkedTranscript, waitForLink } from "@/lib/link";
import { translate, useT } from "@/lib/i18n";
import { exportContext, isoDay, interviewDate, participantCodes } from "@/lib/interviews";
import { hasAudio } from "@/lib/manual";
import { pickFolder } from "@/lib/platform";
import { exportShare } from "@/lib/share";
import { useApp } from "@/lib/store";
import type { AnonymizeRule, Project, Study } from "@/lib/types";
import { participantsCsv } from "./Participants";
import { studyQuoteItems, useStudyData } from "./StudyTools";

function join(dir: string, name: string): string {
  const sep = dir.includes("\\") ? "\\" : "/";
  return dir.endsWith(sep) ? dir + name : dir + sep + name;
}

/** The quotes tab needs the extras for the quotes and the transcripts to find names in the audio. */
const QUOTE_DATA = { extras: true, transcripts: true };

export function StudyExportDialog({
  study,
  projects,
  onClose,
  tab,
  onTab,
}: {
  study: Study | null;
  projects: Project[];
  onClose: () => void;
  tab: ExportTab;
  onTab: (tab: ExportTab) => void;
}) {
  const t = useT();
  const uiLanguage = useApp((s) => s.settings.uiLanguage);
  const version = useApp((s) => s.info?.version ?? "");
  const [format, setFormat] = useState<ExportFormat>("maxqda");
  // The ZIP for the app itself, chosen among the formats.
  const [zip, setZip] = useState(false);
  const pick = (f: ExportFormat) => {
    setZip(false);
    setFormat(f);
  };
  const [timestamps, setTimestamps] = useState(true);
  const [numbering, setNumbering] = useState<ExportOptions["numbering"]>("none");
  const [clean, setClean] = useState(false);
  const [csv, setCsv] = useState(true);
  const [qdpx, setQdpx] = useState(true);
  const [originals, setOriginals] = useState(false);
  const [onlyChecked, setOnlyChecked] = useState(false);
  const [anonymize, setAnonymize] = useState(true);
  const [notation, setNotation] = useNotation();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => setProgress(null), [study]);

  // Quotes tab: the quotes of every transcribed interview in the study.
  const quoteData = useStudyData(study ? projects : [], QUOTE_DATA);
  const totalRuleCount = useMemo(() => {
    if (!study) return 0;
    const all = [
      ...study.pseudonyms,
      ...(quoteData ?? []).flatMap((d) => d.extras?.anonymize ?? []),
    ];
    return mergeRules(all, []).length;
  }, [study, quoteData]);
  const quoteSource = useMemo<QuoteSource>(
    () => ({
      name: (pseudo) => (pseudo && study ? anonymizeText(study.name, study.pseudonyms) : study?.name ?? ""),
      count: quoteData && study ? studyQuoteItems(quoteData, study, false).length : 0,
      hasPseudonyms: totalRuleCount > 0,
      hasAudio: quoteData ? quoteData.some((d) => hasAudio(d.project) && (d.extras?.quotes?.length ?? 0) > 0) : true,
      build: (pseudo) => (quoteData && study ? studyQuoteItems(quoteData, study, pseudo) : []),
    }),
    [quoteData, study, totalRuleCount],
  );
  const quoteExport = useQuoteExport(quoteSource, onClose);
  const onQuotes = tab === "quotes";
  const onZip = !onQuotes && zip;

  const ready = projects.filter((p) => p.status === "ready");
  const selected = useMemo(
    () => (onlyChecked ? ready.filter((p) => p.review !== "todo") : ready).sort((a, b) => interviewDate(a).getTime() - interviewDate(b).getTime()),
    [ready, onlyChecked],
  );

  const run = async () => {
    if (!study || selected.length === 0) return;
    const { toast } = useApp.getState();
    try {
      const parent = await pickFolder();
      if (!parent) return;
      const studyOnlyRules = anonymize ? mergeRules([], study.pseudonyms) : [];
      const safeStudyName = anonymizeText(study.name, studyOnlyRules);
      const dir = join(parent, sanitizeFileName(safeStudyName, "x").slice(0, -2));
      const used = new Set<string>();
      const forQdpx: QdpxInterview[] = [];
      const allRules: AnonymizeRule[] = [...studyOnlyRules];
      let missing = 0;
      setProgress({ done: 0, total: selected.length });

      for (const [i, project] of selected.entries()) {
        const transcript = await loadLinkedTranscript(project.id);
        const extras = await api.loadExtras(project.id).catch((e) => {
          // Say which interview: a study can have dozens.
          throw new Error(`${project.name}: ${errorMessage(e)}`);
        });
        const rules = anonymize ? mergeRules(extras.anonymize ?? [], study.pseudonyms) : [];
        if (anonymize) allRules.push(...(extras.anonymize ?? []));
        const context = exportContext(project, study);
        const codes = participantCodes(project, study);
        const name = anonymizeText(project.name, rules);
        const base = codes ? `${codes} - ${name}` : name;
        const result = await exportTranscript(transcript, { ...context, format, timestamps, numbering, uiLanguage, clean, anonymize: rules, notation });
        await api.writeFile(join(dir, uniqueName(base, EXTENSION[format], used)), result.bytes);
        if (originals && hasAudio(project)) {
          const original = project.sources.find((s) => s !== null);
          const ext = original?.fileName.split(".").pop() ?? "audio";
          const copied = await api.copyOriginal(project.id, join(join(dir, t("studyExport.audioFolder")), uniqueName(base, ext, used)));
          if (!copied) missing++;
        }
        // Names can also be in the interview's title, notes, interviewer and tags (the tags below,
        // once every interview's rules are known).
        const safeProject: Project = {
          ...project,
          name,
          notes: anonymizeText(project.notes, rules),
          interviewer: anonymizeText(project.interviewer, rules),
        };
        forQdpx.push({
          project: safeProject,
          transcript: prepare(transcript, { clean, anonymize: rules, notation }),
          date: isoDay(interviewDate(project)),
          codings: (extras.codings ?? []).map((c) => ({ code: c.code, s: c.s, e: c.e, memo: anonymizeText(c.memo, rules), coder: c.coder })),
        });
        setProgress({ done: i + 1, total: selected.length });
      }

      const mergedStudyRules = anonymize ? mergeRules(allRules, []) : [];
      // Tags are shared by the study's interviews (a set in the .qdpx): one tag gets one name, with
      // every interview's rules, or "Familie Bakker" stays raw in the interviews without that rule.
      for (const x of forQdpx) x.project = { ...x.project, tags: x.project.tags.map((tag) => anonymizeText(tag, mergedStudyRules)) };
      const selectedParticipantIds = new Set(forQdpx.flatMap((x) => x.project.participantIds));
      const safeStudy: Study = anonymize
        ? {
            ...study,
            name: anonymizeText(study.name, mergedStudyRules),
            notes: anonymizeText(study.notes, mergedStudyRules),
            interviewer: anonymizeText(study.interviewer, mergedStudyRules),
            participants: study.participants
              .filter((p) => selectedParticipantIds.has(p.id))
              .map((p) => ({
                ...p,
                notes: anonymizeText(p.notes, mergedStudyRules),
                attributes: Object.fromEntries(
                  Object.entries(p.attributes).map(([k, val]) => [k, anonymizeText(val, mergedStudyRules)]),
                ),
              })),
            codes: (study.codes ?? []).map((c) => ({
              ...c,
              name: anonymizeText(c.name, mergedStudyRules),
              description: anonymizeText(c.description, mergedStudyRules),
              memo: anonymizeText(c.memo, mergedStudyRules),
            })),
          }
        : {
            ...study,
            participants: study.participants.filter((p) => selectedParticipantIds.has(p.id)),
          };

      if (csv && safeStudy.participants.length > 0) {
        const text = "﻿" + participantsCsv(safeStudy, forQdpx.map((x) => x.project), uiLanguage === "nl" ? ";" : ",");
        await api.writeFile(join(dir, uniqueName(t("library.tabParticipants"), "csv", used)), new TextEncoder().encode(text));
      }
      if (qdpx) {
        const bytes = buildQdpx(safeStudy, forQdpx, {
          uiLanguage,
          projectName: safeStudy.name,
          version,
          coderName: useApp.getState().settings.coderName,
        });
        await api.writeFile(join(dir, uniqueName(safeStudy.name, "qdpx", used)), bytes);
      }

      onClose();
      toast(t("studyExport.done", { n: selected.length, path: dir }), "ok", { label: t("export.show"), run: () => void api.revealInFolder(dir) });
      if (missing > 0) toast(t("studyExport.missingOriginals", { n: missing }), "error");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setProgress(null);
    }
  };

  const busy = progress !== null || quoteExport.busy;
  return (
    <Dialog
      open={study !== null}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t("studyExport.title")}
      description={study ? t("studyExport.hint", { name: study.name }) : undefined}
      width={640}
      dismissable={!busy}
      footer={
        <>
          <div className="mr-auto flex items-center gap-3">
            <HelpLink
              topic={onQuotes ? "quotes-make-export" : onZip ? "export-share-zip" : "export-study"}
              onOpen={(topic) => {
                if (busy) return;
                onClose();
                useApp.getState().go({ name: "help", topic });
              }}
            />
            {!onQuotes && !onZip && <span className="text-xs text-muted">{t("studyExport.count", { n: selected.length, total: projects.length })}</span>}
          </div>
          {onZip && <span className="text-xs font-medium text-danger">{t("export.zipWarning")}</span>}
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Button>
          {onQuotes ? (
            <Button
              variant="primary"
              icon={<FolderDown className="size-4" />}
              loading={quoteExport.busy}
              disabled={quoteSource.count === 0}
              onClick={() => void quoteExport.run().catch((e) => useApp.getState().toast(errorMessage(e), "error"))}
            >
              {quoteExport.busyLabel ?? t("quoteExport.export")}
            </Button>
          ) : onZip ? (
            <Button
              variant="primary"
              icon={<Share2 className="size-4" />}
              disabled={ready.length === 0}
              onClick={() => {
                if (!study) return;
                onClose();
                void exportShare(t, { study, inStudy: projects.length });
              }}
            >
              {t("export.zipSave")}
            </Button>
          ) : (
            <Button variant="primary" icon={<FolderDown className="size-4" />} loading={busy} disabled={selected.length === 0} onClick={() => void run()}>
              {t("studyExport.choose")}
            </Button>
          )}
        </>
      }
    >
      <ExportTabs tab={tab} onTab={onTab} quotes={quoteSource.count} />
      {onQuotes ? (
        quoteSource.count === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">{quoteData ? t("quoteExport.noneInStudy") : "…"}</p>
        ) : (
          quoteExport.form
        )
      ) : progress ? (
        <div className="flex flex-col gap-2 py-6">
          <span className="text-sm">{t("studyExport.working", { n: progress.done, total: progress.total })}</span>
          <Progress value={progress.total ? progress.done / progress.total : null} />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <FormatPicker value={format} onChange={pick} only={["docx", "maxqda", "nvivo", "csv", "txt", "md", "json"]} zip={{ checked: zip, onPick: () => setZip(true) }} />
          {onZip ? (
            <ZipPanel study />
          ) : (
          <>
          <FormatOptions
            format={format}
            timestamps={timestamps}
            onTimestamps={setTimestamps}
            numbering={numbering}
            onNumbering={setNumbering}
            clean={clean}
            onClean={setClean}
            anonymize={{ rules: totalRuleCount, value: anonymize, onChange: setAnonymize }}
            notation={notation}
            onNotation={setNotation}
          />
          <div className="flex flex-col gap-3 rounded-xl border border-line px-3.5 py-3">
            <Toggle label={t("studyExport.qdpx")} hint={t("studyExport.qdpxHint")} checked={qdpx} onChange={setQdpx} />
            <Toggle label={t("studyExport.csv")} checked={csv} onChange={setCsv} />
            <Toggle label={t("studyExport.originals")} hint={t("studyExport.originalsHint")} checked={originals} onChange={setOriginals} />
            <Toggle label={t("studyExport.onlyChecked")} checked={onlyChecked} onChange={setOnlyChecked} />
          </div>
          {originals && anonymize && totalRuleCount > 0 && (
            <Callout tone="warn" icon={<ShieldAlert />}>
              {t("studyExport.originalsPrivacyWarning")}
            </Callout>
          )}
          </>
          )}
          {ready.length === 0 && <p className="text-[13px] text-muted">{t("studyExport.none")}</p>}
        </div>
      )}
    </Dialog>
  );
}

/**
 * The pseudonym key: which real name or detail became which placeholder, and how often, per
 * interview. It identifies participants, so it is saved on its own, never with the export.
 */
export async function exportPseudonymKey(study: Study, projects: Project[], uiLanguage: "nl" | "en"): Promise<void> {
  const { pickSavePath } = await import("@/lib/platform");
  const { toast } = useApp.getState();
  const t = (k: "nl" | "en") => (k === "nl" ? ["Origineel", "Vervanging", "Geldt voor", "Aantal"] : ["Original", "Replacement", "Applies to", "Count"]);
  const rows: string[][] = [t(uiLanguage)];
  const validStudy = study.pseudonyms.filter((r) => r.find.trim());
  const studyCounts = validStudy.map(() => 0);
  const studyIndexByKey = new Map<string, number>();
  validStudy.forEach((r, i) => {
    const key = r.find.trim().toLowerCase();
    if (!studyIndexByKey.has(key)) studyIndexByKey.set(key, i);
  });
  for (const p of projects.filter((x) => x.status === "ready")) {
    await waitForLink(p.id);
    const [transcript, extras] = await Promise.all([api.loadTranscript(p.id), api.loadExtras(p.id)]);
    const own = (extras.anonymize ?? []).filter((r) => r.find.trim());
    const ownIndexByKey = new Map<string, number>();
    own.forEach((r, i) => {
      const key = r.find.trim().toLowerCase();
      if (!ownIndexByKey.has(key)) ownIndexByKey.set(key, i);
    });
    // Single merged pass (matching export) so overlapping interview and study rules are not double-counted.
    const merged = mergeRules(own, validStudy);
    const counts = anonymizeTranscript(transcript, merged).counts;
    const ownCounts = own.map(() => 0);
    merged.forEach((r, i) => {
      const key = r.find.trim().toLowerCase();
      const oi = ownIndexByKey.get(key);
      if (oi !== undefined) {
        ownCounts[oi] += counts[i];
      } else {
        const si = studyIndexByKey.get(key);
        if (si !== undefined) studyCounts[si] += counts[i];
      }
    });
    own.forEach((r, i) => rows.push([r.find, r.replace, p.name, String(ownCounts[i])]));
  }
  validStudy.forEach((r, i) => rows.splice(1 + i, 0, [r.find, r.replace, study.name, String(studyCounts[i])]));
  const fileName = sanitizeFileName(`${study.name} - ${uiLanguage === "nl" ? "pseudoniemensleutel" : "pseudonym key"}`, "csv");
  const path = await pickSavePath(fileName, "csv");
  if (!path) return;
  await api.writeFile(path, new TextEncoder().encode(formatCsv(rows, uiLanguage)));
  toast(translate(uiLanguage, "studyExport.keySaved"), "ok");
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 text-sm">
      <span>
        {label}
        {hint && <span className="block text-xs leading-snug text-muted">{hint}</span>}
      </span>
      <Switch checked={checked} onChange={onChange} label={label} />
    </label>
  );
}
