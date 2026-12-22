// Batch transcription: a folder (or a pile) of recordings in, one file per recording out. One set
// of options for all of them; nothing is kept in the library unless asked. The run itself lives
// in lib/batch.ts, so it goes on while the researcher works elsewhere in the app.

import {
  AlertCircle,
  Captions,
  CheckCircle2,
  Circle,
  CircleSlash,
  CircleStop,
  Clock,
  FileAudio,
  FileVideo,
  FolderOpen,
  FolderSearch,
  Loader2,
  MessagesSquare,
  Presentation,
  Square,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Frame, OfflineBadge } from "@/components/Frame";
import { HelpButton } from "@/help/HelpLink";
import { InterviewLanguagePicker, rememberInterviewLanguage } from "@/components/InterviewLanguagePicker";
import { Badge, Button, Callout, cx, IconButton, Progress, Segmented, Select, Switch, TextInput, Tooltip } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { ACTIVE, embeds, runs, useBatch, type BatchItem, type ItemState, type OnExists } from "@/lib/batch";
import { BATCH_FORMATS, folderOf, subfolderOf, SUBTITLED } from "@/lib/batchPaths";
import { useT, type TFn } from "@/lib/i18n";
import { onFileDrop, pickAudioFiles, pickFolder } from "@/lib/platform";
import { activeModel, useApp, workFactor } from "@/lib/store";
import { formatClock, formatDuration } from "@/lib/transcript";

const fail = (e: unknown) => void useApp.getState().toast(errorMessage(e), "error");

/** Seconds of recording that a run covers, and how much of it is done (by length). */
function tally(items: BatchItem[]) {
  let total = 0;
  let done = 0;
  for (const i of items) {
    const d = i.duration ?? 0;
    total += d;
    if (i.state === "done") done += d;
    else if (i.state === "transcribing" || i.state === "exporting") done += d * i.fraction;
  }
  return { total, done };
}

function Card({ title, aside, children, className }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-2xl border border-line bg-surface p-4 shadow-card", className)}>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="flex-1 text-[13px] font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function BatchScreen() {
  const t = useT();
  const go = useApp((s) => s.go);
  const phase = useBatch((s) => s.phase);
  const items = useBatch((s) => s.items);
  const config = useBatch((s) => s.config);

  const running = items.filter((i) => runs(i, config));
  const { total } = tally(running);
  const info = useApp((s) => s.info);
  const settings = useApp((s) => s.settings);
  const work = total * workFactor(info, settings);

  // Before the run the footer shows the numbers; during it, the header does.
  const subtitle = phase === "setup" ? t("batch.subtitle") : t("batch.summary", { n: running.length, dur: formatDuration(total), work: formatDuration(work) });

  return (
    <Frame
      title={t("batch.title")}
      subtitle={subtitle}
      onBack={() => go({ name: "home" })}
      actions={
        <>
          <OfflineBadge />
          <HelpButton topic="record-batch" />
        </>
      }
      bodyClassName="flex min-h-0 flex-1 flex-col"
    >
      {phase === "setup" ? <SetupView /> : <RunView />}
    </Frame>
  );
}

// ------------------------------------------------------------------ before the run

function SetupView() {
  const t = useT();
  const go = useApp((s) => s.go);
  const items = useBatch((s) => s.items);
  const config = useBatch((s) => s.config);
  const start = useBatch((s) => s.start);
  const hasModel = useApp((s) => activeModel(s.models, s.settings) !== null);
  const info = useApp((s) => s.info);
  const settings = useApp((s) => s.settings);

  const running = items.filter((i) => runs(i, config));
  const { total } = tally(running);
  const measuring = items.some((i) => i.duration === undefined);

  let blocker: string | null = null;
  if (!hasModel) blocker = t("batch.noModel");
  else if (config.formats.length === 0) blocker = t("batch.noFormat");
  else if (config.destination === "folder" && !config.folder) blocker = t("batch.needFolder");
  else if (items.length > 0 && running.length === 0 && !measuring) blocker = t("batch.nothing");

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-[1120px] gap-4 px-6 pt-4 pb-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <Sources />
          <div className="flex flex-col gap-4">
            <Options />
            <Output />
            <Keep />
          </div>
        </div>
      </div>
      <footer className="flex shrink-0 items-center gap-3 border-t border-line bg-surface px-6 py-3">
        <div className="min-w-0 flex-1 text-[13px]">
          {blocker ? (
            <span className="flex items-center gap-2 text-fg-2">
              <AlertCircle className="size-4 shrink-0 text-warn" />
              <span className="truncate">{blocker}</span>
              {!hasModel && (
                <button className="shrink-0 font-medium text-accent hover:underline" onClick={() => go({ name: "settings" })}>
                  {t("common.settings")}
                </button>
              )}
            </span>
          ) : running.length > 0 ? (
            <span className="text-fg-2">
              {t("batch.summary", { n: running.length, dur: formatDuration(total), work: formatDuration(total * workFactor(info, settings)) })}
              {measuring && <span className="text-muted"> · {t("batch.measuring")}</span>}
            </span>
          ) : null}
        </div>
        <Button variant="primary" disabled={!!blocker || running.length === 0} onClick={start}>
          {t("batch.start", { n: running.length })}
        </Button>
      </footer>
    </>
  );
}

