import { AlertTriangle, BookOpen, FileCode2, FileText, FileType2, Info, Microscope, Printer, Share2, Sheet, ShieldAlert, Subtitles, Table2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Callout, cx, Dialog, Segmented, Select, Switch } from "@/components/ui";
import { useQuoteExport, type QuoteSource } from "@/components/QuoteExport";
import { printHtml } from "@/export/print";
import { exportTranscript, HAS_LAYOUT, type ExportFormat, type ExportOptions } from "@/export";
import type { PauseNotation } from "@/export/notation";
import { HelpLink } from "@/help/HelpLink";
import { api, errorMessage, sourceFolderOf, type MediaInfo } from "@/lib/api";
import { numbered, SUBTITLED, videoCopyPath } from "@/lib/batchPaths";
import { useT, type TKey } from "@/lib/i18n";
import { anonymizeText } from "@/lib/anonymize";
import { exportContext } from "@/lib/interviews";
import { isVideoPath, pickSavePath } from "@/lib/platform";
import { exportShare } from "@/lib/share";
import { loadStudyRules } from "@/lib/studyRules";
import { useApp } from "@/lib/store";
import { formatClock } from "@/lib/transcript";
import { hasAudio } from "@/lib/manual";
import type { AnonymizeRule, Project, Transcript } from "@/lib/types";

export interface FormatInfo {
  id: ExportFormat;
  label: TKey;
  hint?: TKey;
  icon: React.ReactNode;
}

export const FORMAT_GROUPS: { label: TKey; formats: FormatInfo[] }[] = [
  {
    label: "export.groupReading",
    formats: [
      { id: "docx", label: "export.docx", hint: "export.docxHint", icon: <FileType2 className="size-4" /> },
      { id: "txt", label: "export.txt", icon: <FileText className="size-4" /> },
      { id: "md", label: "export.md", icon: <BookOpen className="size-4" /> },
      { id: "pdf", label: "export.pdf", hint: "export.pdfHint", icon: <Printer className="size-4" /> },
    ],
  },
  {
    label: "export.groupAnalysis",
    formats: [
      { id: "maxqda", label: "export.maxqda", hint: "export.maxqdaHint", icon: <Microscope className="size-4" /> },
      { id: "nvivo", label: "export.nvivo", hint: "export.nvivoHint", icon: <Table2 className="size-4" /> },
      { id: "csv", label: "export.csv", hint: "export.csvHint", icon: <Sheet className="size-4" /> },
    ],
  },
  {
    label: "export.groupSubtitles",
    formats: [
      { id: "srt", label: "export.srt", icon: <Subtitles className="size-4" /> },
      { id: "vtt", label: "export.vtt", icon: <Subtitles className="size-4" /> },
    ],
  },
  { label: "export.groupData", formats: [{ id: "json", label: "export.json", icon: <FileCode2 className="size-4" /> }] },
];

/**
 * The formats as cards in labelled groups; shared with the study export. With `zip`, the ZIP for
 * Polarity Transcribe itself is a card among the analysis software: where a student looks for
 * "my work, to go on with", and not a tab to overlook.
 */
