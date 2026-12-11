// Preferences. Every control applies immediately through updateSettings; there is no save step.

import { FolderOpen, Monitor, Moon, Sun, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Frame } from "@/components/Frame";
import { ModelManager } from "@/components/ModelManager";
import { Button, cx, Dialog, IconButton, Segmented, Select, Slider, Switch, TextInput } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { comboLabel, isModifierOnly, isTypingKey, keyCombo, keyName } from "@/lib/keys";
import { useApp } from "@/lib/store";
import type { Language, Settings } from "@/lib/types";
import { useUpdates } from "@/lib/updates";
import { pickFolder } from "@/lib/platform";
import { startWatching, stopWatching } from "@/lib/watch";
import { LogoMark } from "./Welcome";

const LANGUAGE_OPTIONS: { value: Language; label: string }[] = [
  { value: "nl", label: "Nederlands" },
  { value: "en", label: "English" },
];

export function SettingsScreen() {
  const t = useT();
  const settings = useApp((s) => s.settings);
  const info = useApp((s) => s.info);
  const go = useApp((s) => s.go);
  const update = useApp((s) => s.updateSettings);

  // A first transcription may have raced integrated graphics against the processor since start-up.
  useEffect(() => {
    api.appInfo().then((info) => useApp.setState({ info })).catch(() => {});
  }, []);

  const gpuAvailable = !!info?.gpu;
  const gpuHint = info?.gpu
    ? t("settings.gpuFound", { name: info.gpu })
    : info?.gpuSlower
      ? t("settings.gpuSlower", { name: info.gpuSlower })
      : info?.gpuBuild
        ? t("settings.gpuNone")
        : t("settings.gpuUnavailable");
  const threadOptions = Array.from({ length: info?.cpuThreads ?? 0 }, (_, i) => i + 1);

  const updatePhase = useUpdates((s) => s.phase);
  const checkNow = async () => {
    const result = await useUpdates.getState().check();
    if (result === "none") useApp.getState().toast(t("settings.upToDate"), "info");
    else if (result === "error") useApp.getState().toast(t("settings.checkFailed"), "error");
    else go({ name: "home" }); // the update banner is on the home screen
  };

  const openFolder = () => {
    if (!info) return;
    api.revealInFolder(info.dataDir).catch((e) => useApp.getState().toast(errorMessage(e), "error"));
  };

  return (
    <Frame title={t("settings.title")} onBack={() => useApp.getState().goBack()}>
      <div className="mx-auto flex w-full max-w-[720px] flex-col gap-9 px-6 pt-8 pb-16">
        <Section title={t("settings.general")}>
          <Row label={t("settings.uiLanguage")}>
            <Segmented value={settings.uiLanguage} options={LANGUAGE_OPTIONS} onChange={(v) => update({ uiLanguage: v })} />
          </Row>
          <Row label={t("settings.theme")}>
            <Segmented<Settings["theme"]>
              value={settings.theme}
              onChange={(v) => update({ theme: v })}
              options={[
                { value: "system", label: <ThemeLabel icon={<Monitor />} text={t("settings.themeSystem")} /> },
                { value: "light", label: <ThemeLabel icon={<Sun />} text={t("settings.themeLight")} /> },
                { value: "dark", label: <ThemeLabel icon={<Moon />} text={t("settings.themeDark")} /> },
              ]}
            />
          </Row>
        </Section>

        <Section title={t("settings.editorSection")}>
          <Row label={t("settings.rewind")} hint={t("settings.rewindHint")}>
            <Select
              aria-label={t("settings.rewind")}
              value={settings.rewindSeconds}
              onChange={(e) => update({ rewindSeconds: Number(e.target.value) })}
              className="min-w-28"
            >
              {[0, 1, 1.5, 2, 3, 5].map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? t("settings.rewindOff") : `${n.toLocaleString(settings.uiLanguage)} s`}
                </option>
              ))}
            </Select>
          </Row>
          <div className="px-5 py-4">
            <div className="text-xs leading-relaxed text-muted">{t("settings.keysHint", { alt: keyName("Alt") })}</div>
            <div className="mt-3 flex flex-col gap-2.5">
              <KeyRow label={t("settings.keyPlayPause")} value={settings.keyPlayPause} onChange={(v) => update({ keyPlayPause: v })} />
              <KeyRow label={t("settings.keyBack")} value={settings.keyBack} onChange={(v) => update({ keyBack: v })} />
              <KeyRow label={t("settings.keyForward")} value={settings.keyForward} onChange={(v) => update({ keyForward: v })} />
            </div>
          </div>
          <Row label={t("settings.spellcheck")} hint={t("settings.spellcheckHint")}>
            <Switch checked={settings.spellcheck} onChange={(v) => update({ spellcheck: v })} label={t("settings.spellcheck")} />
          </Row>
        </Section>

        <Section title={t("settings.transcription")}>
          <div className="p-5">
            <div className="mb-3 text-[13px] font-medium">{t("models.title")}</div>
            <ModelManager />
          </div>
          <WordList value={settings.glossary} onChange={(glossary) => update({ glossary })} />
          <Row label={t("settings.fastMode")} hint={t("settings.fastModeHint")}>
            <Switch checked={settings.fastMode} onChange={(v) => update({ fastMode: v })} label={t("settings.fastMode")} />
          </Row>
          <Row label={t("settings.useGpu")} hint={gpuHint}>
            <Switch
              checked={gpuAvailable && settings.useGpu}
              disabled={!gpuAvailable}
              onChange={(v) => update({ useGpu: v })}
              label={t("settings.useGpu")}
            />
          </Row>
          <Row label={t("settings.threads")}>
            <Select
              aria-label={t("settings.threads")}
              value={settings.threads}
              onChange={(e) => update({ threads: Number(e.target.value) })}
              className="min-w-36"
            >
              <option value={0}>{t("settings.threadsAuto")}</option>
              {threadOptions.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Row>
          <Row label={t("settings.doubtThreshold")}>
            <div className="flex w-64 items-center gap-3 text-xs text-muted">
              <span>{t("settings.doubtLow")}</span>
              <Slider
                className="flex-1"
                label={t("settings.doubtThreshold")}
                value={settings.doubtThreshold}
                min={0.2}
                max={0.8}
                step={0.05}
                onChange={(v) => update({ doubtThreshold: v })}
              />
              <span>{t("settings.doubtHigh")}</span>
            </div>
          </Row>
        </Section>

        <Section title={t("coding.title")}>
          <Row label={t("settings.coderName")} hint={t("settings.coderNameHint")}>
            <CoderName value={settings.coderName} onChange={(coderName) => update({ coderName })} />
          </Row>
        </Section>

        <Section title={t("watch.title")}>
          <WatchedFolder />
        </Section>

        <Section title={t("settings.privacy")}>
          <div className="flex flex-col gap-4 p-5">
            <p className="text-[13px] leading-relaxed text-fg-2">{t("settings.privacyText")}</p>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium">{t("settings.dataFolder")}</span>
              <div className="flex items-center gap-2">
                <code className="selectable min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-xs break-all text-fg-2">
                  {info?.dataDir ?? "—"}
                </code>
                <Button size="md" icon={<FolderOpen className="size-4" />} onClick={openFolder} disabled={!info}>
                  {t("settings.openFolder")}
                </Button>
              </div>
              <span className="text-xs leading-relaxed text-muted">{t("settings.dataFolderHint")}</span>
            </div>
          </div>
          {info?.store ? (
            <Row label={t("settings.updatesStore")} hint={t("settings.updatesStoreHint")}>
              {null}
            </Row>
          ) : (
            <Row label={t("settings.checkUpdates")} hint={t("settings.checkUpdatesHint")}>
              <div className="flex items-center gap-3">
                <Button size="sm" variant="ghost" onClick={checkNow} disabled={updatePhase === "checking"}>
                  {t("settings.checkNow")}
                </Button>
                <Switch checked={settings.checkUpdates} onChange={(v) => update({ checkUpdates: v })} label={t("settings.checkUpdates")} />
              </div>
            </Row>
          )}
        </Section>

        <Section title={t("help.title")}>
          <div className="flex items-center justify-between gap-4 p-5">
            <span className="text-[13px] text-fg-2">{t("settings.helpHint")}</span>
            <Button size="sm" variant="secondary" onClick={() => useApp.getState().go({ name: "help" })}>
              {t("settings.openHelp")}
            </Button>
          </div>
          <Row label={t("settings.helpLevel")} hint={t("settings.helpLevelHint")}>
            <Segmented
              size="sm"
              value={settings.helpLevel}
              onChange={(helpLevel) => update({ helpLevel })}
              options={[
                { value: "beginner", label: t("help.levelBeginner") },
                { value: "expert", label: t("help.levelExpert") },
              ]}
            />
          </Row>
          <Row label={t("tutorial.showAtStart")} hint={t("tutorial.showAtStartHint")}>
            <div className="flex items-center gap-3">
              <Button size="sm" variant="ghost" onClick={() => useApp.getState().setTutorialOpen(true)}>
                {t("tutorial.openLong")}
              </Button>
              <Switch checked={settings.showTutorial} onChange={(v) => update({ showTutorial: v })} label={t("tutorial.showAtStart")} />
            </div>
          </Row>
        </Section>

        <Section title={t("settings.about")}>
          <div className="flex items-center gap-4 p-5">
            <LogoMark className="size-10" />
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight">Polarity Transcribe</div>
              <div className="mt-0.5 text-xs text-muted">
                {info ? t("settings.version", { v: info.version }) : null}
                {info && __BUILD__.number > 0 && ` · ${t("settings.build", { n: __BUILD__.number, commit: `${__BUILD__.commit}${__BUILD__.dirty ? "*" : ""}`, date: new Date(__BUILD__.date).toLocaleString(settings.uiLanguage === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}`}
                {info && " · "}
                {t("settings.license")}
              </div>
              <div className="mt-0.5 text-xs text-muted">© 2026 Floris Bos · OnPolarity.com</div>
              <div className="mt-1.5 flex gap-3 text-xs">
                <button className="text-accent hover:underline" onClick={() => void api.openProjectPage("home").catch((e) => useApp.getState().toast(errorMessage(e), "error"))}>
                  {t("settings.sourceCode")}
                </button>
                <button className="text-accent hover:underline" onClick={() => void api.openProjectPage("issues").catch((e) => useApp.getState().toast(errorMessage(e), "error"))}>
                  {t("settings.reportProblem")}
                </button>
                <SystemInfo />
              </div>
            </div>
          </div>
        </Section>
      </div>
    </Frame>
  );
}