function Sources() {
  const t = useT();
  const items = useBatch((s) => s.items);
  const config = useBatch((s) => s.config);
  const scanning = useBatch((s) => s.scanning);
  const { addPaths, remove, clear, setInclude, setAllIncluded, setConfig } = useBatch.getState();
  const [dragging, setDragging] = useState(false);

  useEffect(() => onFileDrop({ onHover: setDragging, onAnything: (paths) => void addPaths(paths) }), [addPaths]);

  const chooseFolder = async () => {
    try {
      const folder = await pickFolder();
      if (folder) await addPaths([folder]);
    } catch (e) {
      fail(e);
    }
  };
  const chooseFiles = async () => {
    try {
      const paths = await pickAudioFiles(true);
      if (paths.length > 0) await addPaths(paths);
    } catch (e) {
      fail(e);
    }
  };

  const selectable = items.filter((i) => i.duration !== null);
  const allOn = selectable.length > 0 && selectable.every((i) => i.include);

  return (
    <Card
      title={t("batch.sources")}
      className={cx("flex min-h-[320px] flex-col", dragging && "border-accent ring-2 ring-accent/20")}
      aside={
        items.length > 0 && (
          <button className="text-xs font-medium text-fg-2 hover:text-fg" onClick={clear}>
            {t("batch.clear")}
          </button>
        )
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button size="sm" icon={<FolderSearch className="size-4" />} onClick={() => void chooseFolder()} loading={scanning}>
          {t("batch.pickFolder")}
        </Button>
        <Button size="sm" variant="ghost" icon={<FileAudio className="size-4" />} onClick={() => void chooseFiles()}>
          {t("batch.pickFiles")}
        </Button>
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-fg-2">
          <Switch checked={config.recursive} onChange={(recursive) => setConfig({ recursive })} label={t("batch.recursive")} />
          {t("batch.recursive")}
        </label>
      </div>

      {items.length === 0 ? (
        <button
          type="button"
          onClick={() => void chooseFolder()}
          className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-line-strong px-6 py-6 text-center transition-colors hover:border-accent/60 hover:bg-surface-2"
        >
          <span className="mb-3 flex gap-2 text-muted" aria-hidden>
            <FolderOpen className="size-7" />
            <FileVideo className="size-7" />
          </span>
          <span className="text-sm font-semibold">{t("batch.dropTitle")}</span>
          <span className="mt-1 max-w-sm text-[13px] leading-relaxed text-fg-2">{t("batch.dropHint")}</span>
        </button>
      ) : (
        <div className="-mx-1 flex min-h-0 flex-1 flex-col">
          <label className="flex items-center gap-2.5 border-b border-line px-1 pb-2 text-xs text-muted">
            <input type="checkbox" checked={allOn} onChange={(e) => setAllIncluded(e.target.checked)} className="accent-[var(--accent)]" />
            {t("batch.count", { n: items.length })}
          </label>
          <ul className="max-h-[560px] overflow-y-auto">
            {items.map((item) => (
              <SourceRow key={item.path} item={item} skip={config.onExists === "skip"} onInclude={(v) => setInclude(item.path, v)} onRemove={() => remove(item.path)} />
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function SourceRow({ item, skip, onInclude, onRemove }: { item: BatchItem; skip: boolean; onInclude: (v: boolean) => void; onRemove: () => void }) {
  const t = useT();
  const unreadable = item.duration === null;
  const sub = subfolderOf(item);
  const dim = unreadable || !item.include || (item.existing && skip);
  return (
    <li className="group flex items-center gap-2.5 border-b border-line px-1 py-1.5 text-[13px] last:border-0">
      <input
        type="checkbox"
        checked={item.include && !unreadable}
        disabled={unreadable}
        onChange={(e) => onInclude(e.target.checked)}
        className="accent-[var(--accent)]"
        aria-label={item.name}
      />
      <span className={cx("min-w-0 flex-1 truncate", dim && "text-muted")} title={item.path}>
        {sub && <span className="text-muted">{sub} / </span>}
        {item.name}
      </span>
      {unreadable ? (
        <Badge tone="warn">{t("batch.noSound")}</Badge>
      ) : item.existing ? (
        <Tooltip label={t(skip ? "batch.doneBeforeHint" : "batch.existsHint")}>
          <span>
            <Badge tone={skip ? "ok" : "neutral"}>{t(skip ? "batch.doneBefore" : "batch.exists")}</Badge>
          </span>
        </Tooltip>
      ) : null}
      <span className="w-16 shrink-0 text-right text-xs text-muted tabular-nums">
        {item.duration === undefined ? <Loader2 className="ml-auto size-3.5 animate-spin" /> : item.duration !== null ? formatClock(item.duration) : ""}
      </span>
      <IconButton label={t("batch.remove")} size="sm" className="opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={onRemove}>
        <X className="size-3.5" />
      </IconButton>
    </li>
  );
}

function Options() {
  const t = useT();
  const config = useBatch((s) => s.config);
  const setConfig = useBatch((s) => s.setConfig);
  const [glossary, setGlossary] = useState(config.glossary.join(", "));
  const kinds = [
    { id: "lecture", icon: <Presentation />, label: t("library.kindLecture"), hint: t("batch.kindLectureHint") },
    { id: "conversation", icon: <MessagesSquare />, label: t("library.kindConversation"), hint: t("batch.kindConversationHint") },
  ] as const;
  return (
    <Card title={t("batch.settingsTitle")}>
      <div role="radiogroup" aria-label={t("library.importKind")} className="grid grid-cols-2 gap-2">
        {kinds.map((k) => (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={config.kind === k.id}
            onClick={() => setConfig({ kind: k.id })}
            className={cx(
              "flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors",
              config.kind === k.id ? "border-accent bg-accent-soft ring-2 ring-accent/15" : "border-line hover:bg-surface-2",
            )}
          >
            <span className={cx("mt-0.5 shrink-0 [&>svg]:size-4", config.kind === k.id ? "text-accent" : "text-muted")}>{k.icon}</span>
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold">{k.label}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-fg-2">{k.hint}</span>
            </span>
          </button>
        ))}
      </div>
      {/* Stacked: the language picker's hints make it taller than the word list beside it. */}
      <div className="mt-3 flex flex-col gap-3">
        {config.kind === "conversation" && (
          <label className="flex items-center justify-between gap-3">
            <span className="text-[13px] font-medium">{t("batch.speakers")}</span>
            <Select className="w-20" value={String(config.speakers)} onChange={(e) => setConfig({ speakers: Number(e.target.value) })}>
              {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </label>
        )}
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">{t("batch.language")}</span>
          <InterviewLanguagePicker
            value={config.language}
            onChange={(language) => {
              rememberInterviewLanguage(language);
              setConfig({ language });
            }}
          />
        </div>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="text-[13px] font-medium">{t("batch.glossary")}</span>
          <TextInput
            value={glossary}
            placeholder={t("batch.glossaryPlaceholder")}
            onChange={(e) => setGlossary(e.target.value)}
            onBlur={() =>
              setConfig({
                glossary: glossary
                  .split(/[,;\n]/)
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
        </label>
      </div>
    </Card>
  );
}

function Output() {
  const t = useT();
  const lang = useApp((s) => s.settings.uiLanguage);
  const known = useBatch((s) => s.items.length > 0 && s.items.every((i) => i.duration !== undefined));
  const videos = useBatch((s) => s.items.some((i) => i.video));
  const config = useBatch((s) => s.config);
  const setConfig = useBatch((s) => s.setConfig);
  const toggle = (f: (typeof BATCH_FORMATS)[number]) =>
    setConfig({ formats: config.formats.includes(f) ? config.formats.filter((x) => x !== f) : BATCH_FORMATS.filter((x) => x === f || config.formats.includes(x)) });
  const hasLayout = config.formats.some((f) => f === "txt" || f === "docx" || f === "md");

  const chooseFolder = async () => {
    try {
      const folder = await pickFolder(config.folder);
      if (folder) setConfig({ folder, destination: "folder" });
    } catch (e) {
      fail(e);
    }
  };

  return (
    <Card title={t("batch.output")}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">{t("batch.formats")}</span>
          <div className="flex flex-wrap gap-1.5">
            {BATCH_FORMATS.map((f) => {
              const on = config.formats.includes(f);
              return (
                <button
                  key={f}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggle(f)}
                  className={cx(
                    "h-7 rounded-full border px-3 text-xs font-medium transition-colors",
                    on ? "border-accent bg-accent-soft text-accent" : "border-line-strong text-fg-2 hover:bg-surface-2",
                  )}
                >
                  .{f}
                </button>
              );
            })}
          </div>
          {hasLayout && (
            <label className="mt-1 flex cursor-pointer items-center gap-2 text-xs text-fg-2">
              <Switch checked={config.timestamps} onChange={(timestamps) => setConfig({ timestamps })} label={t("batch.timestamps")} />
              {t("batch.timestamps")}
            </label>
          )}
          {config.formats.some((f) => f === "srt" || f === "vtt") && (
            <label className="mt-1 flex cursor-pointer items-start gap-2 rounded-xl bg-surface-2 px-3 py-2.5">
              <Switch checked={config.embed} onChange={(embed) => setConfig({ embed })} label={t("batch.embed")} />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-[13px] font-medium">
                  <Captions className="size-4 text-muted" />
                  {t("batch.embed")}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-fg-2">{t("batch.embedHint", { name: `week 1 (${SUBTITLED[lang]}).mp4` })}</span>
                {embeds(config) && known && !videos && <span className="mt-0.5 block text-xs font-medium text-warn">{t("batch.noVideos")}</span>}
              </span>
            </label>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">{t("batch.destination")}</span>
          <div>
            <Segmented
              value={config.destination}
              onChange={(destination) => (destination === "folder" && !config.folder ? void chooseFolder() : setConfig({ destination }))}
              options={[
                { value: "source", label: t("batch.destSource") },
                { value: "folder", label: t("batch.destFolder") },
              ]}
            />
          </div>
          {config.destination === "folder" && (
            <button
              type="button"
              onClick={() => void chooseFolder()}
              className="mt-1 flex items-center gap-2 rounded-lg border border-line-strong px-2.5 py-1.5 text-left text-xs hover:bg-surface-2"
            >
              <FolderOpen className="size-4 shrink-0 text-muted" />
              <span className={cx("min-w-0 flex-1 truncate", !config.folder && "text-muted")} title={config.folder ?? undefined}>
                {config.folder ?? t("batch.noFolder")}
              </span>
              <span className="shrink-0 font-medium text-accent">{t("batch.change")}</span>
            </button>
          )}
          <span className="text-xs leading-relaxed text-muted">{t(config.destination === "folder" ? "batch.destFolderHint" : "batch.destSourceHint")}</span>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">{t("batch.onExists")}</span>
          <Select value={config.onExists} onChange={(e) => setConfig({ onExists: e.target.value as OnExists })}>
            <option value="skip">{t("batch.onExistsSkip")}</option>
            <option value="overwrite">{t("batch.onExistsOverwrite")}</option>
            <option value="number">{t("batch.onExistsNumber")}</option>
          </Select>
        </label>
      </div>
    </Card>
  );
}

function Keep() {
  const t = useT();
  const config = useBatch((s) => s.config);
  const setConfig = useBatch((s) => s.setConfig);
  const studies = useApp((s) => s.studies);
  return (
    <section className={cx("rounded-2xl border p-4", config.keep ? "border-accent/40 bg-accent-soft/40" : "border-line bg-surface")}>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input type="checkbox" checked={config.keep} onChange={(e) => setConfig({ keep: e.target.checked })} className="mt-0.5 accent-[var(--accent)]" />
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold">{t("batch.keep")}</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-fg-2">{t("batch.keepHint")}</span>
        </span>
      </label>
      {config.keep && studies.length > 0 && (
        <label className="mt-3 flex items-center gap-2 pl-6 text-xs text-fg-2">
          {t("batch.keepStudy")}
          <Select className="h-8 text-xs" value={config.studyId ?? ""} onChange={(e) => setConfig({ studyId: e.target.value || null })}>
            <option value="">{t("batch.noStudy")}</option>
            {studies.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </label>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ during and after the run

function stateLabel(t: TFn, item: BatchItem, skipped: boolean): string {
  if (skipped) return t("batch.state.skipped");
  const labels: Record<ItemState, string> = {
    waiting: t("batch.state.waiting"),
    importing: t("batch.state.importing"),
    queued: t("batch.state.queued"),
    transcribing: t("batch.state.transcribing"),
    exporting: t("batch.state.exporting"),
    done: t("batch.state.done"),
    failed: t("batch.state.failed"),
    stopped: t("batch.state.stopped"),
  };
  return labels[item.state];
}

function RunView() {
  const t = useT();
  const phase = useBatch((s) => s.phase);
  const items = useBatch((s) => s.items);
  const config = useBatch((s) => s.config);
  const stopping = useBatch((s) => s.stopping);
  const { stop, retry, reset } = useBatch.getState();
  const info = useApp((s) => s.info);
  const settings = useApp((s) => s.settings);

  const shown = useMemo(() => items.filter((i) => i.include && i.duration !== null), [items]);
  const running = shown.filter((i) => runs(i, config));
  const { total, done: doneSeconds } = tally(running);
  const doneCount = running.filter((i) => i.state === "done").length;
  const failed = running.filter((i) => i.state === "failed").length;
  const plain = running.filter((i) => i.note).length;
  const leftOver = running.filter((i) => i.state === "failed" || i.state === "stopped" || i.state === "waiting").length;
  const finished = phase === "finished";
  const eta = (total - doneSeconds) * workFactor(info, settings);
  const firstOutput = running.find((i) => i.outputs.length > 0)?.outputs[0];

  const openOutput = () => {
    const path = config.destination === "folder" && config.folder ? config.folder : firstOutput ? folderOf(firstOutput) : null;
    if (path) api.revealInFolder(path).catch(fail);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[920px] flex-col gap-5 px-6 pt-6 pb-10">
        <section className="rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div className="flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-lg font-semibold tracking-tight">
                {finished ? t("batch.finished", { done: doneCount, total: running.length }) : t("batch.progress", { done: doneCount, total: running.length })}
              </div>
              <div className="mt-0.5 text-[13px] text-fg-2">
                {finished
                  ? failed > 0
                    ? t("batch.finishedFailed", { n: failed })
                    : t(config.keep ? "batch.finishedKept" : "batch.finishedGone")
                  : stopping
                    ? t(stopping === "now" ? "batch.stoppingNow" : "batch.stopping")
                    : t("batch.eta", { dur: formatDuration(eta) })}
              </div>
            </div>
            {finished ? (
              <div className="flex shrink-0 gap-2">
                {leftOver > 0 && <Button onClick={retry}>{t("batch.retry", { n: leftOver })}</Button>}
                {firstOutput && (
                  <Button icon={<FolderOpen className="size-4" />} onClick={openOutput}>
                    {t("batch.openFolder")}
                  </Button>
                )}
                <Button variant="primary" onClick={reset}>
                  {t("batch.newBatch")}
                </Button>
              </div>
            ) : (
              <div className="flex shrink-0 gap-2">
                <Button disabled={stopping !== null} onClick={() => void stop("after")}>
                  {t("batch.stopAfter")}
                </Button>
                <Button variant="ghost" icon={<CircleStop className="size-4" />} disabled={stopping === "now"} onClick={() => void stop("now")}>
                  {t("batch.stopNow")}
                </Button>
              </div>
            )}
          </div>
          <Progress className="mt-4" value={total > 0 ? doneSeconds / total : null} tone={finished && failed === 0 ? "ok" : "accent"} />
          {!finished && <p className="mt-3 text-xs text-muted">{t("batch.interviewsFirst")}</p>}
        </section>

        {finished && plain > 0 && (
          <Callout tone="warn" icon={<Captions />}>
            {t("batch.plainNote", { n: plain })}
          </Callout>
        )}
        {finished && failed > 0 && (
          <Callout tone="danger" icon={<AlertCircle />}>
            {t("batch.failedNote")}
          </Callout>
        )}

        <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
          {shown.map((item) => (
            <RunRow key={item.path} item={item} skipped={!runs(item, config)} />
          ))}
        </ul>
      </div>
    </div>
  );
}

function RunRow({ item, skipped }: { item: BatchItem; skipped: boolean }) {
  const t = useT();
  const active = ACTIVE.includes(item.state);
  const icon = skipped ? (
    <CircleSlash className="size-4 text-muted" />
  ) : item.state === "done" ? (
    <CheckCircle2 className="size-4 text-ok" />
  ) : item.state === "failed" ? (
    <AlertCircle className="size-4 text-danger" />
  ) : item.state === "queued" ? (
    <Clock className="size-4 text-accent" />
  ) : active ? (
    <Loader2 className="size-4 animate-spin text-accent" />
  ) : item.state === "stopped" ? (
    <Square className="size-3.5 text-muted" />
  ) : (
    <Circle className="size-4 text-line-strong" />
  );
  const sub = subfolderOf(item);
  return (
    <li className={cx("flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0", active && "bg-accent-soft/30")}>
      <span className="flex w-4 shrink-0 justify-center">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className={cx("truncate text-[13px]", (skipped || item.state === "waiting") && "text-fg-2")} title={item.path}>
          {sub && <span className="text-muted">{sub} / </span>}
          {item.name}
        </div>
        {item.state === "failed" && item.error && <div className="selectable mt-0.5 truncate text-xs text-danger" title={item.error}>{item.error}</div>}
        {item.state === "done" && item.outputs.length > 0 && (
          <div className="mt-0.5 truncate text-xs text-muted" title={item.outputs.join("\n")}>
            {item.outputs.map((o) => o.split(/[\\/]/).pop()).join(" · ")}
          </div>
        )}
        {item.state === "done" && item.note && (
          <div className="selectable mt-0.5 text-xs text-warn" title={item.note}>
            {t("batch.notEmbedded")} <span className="text-muted">{item.note}</span>
          </div>
        )}
        {(item.state === "importing" || item.state === "transcribing") && <Progress className="mt-1.5 max-w-xs" value={item.fraction} />}
      </div>
      <span className="shrink-0 text-xs text-fg-2">
        {stateLabel(t, item, skipped)}
        {item.state === "transcribing" && ` · ${Math.round(item.fraction * 100)}%`}
      </span>
      <span className="w-14 shrink-0 text-right text-xs text-muted tabular-nums">{item.duration ? formatClock(item.duration) : ""}</span>
      {item.state === "done" && item.outputs.length > 0 ? (
        <IconButton label={t("batch.reveal")} size="sm" onClick={() => api.revealInFolder(item.outputs[0]).catch(fail)}>
          <FolderOpen className="size-3.5" />
        </IconButton>
      ) : (
        <span className="size-7 shrink-0" />
      )}
    </li>
  );
}

/** On the start screen while a batch runs or has finished: where it stands, and the way back to it. */
export function BatchPill() {
  const t = useT();
  const go = useApp((s) => s.go);
  const phase = useBatch((s) => s.phase);
  const items = useBatch((s) => s.items);
  const config = useBatch((s) => s.config);
  if (phase === "setup") return null;
  const running = items.filter((i) => runs(i, config));
  const done = running.filter((i) => i.state === "done").length;
  return (
    <Button
      size="sm"
      variant="soft"
      icon={phase === "running" ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
      onClick={() => go({ name: "batch" })}
    >
      {phase === "running" ? t("batch.pill", { done, total: running.length }) : t("batch.pillDone")}
    </Button>
  );
}