export function FormatPicker({
  value,
  onChange,
  only,
  zip,
}: {
  value: ExportFormat;
  onChange: (f: ExportFormat) => void;
  only?: ExportFormat[];
  zip?: { checked: boolean; onPick: () => void };
}) {
  const t = useT();
  const card = (key: string, checked: boolean, onClick: () => void, icon: React.ReactNode, label: TKey, hint?: TKey) => (
    <button
      key={key}
      role="radio"
      aria-checked={checked}
      onClick={onClick}
      className={cx("flex items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors", checked ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2")}
    >
      <span className={cx("mt-0.5", checked ? "text-accent" : "text-muted")}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{t(label)}</span>
        {hint && <span className="block text-xs leading-snug text-muted">{t(hint)}</span>}
      </span>
    </button>
  );
  return (
    <div className="flex flex-col gap-3" role="radiogroup" aria-label={t("export.format")}>
      {FORMAT_GROUPS.map((g) => {
        const formats = g.formats.filter((f) => !only || only.includes(f.id));
        if (formats.length === 0) return null;
        return (
          <div key={g.label}>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">{t(g.label)}</div>
            <div className="grid grid-cols-2 gap-1.5">
              {formats.map((f) => card(f.id, !zip?.checked && value === f.id, () => onChange(f.id), f.icon, f.label, f.hint))}
              {zip && g.label === "export.groupAnalysis" && card("zip", zip.checked, zip.onPick, <Share2 className="size-4" />, "export.zip", "export.zipHint")}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Timestamps, numbering and the reading version; shared with the study export. */
export function FormatOptions({
  format,
  timestamps,
  onTimestamps,
  numbering,
  onNumbering,
  clean,
  onClean,
  anonymize,
  notation,
  onNotation,
}: {
  format: ExportFormat;
  timestamps: boolean;
  onTimestamps: (v: boolean) => void;
  numbering: ExportOptions["numbering"];
  onNumbering: (v: ExportOptions["numbering"]) => void;
  clean: boolean;
  onClean: (v: boolean) => void;
  /** The pseudonymise switch, shown when there are rules. */
  anonymize?: { rules: number; value: boolean; onChange: (v: boolean) => void };
  notation: PauseNotation;
  onNotation: (v: PauseNotation) => void;
}) {
  const t = useT();
  const layout = HAS_LAYOUT.includes(format);
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-surface-2 px-3.5 py-3">
      {layout && (
        <>
          <label className="flex items-center justify-between gap-3 text-sm">
            {t("export.timestamps")}
            <Switch checked={timestamps} onChange={onTimestamps} label={t("export.timestamps")} />
          </label>
          <div className="flex items-center justify-between gap-3 text-sm">
            {t("export.numbering")}
            <Segmented
              size="sm"
              value={numbering === "line" && format !== "docx" ? "paragraph" : numbering}
              onChange={onNumbering}
              options={[
                { value: "none", label: t("export.numberingNone") },
                { value: "paragraph", label: t("export.numberingParagraph") },
                ...(format === "docx" ? [{ value: "line" as const, label: t("export.numberingLine") }] : []),
              ]}
            />
          </div>
        </>
      )}
      {format !== "srt" && format !== "vtt" && format !== "json" && !clean && (
        <div className="flex items-center justify-between gap-3 text-sm">
          {t("export.notation")}
          <Select
            aria-label={t("export.notation")}
            value={notation}
            onChange={(e) => onNotation(e.target.value as PauseNotation)}
            className="h-8 text-[13px]"
          >
            <option value="polarity">{t("export.notationPolarity")}</option>
            <option value="dresing">{t("export.notationDresing")}</option>
            <option value="jefferson">{t("export.notationJefferson")}</option>
          </Select>
        </div>
      )}
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>
          {t("export.clean")}
          <span className="block text-xs text-muted">{t("export.cleanHint")}</span>
        </span>
        <Switch checked={clean} onChange={onClean} label={t("export.clean")} />
      </label>
      {anonymize && anonymize.rules > 0 && (
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            {t("export.anonymize")}
            <span className="block text-xs text-muted">{t("export.anonymizeHint", { n: anonymize.rules })}</span>
          </span>
          <Switch checked={anonymize.value} onChange={anonymize.onChange} label={t("export.anonymize")} />
        </label>
      )}
    </div>
  );
}

/** The pause notation, remembered between exports (researchers stick to one convention). */
export function useNotation(): [PauseNotation, (v: PauseNotation) => void] {
  const [value, setValue] = useState<PauseNotation>(() => {
    try {
      const v = localStorage.getItem("pt.notation");
      return v === "dresing" || v === "jefferson" ? v : "polarity";
    } catch {
      return "polarity";
    }
  });
  const set = (v: PauseNotation) => {
    setValue(v);
    try {
      localStorage.setItem("pt.notation", v);
    } catch {
      // Remembering is a convenience only.
    }
  };
  return [value, set];
}

export function ExportDialog({
  open,
  onOpenChange,
  project,
  rules,
  getTranscript,
  doubts,
  quotes,
  tab,
  onTab,
  onHelp,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  /** Pseudonymisation rules of the interview and its study. */
  rules: AnonymizeRule[];
  /** Returns the transcript as it is in the editor right now. */
  getTranscript: () => Transcript;
  doubts: number;
  /** The interview's quotes, for the Quotes tab. */
  quotes: QuoteSource;
  tab: ExportTab;
  onTab: (tab: ExportTab) => void;
  onHelp?: (topic: string) => void;
}) {
  const t = useT();
  const uiLanguage = useApp((s) => s.settings.uiLanguage);
  const toast = useApp((s) => s.toast);
  const study = useApp((s) => s.studies.find((x) => x.id === project.studyId));
  const [format, setFormat] = useState<ExportFormat>("docx");
  // The ZIP for the app itself, chosen among the formats.
  const [zip, setZip] = useState(false);
  const pick = (f: ExportFormat) => {
    setZip(false);
    setFormat(f);
  };
  const [timestamps, setTimestamps] = useState(true);
  const [numbering, setNumbering] = useState<ExportOptions["numbering"]>("none");
  const [clean, setClean] = useState(false);
  const [anonymize, setAnonymize] = useState(true);
  const [notation, setNotation] = useNotation();
  const [audioWanted, setWithAudio] = useRemembered<boolean>("pt.exportAudio", false);
  // An imported transcript without a recording has no audio to put alongside; PDF prints only text.
  const audioAvailable = hasAudio(project);
  const withAudio = audioWanted && audioAvailable && format !== "pdf";
  const [audioFormat, setAudioFormat] = useRemembered<AudioFormat>("pt.exportAudioFormat", "mp3");
  const [busy, setBusy] = useState(false);
  const context = exportContext(project, study);
  // Of a video that is still there: when its sound starts (times count from the start of the file),
  // and subtitles can also go into a copy of it.
  const subtitles = format === "srt" || format === "vtt";
  const recording = project.sources.find((s) => s)?.originalPath ?? "";
  const [media, setMedia] = useState<MediaInfo | null>(null);
  const looking = useRef<Promise<MediaInfo | null>>(Promise.resolve(null));
  useEffect(() => {
    if (!open || !isVideoPath(recording)) return;
    let alive = true;
    looking.current = api.mediaInfo(recording).catch(() => null);
    void looking.current.then((info) => alive && setMedia(info));
    return () => {
      alive = false;
    };
  }, [open, recording]);
  const [embedWanted, setEmbed] = useRemembered<boolean>("pt.exportEmbed", false);
  const video = subtitles && !!media?.video;
  // With the audio alongside, times count from the start of that file (it is trimmed already);
  // without it, they match the original recording.
  const offset = withAudio ? 0 : context.offset + (media?.lead ?? 0);
  const quoteExport = useQuoteExport(quotes, () => onOpenChange(false), open && tab === "quotes");

  const run = async () => {
    setBusy(true);
    try {
      // Saved before the video was looked at: its times are needed first.
      const seen = isVideoPath(recording) ? await looking.current : null;
      const lead = seen?.lead ?? 0;
      const embed = embedWanted && subtitles && !!seen?.video;
      // The study can be named after someone from another interview: every interview's rules. When
      // those cannot be read, the header goes without the study.
      const studyName = study && anonymize ? await loadStudyRules(study).then((all) => anonymizeText(study.name, all), () => undefined) : study?.name;
      const options = {
        ...context,
        meta: { ...context.meta, study: studyName },
        offset: withAudio ? 0 : context.offset + lead,
        format,
        timestamps,
        numbering,
        uiLanguage,
        clean,
        anonymize: anonymize ? rules : undefined,
        notation,
      };
      const result = await exportTranscript(getTranscript(), options);
      if (format === "pdf") {
        // The printable page goes to the system print dialog, which saves a PDF; nothing is written here.
        await printHtml(new TextDecoder().decode(result.bytes), result.fileName.replace(/\.[^.]+$/, ""));
        onOpenChange(false);
        return;
      }
      // Next to the recording: a lecture's notes usually belong with its video.
      const path = await pickSavePath(result.fileName, result.extension, await sourceFolderOf(project));
      if (!path) return;
      await api.writeFile(path, result.bytes);
      if (withAudio) await api.exportRecording(project.id, `${path.replace(/\.[^.\\/]+$/, "")}.${audioFormat}`);
      if (embed) {
        // Next to the subtitle file, under its name; never over a file that is there.
        const like = `${path.replace(/\.[^.\\/]+$/, "")}.${recording.split(".").pop()}`;
        const base = videoCopyPath({ path: like, root: null }, { destination: "source", folder: null }, SUBTITLED[uiLanguage]);
        const names = [base, ...Array.from({ length: 98 }, (_, i) => numbered(base, i + 2))];
        const taken = await api.filesExist(names);
        const srt = await exportTranscript(getTranscript(), { ...options, format: "srt", offset: context.offset + lead });
        await api.embedSubtitles(recording, new TextDecoder().decode(srt.bytes), project.language, names[Math.max(0, taken.indexOf(false))]);
      }
      onOpenChange(false);
      toast(t("export.saved", { path }), "ok", { label: t("export.show"), run: () => void api.revealInFolder(path) });
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const onQuotes = tab === "quotes";
  const onZip = !onQuotes && zip;
  const anyBusy = busy || quoteExport.busy;
  const runQuotes = () => quoteExport.run().catch((e) => toast(errorMessage(e), "error"));
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !anyBusy && onOpenChange(o)}
      title={onQuotes ? t("quoteExport.title") : t("export.title")}
      width={600}
      dismissable={!anyBusy}
      footer={
        <>
          <HelpLink
            topic={onQuotes ? "quotes-make-export" : onZip ? "export-share-zip" : "export-formats"}
            className="mr-auto"
            onOpen={(topic) => {
              if (anyBusy) return;
              onOpenChange(false);
              if (onHelp) onHelp(topic);
              else useApp.getState().go({ name: "help", topic });
            }}
          />
          {onZip && <span className="text-xs font-medium text-danger">{t("export.zipWarning")}</span>}
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={anyBusy}>
            {t("common.cancel")}
          </Button>
          {onQuotes ? (
            <Button variant="primary" loading={quoteExport.busy} disabled={quotes.count === 0} onClick={() => void runQuotes()}>
              {quoteExport.busyLabel ?? t("quoteExport.export")}
            </Button>
          ) : onZip ? (
            <Button
              variant="primary"
              icon={<Share2 className="size-4" />}
              disabled={project.status !== "ready"}
              onClick={() => {
                onOpenChange(false);
                void exportShare(t, { project });
              }}
            >
              {t("export.zipSave")}
            </Button>
          ) : (
            <Button variant="primary" loading={busy} onClick={run}>
              {t(format === "pdf" ? "export.print" : "export.saveAs")}
            </Button>
          )}
        </>
      }
    >
      <ExportTabs tab={tab} onTab={onTab} quotes={quotes.count} />
      {onQuotes ? (
        quotes.count === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">{t("quotes.empty")}</p>
        ) : (
          quoteExport.form
        )
      ) : (
      <div className="flex flex-col gap-4">
        <FormatPicker value={format} onChange={pick} zip={{ checked: zip, onPick: () => setZip(true) }} />
        {onZip ? (
          <ZipPanel study={false} />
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
          anonymize={{ rules: rules.length, value: anonymize, onChange: setAnonymize }}
          notation={notation}
          onNotation={setNotation}
        />
        {/* Not a <label>: that would hand clicks on the text to the format list instead of the switch. */}
        {audioAvailable && format !== "pdf" && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3.5 py-3 text-sm">
            <span className="cursor-default" onClick={() => setWithAudio(!withAudio)}>
              {t("export.withAudio")}
              <span className="block text-xs text-muted">{t("export.withAudioHint")}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {withAudio && (
                <Select
                  aria-label={t("quoteExport.audioFormat")}
                  value={audioFormat}
                  onChange={(e) => setAudioFormat(e.target.value as AudioFormat)}
                  className="h-8 text-[13px]"
                >
                  <option value="mp3">MP3</option>
                  <option value="m4a">M4A (AAC)</option>
                  <option value="wav">WAV</option>
                </Select>
              )}
              <Switch checked={withAudio} onChange={setWithAudio} label={t("export.withAudio")} />
            </span>
          </div>
        )}
        {video && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3.5 py-3 text-sm">
            <span className="cursor-default" onClick={() => setEmbed(!embedWanted)}>
              {t("batch.embed")}
              <span className="block text-xs text-muted">{t("export.embedHint")}</span>
            </span>
            <Switch checked={embedWanted} onChange={setEmbed} label={t("batch.embed")} />
          </div>
        )}
        {video && embedWanted && anonymize && rules.length > 0 && (
          <Callout tone="warn" icon={<ShieldAlert />}>
            {t("export.embedPrivacyWarning")}
          </Callout>
        )}
        {withAudio && anonymize && rules.length > 0 && (
          <Callout tone="warn" icon={<ShieldAlert />}>
            {t("export.withAudioPrivacyWarning")}
          </Callout>
        )}
        {offset > 0.5 && (
          <p className="flex gap-2 text-xs leading-relaxed text-muted">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {t("export.offsetNote", { time: formatClock(offset) })}
          </p>
        )}
        {doubts > 0 && (
          <Callout tone="warn" icon={<AlertTriangle />}>
            {t("export.doubtsWarning", { n: doubts })}
          </Callout>
        )}
        </>
        )}
      </div>
      )}
    </Dialog>
  );
}

type AudioFormat = "mp3" | "m4a" | "wav";

/** A choice remembered between exports (whether the audio goes along, and in which format). */
function useRemembered<T extends string | boolean>(key: string, fallback: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const v = localStorage.getItem(key);
      if (v === null) return fallback;
      return (typeof fallback === "boolean" ? v === "1" : v) as T;
    } catch {
      return fallback;
    }
  });
  const set = (v: T) => {
    setValue(v);
    try {
      localStorage.setItem(key, typeof v === "boolean" ? (v ? "1" : "0") : v);
    } catch {
      // Remembering is a convenience only.
    }
  };
  return [value, set];
}

export type ExportTab = "transcript" | "quotes";

/** Transcript or quotes: the same dialog, two tabs. Shared with the study export. */
export function ExportTabs({ tab, onTab, quotes }: { tab: ExportTab; onTab: (tab: ExportTab) => void; quotes: number }) {
  const t = useT();
  return (
    <div className="mb-4">
      <Segmented
        value={tab}
        onChange={onTab}
        options={[
          { value: "transcript", label: t("export.tabTranscript") },
          { value: "quotes", label: `${t("quotes.title")} (${quotes})` },
        ]}
      />
    </div>
  );
}

/**
 * The ZIP for Polarity Transcribe itself: the interview or study as it is in the app, to open
 * again with ZIP import. It sits with the other exports because a student looking for "a copy of
 * my work" looks under Export, not in a menu.
 */
export function ZipPanel({ study }: { study: boolean }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-fg-2">{t(study ? "export.zipStudy" : "export.zipInterview")}</p>
      <Callout tone="warn" icon={<ShieldAlert />}>
        {t("export.zipPrivacy")} {t("export.zipExcluded")}
      </Callout>
    </div>
  );
}