/** "System information": the text to send along with a support question, shown before it is copied. */
function SystemInfo() {
  const t = useT();
  const [text, setText] = useState<string | null>(null);
  const open = () =>
    api
      .systemInfo()
      .then(setText)
      .catch((e) => useApp.getState().toast(errorMessage(e), "error"));
  const copy = async () => {
    if (text === null) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older webviews: copy through a temporary text field.
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    useApp.getState().toast(t("settings.systemInfoCopied"), "ok");
  };
  return (
    <>
      <button className="text-accent hover:underline" onClick={() => void open()}>
        {t("settings.systemInfo")}
      </button>
      <Dialog
        open={text !== null}
        onOpenChange={(o) => !o && setText(null)}
        title={t("settings.systemInfo")}
        description={t("settings.systemInfoHint")}
        width={680}
        footer={
          <>
            <Button variant="ghost" onClick={() => setText(null)}>
              {t("common.close")}
            </Button>
            <Button variant="primary" onClick={() => void copy()}>
              {t("common.copy")}
            </Button>
          </>
        }
      >
        <pre className="max-h-[50vh] overflow-auto rounded-xl bg-surface-2 p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap select-text">{text}</pre>
      </Dialog>
    </>
  );
}

/**
 * The researcher's own names and terms, given to the recogniser in every transcription after
 * those of the interview and its study. Saved shortly after typing stops, not on every key.
 */
