// Only transcription needs a speech model.

import { AlertTriangle, ArrowRight, AudioLines, BookOpen, FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { addDemo } from "@/lib/share";
import { ModelManager } from "@/components/ModelManager";
import { Button, Callout, cx, Segmented } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { activeModel, useApp } from "@/lib/store";
import type { Language } from "@/lib/types";

/** App mark ("two voices"), same drawing as src-tauri/icons/icon.svg: a square split into a
 *  navy and a cream half, one per speaker, with the turn as an oxblood bar on the seam.
 *  Fixed brand colours, so it looks the same in light and dark mode. */
const NAVY = "#12243A";
const CREAM = "#F8F4EC";
const OXBLOOD = "#7A2332";

export function LogoMark({ className }: { className?: string }) {
  const bars = [
    { x: 7.3, h: 9.9, fill: CREAM },
    { x: 13.7, h: 21.4, fill: CREAM },
    { x: 22.1, h: 29.1, fill: OXBLOOD },
    { x: 30.4, h: 18, fill: NAVY },
    { x: 36.9, h: 8.1, fill: NAVY },
  ];
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={cx("size-12", className)}>
      <path d="M11.1 0H24V48H11.1A11.1 11.1 0 0 1 0 36.9V11.1A11.1 11.1 0 0 1 11.1 0Z" fill={NAVY} />
      <path d="M24 0H36.9A11.1 11.1 0 0 1 48 11.1V36.9A11.1 11.1 0 0 1 36.9 48H24Z" fill={CREAM} />
      {bars.map((b) => (
        <rect key={b.x} x={b.x} y={24 - b.h / 2} width="3.9" height={b.h} rx="1.95" fill={b.fill} />
      ))}
    </svg>
  );
}

/** Native names, so each option is recognisable whatever the current language. */
const LANGUAGE_OPTIONS: { value: Language; label: string }[] = [
  { value: "nl", label: "Nederlands" },
  { value: "en", label: "English" },
];

export function Welcome() {
  const t = useT();
  const [step, setStep] = useState<1 | 2>(1);
  const settings = useApp((s) => s.settings);
  const models = useApp((s) => s.models);
  const info = useApp((s) => s.info);
  const updateSettings = useApp((s) => s.updateSettings);

  const hasModel = activeModel(models, settings) !== null;
  const [busy, setBusy] = useState(false);
  const finish = (start?: "audio" | "text") => {
    const { go, setTutorialOpen } = useApp.getState();
    // Someone who chose what to do gets to do it; the tour stays in the sidebar.
    if (start) go({ name: "home", start });
    else setTutorialOpen(settings.showTutorial);
    updateSettings({ onboarded: true });
  };
  const practice = async () => {
    setBusy(true);
    if (await addDemo(t)) finish();
    else setBusy(false);
  };

  // First start: suggest the system's language (the webview reports the OS/user preference).
  // Once the person picks one, that choice stands.
  useEffect(() => {
    try {
      if (localStorage.getItem("pt.languageChosen")) return;
    } catch {
      // No storage: still suggest the system language.
    }
    const system: Language = (navigator.languages?.[0] ?? navigator.language ?? "").toLowerCase().startsWith("nl") ? "nl" : "en";
    if (system !== settings.uiLanguage) updateSettings({ uiLanguage: system });
    // Only on first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const chooseLanguage = (v: Language) => {
    try {
      localStorage.setItem("pt.languageChosen", "1");
    } catch {
      // Remembering is a convenience only; the setting itself is saved.
    }
    updateSettings({ uiLanguage: v });
  };

  return (
    <div className="flex h-full overflow-y-auto bg-bg">
      <div className="m-auto w-full max-w-[560px] px-4 py-4 [@media(max-height:540px)]:py-1">
        <div className="anim-pop rounded-2xl border border-line bg-surface shadow-pop">
          {step === 1 ? (
            <div key="s1" className="anim-fade px-6 py-5 [@media(max-height:540px)]:py-2">
              <div className="flex flex-col items-center text-center">
                <LogoMark className="size-11 drop-shadow-sm [@media(max-height:540px)]:hidden" />
                <h1 className="mt-2 text-[22px] font-semibold tracking-tight text-balance">{t("welcome.title")}</h1>
                <p className="mt-1 max-w-sm text-sm leading-relaxed text-pretty text-fg-2">{t("welcome.lead")}</p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-surface-2 px-4 py-3 [@media(max-height:540px)]:mt-2 [@media(max-height:540px)]:py-1">
                <span className="text-[13px] font-medium" id="welcome-lang">
                  {t("welcome.chooseLanguage")}
                </span>
                <div aria-labelledby="welcome-lang">
                  <Segmented
                    size="sm"
                    value={settings.uiLanguage}
                    options={LANGUAGE_OPTIONS}
                    onChange={chooseLanguage}
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2 [@media(max-height:540px)]:mt-2">
                {([
                  [BookOpen, t("welcome.practice"), t("welcome.practiceHint"), practice],
                  [AudioLines, t("welcome.audio"), t("welcome.audioHint"), () => hasModel ? finish("audio") : setStep(2)],
                  [FileText, t("welcome.text"), t("welcome.textHint"), () => finish("text")],
                ] as const).map(([Icon, title, hint, action]) => (
                  <button
                    key={title}
                    disabled={busy}
                    onClick={action}
                    className="flex items-center gap-3 rounded-xl border border-line p-3 text-left [@media(max-height:540px)]:py-2 hover:border-accent hover:bg-accent-soft disabled:opacity-60"
                  >
                    <Icon className="size-5 shrink-0 text-accent" />
                    <span className="flex-1">
                      <span className="block text-sm font-semibold">{title}</span>
                      <span className="block text-xs text-fg-2">{hint}</span>
                    </span>
                    <ArrowRight className="size-4 text-muted" />
                  </button>
                ))}
              </div>
              <Button variant="ghost" className="mt-2 w-full" disabled={busy} onClick={() => finish()}>
                {t("welcome.library")}
              </Button>
            </div>
          ) : (
            <div key="s2" className="anim-fade px-6 py-5 [@media(max-height:540px)]:py-2">
              <h1 className="text-[20px] font-semibold tracking-tight">{t("models.title")}</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-fg-2">{t("models.intro")}</p>

              {info?.cpuSupported === false && (
                <div className="mt-4">
                  <Callout tone="danger" icon={<AlertTriangle />}>
                    {t("models.cpuUnsupported")}
                  </Callout>
                </div>
              )}

              <div className="mt-5">
                <ModelManager compact />
              </div>

              <div className="mt-7 flex items-center gap-2">
                <Button variant="ghost" onClick={() => setStep(1)}>
                  {t("common.back")}
                </Button>
                <div className="flex-1" />
                {!hasModel && (
                  <Button variant="ghost" onClick={() => finish()}>
                    {t("welcome.skip")}
                  </Button>
                )}
                <Button variant="primary" disabled={!hasModel} onClick={() => finish("audio")}>
                  {t("welcome.start")}
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
