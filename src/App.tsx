import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Tutorial } from "./components/Tutorial";
import { cx, Spinner, TooltipProvider } from "./components/ui";
import { topicForRoute } from "./help/HelpLink";
import { api, errorMessage, events } from "./lib/api";
import { translate } from "./lib/i18n";
import type { TFn } from "./lib/i18n";
import { useApp } from "./lib/store";
import { learnText } from "./lib/voices";
import { watchFolder } from "./lib/watch";
import { BatchScreen } from "./screens/Batch";
import { Editor } from "./screens/Editor";
import { Home } from "./screens/Home";
import { ProgressScreen } from "./screens/Progress";
import { RecordScreen } from "./screens/Record";
import { SettingsScreen } from "./screens/Settings";
import { HelpScreen } from "./screens/Help";
import { Setup } from "./screens/Setup";
import { Welcome } from "./screens/Welcome";

function useTheme() {
  const theme = useApp((s) => s.settings.theme);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
}

function Toasts() {
  const toasts = useApp((s) => s.toasts);
  const dismiss = useApp((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-96 max-w-[90vw] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="anim-pop pointer-events-auto flex items-start gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-3 text-[13px] shadow-pop"
        >
          <span className={cx("mt-0.5", t.tone === "error" ? "text-danger" : t.tone === "ok" ? "text-ok" : "text-accent")}>
            {t.tone === "error" ? <AlertCircle className="size-4" /> : t.tone === "ok" ? <CheckCircle2 className="size-4" /> : <Info className="size-4" />}
          </span>
          <span className="selectable min-w-0 flex-1 break-words">{t.message}</span>
          {t.action && (
            <button
              className="shrink-0 font-medium text-accent hover:underline"
              onClick={() => {
                t.action!.run();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button aria-label="Close" className="shrink-0 text-muted hover:text-fg" onClick={() => dismiss(t.id)}>
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function App() {
  const ready = useApp((s) => s.ready);
  const route = useApp((s) => s.route);
  const onboarded = useApp((s) => s.settings.onboarded);
  const lang = useApp((s) => s.settings.uiLanguage);
  useTheme();

  useEffect(() => {
    useApp
      .getState()
      .init()
      .catch((e) => useApp.getState().toast(errorMessage(e), "error"));
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // The tour opens once per start, as soon as the app is ready (for a first start: right after
  // the welcome screens), unless it was switched off.
  const tourDecided = useRef(false);
  useEffect(() => {
    if (!ready || !onboarded || tourDecided.current) return;
    tourDecided.current = true;
    const { settings, setTutorialOpen } = useApp.getState();
    if (settings.showTutorial) setTutorialOpen(true);
  }, [ready, onboarded]);

  // New recordings in a watched folder become interviews (Settings).
  useEffect(() => {
    if (ready) watchFolder();
  }, [ready]);

  // A recording cut short (the app closed or crashed while recording) becomes an interview.
  useEffect(() => {
    if (!ready) return;
    api.recoverRecordings().then(
      (made) => {
        const { toast, go, bumpLibrary, settings } = useApp.getState();
        for (const p of made) {
          toast(translate(settings.uiLanguage, "record.recovered", { name: p.name }), "ok", {
            label: translate(settings.uiLanguage, "record.open"),
            run: () => go({ name: "setup", id: p.id }),
          });
        }
        if (made.length > 0) {
          bumpLibrary();
          if (made.some((p) => p.studyId)) void useApp.getState().refreshStudies();
        }
      },
      () => {},
    );
  }, [ready]);

  // The macOS menu bar: Help > Manual and the app menu's Settings.
  useEffect(() => {
    const un = events.menu((id) => {
      const { go, route, settings, recordingActive } = useApp.getState();
      if (!settings.onboarded || recordingActive) return;
      if (id === "help") go({ name: "help", topic: topicForRoute(route) });
      else if (id === "settings") go({ name: "settings" });
    });
    return () => void un.then((f) => f());
  }, []);

  // Voice recognition (proof of concept): say whether marking an interview checked taught the
  // app the interviewer's voice, and if not, why.
  useEffect(() => {
    const un = events.voicesChanged((c) => {
      const { toast, settings, studies } = useApp.getState();
      const lang = settings.uiLanguage;
      const t: TFn = (key, params) => translate(lang, key, params);
      const label = studies.find((s) => s.id === c.studyId)?.interviewerLabel ?? "Interviewer";
      for (const r of c.learned) {
        if (r.outcome === "learned") toast(t("study.voice.toastLearned", { name: r.name }), "ok");
        else toast(t("study.voice.toastSkipped", { name: r.name, reason: learnText(t, r, label, lang) }), "info");
      }
    });
    return () => void un.then((f) => f());
  }, []);

  // The webview's own context menu and file-drop navigation make no sense in a desktop app.
  useEffect(() => {
    const prevent = (e: Event) => e.preventDefault();
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
    };
  }, []);

  let screen;
  if (!ready) {
    screen = (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-6" />
      </div>
    );
  } else if (!onboarded) {
    screen = <Welcome />;
  } else {
    switch (route.name) {
      case "home":
        screen = <Home />;
        break;
      case "setup":
        screen = <Setup key={route.id} projectId={route.id} />;
        break;
      case "progress":
        screen = <ProgressScreen key={route.id} projectId={route.id} />;
        break;
      case "editor":
        screen = <Editor key={`${route.id}:${route.at ?? ""}:${route.model ? "m" : ""}:${route.reload ?? ""}`} projectId={route.id} at={route.at} model={route.model} />;
        break;
      case "settings":
        screen = <SettingsScreen />;
        break;
      case "help":
        screen = <HelpScreen />;
        break;
      case "batch":
        screen = <BatchScreen />;
        break;
      case "record":
        screen = <RecordScreen studyId={route.studyId} />;
        break;
    }
  }

  return (
    <TooltipProvider>
      <div className="h-full">{screen}</div>
      {ready && onboarded && <Tutorial />}
      <Toasts />
    </TooltipProvider>
  );
}