/** The coder's name, saved when the field is left. */
function CoderName({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const t = useT();
  const [name, setName] = useState(value);
  useEffect(() => setName(value), [value]);
  return (
    <TextInput
      value={name}
      onChange={(e) => setName(e.target.value)}
      onBlur={() => name.trim() !== value && onChange(name.trim())}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      placeholder={t("coding.coderPlaceholder")}
      aria-label={t("settings.coderName")}
      className="min-w-56"
    />
  );
}

function WordList({ value, onChange }: { value: string[]; onChange: (words: string[]) => void }) {
  const t = useT();
  const [text, setText] = useState(value.join(", "));
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<string[] | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const parse = (s: string) =>
    s
      .split(/[,;\n]/)
      .map((x) => x.trim())
      .filter(Boolean);
  const flush = () => {
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
    }
    if (pending.current !== null) {
      const words = pending.current;
      pending.current = null;
      onChangeRef.current(words);
    }
  };
  useEffect(() => () => flush(), []);
  // Words added elsewhere (from the editor) show up here.
  useEffect(() => {
    if (pending.current !== null) return;
    if (parse(text).join("\u0000") !== value.join("\u0000")) setText(value.join(", "));
    // Only when the saved list changes, not while typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className="flex flex-col gap-2 px-5 py-4">
      <div className="text-[13px] font-medium">{t("settings.wordList")}</div>
      <p className="text-xs leading-relaxed text-muted">{t("settings.wordListHint")}</p>
      <textarea
        value={text}
        rows={2}
        spellCheck
        placeholder={t("settings.wordListPlaceholder")}
        onChange={(e) => {
          setText(e.target.value);
          const words = parse(e.target.value);
          pending.current = words;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(flush, 600);
        }}
        onBlur={flush}
        className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 text-[13px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
      />
    </div>
  );
}

/** A folder whose new recordings become interviews by themselves (lib/watch.ts). */
function WatchedFolder() {
  const t = useT();
  const settings = useApp((s) => s.settings);
  const studies = useApp((s) => s.studies);
  const update = useApp((s) => s.updateSettings);
  const choose = async () => {
    const folder = await pickFolder(settings.watchFolder || null);
    if (!folder) return;
    const previous = settings.watchFolder;
    try {
      // What is in the folder now stays put: only recordings that arrive from now on count.
      await startWatching(folder);
      if (previous && previous !== folder) void stopWatching(previous);
      update({ watchFolder: folder });
    } catch (e) {
      useApp.getState().toast(errorMessage(e), "error");
    }
  };
  return (
    <>
      <div className="flex flex-col gap-3 px-5 py-4">
        <p className="text-xs leading-relaxed text-muted">{t("watch.hint")}</p>
        <div className="flex items-center gap-2">
          <code className="selectable min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-xs break-all text-fg-2">
            {settings.watchFolder || t("watch.none")}
          </code>
          <Button size="sm" onClick={() => void choose()} icon={<FolderOpen className="size-4" />}>
            {settings.watchFolder ? t("watch.change") : t("watch.choose")}
          </Button>
          {settings.watchFolder && (
            <IconButton
              label={t("watch.stop")}
              onClick={() => {
                void stopWatching();
                update({ watchFolder: "" });
              }}
            >
              <X className="size-4" />
            </IconButton>
          )}
        </div>
      </div>
      {settings.watchFolder && (
        <>
          <Row label={t("watch.study")}>
            <Select aria-label={t("watch.study")} value={settings.watchStudy} onChange={(e) => update({ watchStudy: e.target.value })} className="min-w-48">
              <option value="">{t("watch.library")}</option>
              {studies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Row>
          <Row label={t("watch.transcribe")} hint={t("watch.transcribeHint")}>
            <Switch checked={settings.watchTranscribe} onChange={(v) => update({ watchTranscribe: v })} label={t("watch.transcribe")} />
          </Row>
        </>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2.5 px-1 text-[13px] font-semibold text-fg-2">{title}</h2>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">{children}</div>
    </section>
  );
}

/** Choose a key by pressing it (works for foot pedals, which send key presses). */
function KeyRow({ label, value, onChange }: { label: string; value: string; onChange: (combo: string) => void }) {
  const t = useT();
  const [listening, setListening] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      if (isModifierOnly(e)) return;
      e.preventDefault();
      e.stopPropagation();
      setListening(false);
      if (e.key === "Escape") return;
      const combo = keyCombo(e);
      if (isTypingKey(combo)) {
        setError(true);
        return;
      }
      setError(false);
      onChange(combo);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [listening, onChange]);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1 text-[13px]">{label}</span>
        <button
          type="button"
          onClick={() => {
            setError(false);
            setListening(true);
          }}
          onBlur={() => setListening(false)}
          className={cx(
            "h-8 min-w-36 rounded-lg border px-3 text-sm font-medium",
            listening ? "border-accent bg-accent-soft text-accent" : "border-line-strong bg-surface hover:bg-surface-2",
          )}
        >
          {listening ? t("settings.keyPress") : value ? comboLabel(value) : <span className="font-normal text-muted">{t("settings.keyNone")}</span>}
        </button>
        <IconButton label={t("settings.keyClear")} size="sm" disabled={!value} onClick={() => onChange("")}>
          <X className="size-3.5" />
        </IconButton>
      </div>
      {error && <span className="text-xs text-danger">{t("settings.keyTyping")}</span>}
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-6 px-5 py-4">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">{label}</div>
        {hint && <div className="mt-0.5 text-xs leading-relaxed text-muted">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function ThemeLabel({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 [&>svg]:size-3.5">
      {icon}
      {text}
    </span>
  );
}
