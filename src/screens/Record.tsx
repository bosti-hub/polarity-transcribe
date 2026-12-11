// Recording an online interview (Teams, Zoom, Meet): the microphone and the computer's sound on
// two tracks, so the app knows who said what from the track instead of guessing from voices.
// The recording itself runs in the backend (pt_core::record); this screen starts it, shows the
// levels and, when it stops, opens the new interview's setup.

import { Circle, Headphones, Mic, Monitor, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Frame, OfflineBadge } from "@/components/Frame";
import { HelpButton } from "@/help/HelpLink";
import { InterviewLanguagePicker, lastInterviewLanguage, rememberInterviewLanguage } from "@/components/InterviewLanguagePicker";
import { Button, Callout, cx, Dialog, Field, Select, Spinner, Switch, TextInput } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { soundMovedTo } from "@/lib/recordingDevice";
import { formatClock } from "@/lib/transcript";
import type { AudioDevice, InterviewLanguage, RecordingDevices, RecordingStatus, RecordingTrack } from "@/lib/types";

type Phase = "setup" | "starting" | "recording" | "stopping";

/** Below this the track is digitally silent: no device, or no permission to use it. */
const SILENT = 0.0005;

export function RecordScreen({ studyId }: { studyId: string | null }) {
  const t = useT();
  const go = useApp((s) => s.go);
  const ui = useApp((s) => s.settings.uiLanguage);
  const os = useApp((s) => s.info?.os);
  const study = useApp((s) => s.studies.find((x) => x.id === studyId) ?? null);

  const [devices, setDevices] = useState<RecordingDevices | null>(null);
  const [name, setName] = useState(() => {
    const date = new Intl.DateTimeFormat(ui === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date());
    return t("record.defaultName", { date });
  });
  const [language, setLanguage] = useState<InterviewLanguage>(() => lastInterviewLanguage() ?? ui);
  const [mic, setMic] = useState<string>("");
  const [system, setSystem] = useState(true);
  const [output, setOutput] = useState<string>("");
  const [phase, setPhase] = useState<Phase>("setup");
  const [status, setStatus] = useState<RecordingStatus | null>(null);
  const [discarding, setDiscarding] = useState(false);
  // When each track last had sound (seconds into the recording).
  const heard = useRef<Record<RecordingTrack, number>>({ microphone: 0, system: 0 });
  // The computer's sound went to another device than the one recorded, since `since` seconds.
  const [moved, setMoved] = useState<{ to: AudioDevice; since: number } | null>(null);
  const statusRef = useRef<RecordingStatus | null>(null);
  statusRef.current = status;

  useEffect(() => {
    let live = true;
    api.recordingDevices().then(
      (d) => {
        if (!live) return;
        setDevices(d);
        setSystem(d.systemAudio === "available");
      },
      (e) => useApp.getState().toast(errorMessage(e), "error"),
    );
    // A recording still running (the screen was left and opened again) is picked up.
    void api.recordingStatus().then((s) => {
      if (live && s) {
        heard.current = { microphone: s.seconds, system: s.seconds };
        setStatus(s);
        setPhase("recording");
      }
    });
    return () => {
      live = false;
    };
  }, []);

  // A headset plugged in (or taken out) while this screen is open shows up in the lists. The
  // system says so to the web view on some platforms (devicechange); asking again every few
  // seconds covers the rest. Lists that did not change leave the screen alone.
  const setup = phase === "setup";
  useEffect(() => {
    if (!setup) return;
    let live = true;
    let last = "";
    const refresh = () => {
      if (document.hidden) return;
      void api.recordingDevices().then(
        (d) => {
          const key = JSON.stringify([d.microphones, d.outputs]);
          if (!live || key === last) return;
          last = key;
          setDevices((prev) => (prev ? { ...prev, microphones: d.microphones, outputs: d.outputs } : d));
          // A chosen device that is gone (or is now the default) falls back to the default.
          setMic((m) => (m && !d.microphones.some((x) => x.id === m && !x.isDefault) ? "" : m));
          setOutput((o) => (o && !d.outputs.some((x) => x.id === o && !x.isDefault) ? "" : o));
        },
        () => undefined,
      );
    };
    refresh();
    const timer = window.setInterval(refresh, 3000);
    const media = navigator.mediaDevices;
    media?.addEventListener?.("devicechange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.clearInterval(timer);
      media?.removeEventListener?.("devicechange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [setup]);

  useEffect(() => {
    if (phase !== "recording") return;
    const timer = window.setInterval(() => {
      void api.recordingStatus().then((s) => {
        if (!s) return;
        for (const tr of s.tracks) if (tr.level > SILENT) heard.current[tr.track] = s.seconds;
        setStatus(s);
      });
    }, 200);
    return () => window.clearInterval(timer);
  }, [phase]);

  // While recording, the device lists are read again too: a headset connected halfway through
  // becomes the system's default, Teams and Zoom usually follow, and the device the app records
  // falls silent. The app cannot switch along, so it says so (see soundMovedTo).
  const recordingNow = phase === "recording";
  useEffect(() => {
    if (!recordingNow) return;
    let live = true;
    const refresh = () => {
      void api.recordingDevices().then(
        (d) => {
          const now = statusRef.current;
          const track = now?.tracks.find((x) => x.track === "system");
          if (!live || !now || !track) return;
          const to = soundMovedTo(track, d.outputs);
          setMoved((prev) => (!to ? null : prev?.to.id === to.id ? prev : { to, since: now.seconds }));
        },
        () => undefined,
      );
    };
    const timer = window.setInterval(refresh, 3000);
    const media = navigator.mediaDevices;
    media?.addEventListener?.("devicechange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.clearInterval(timer);
      media?.removeEventListener?.("devicechange", refresh);
      window.removeEventListener("focus", refresh);
      setMoved(null);
    };
  }, [recordingNow]);

  const start = async () => {
    setPhase("starting");
    heard.current = { microphone: 0, system: 0 };
    try {
      if (!studyId) rememberInterviewLanguage(language);
      await api.startRecording({
        microphone: mic || null,
        system: system && devices?.systemAudio === "available",
        output: output || null,
        context: { name: name.trim() || t("record.title"), language, studyId },
      });
      setPhase("recording");
    } catch (e) {
      setPhase("setup");
      useApp.getState().toast(t("record.startFailed", { msg: errorMessage(e) }), "error");
    }
  };

  const stop = async () => {
    setPhase("stopping");
    try {
      const project = await api.stopRecording();
      if (studyId) void useApp.getState().refreshStudies();
      go({ name: "setup", id: project.id });
    } catch (e) {
      // Recorder may already have stopped (e.g. recording < 1 s or render error): do not trap the user.
      const still = await api.recordingStatus().catch(() => null);
      if (still) {
        setStatus(still);
        setPhase("recording");
      } else {
        setStatus(null);
        setPhase("setup");
      }
      useApp.getState().toast(errorMessage(e), "error");
    }
  };

  const discard = async () => {
    setDiscarding(false);
    try {
      await api.discardRecording();
      go({ name: "home" });
    } catch (e) {
      useApp.getState().toast(errorMessage(e), "error");
    }
  };

  const busy = phase === "starting" || phase === "stopping";
  const recording = phase === "recording" || phase === "stopping";
  const level = (track: RecordingTrack) => status?.tracks.find((x) => x.track === track);
  const seconds = status?.seconds ?? 0;
  const micSilent = recording && seconds > 5 && seconds - heard.current.microphone > 5;
  // Sound still arriving on the recorded device after the switch means the call stayed there.
  const soundGone = recording && moved !== null && heard.current.system <= moved.since + 1 ? moved.to : null;
  const systemQuiet = !soundGone && recording && !!level("system") && seconds > 20 && seconds - heard.current.system > 20;
  const problems = (status?.tracks ?? []).filter((x) => x.problem);

  return (
    <Frame
      title={t("record.title")}
      subtitle={study ? t("record.inStudy", { study: study.name }) : t("record.subtitle")}
      onBack={recording || busy ? undefined : () => go({ name: "home" })}
      actions={
        <>
          <OfflineBadge />
          <HelpButton topic="record-online" />
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-6 py-6">
        {!recording ? (
          <>
            <Field label={t("record.name")}>
              <TextInput value={name} onChange={(e) => setName(e.target.value)} disabled={busy} />
            </Field>
            {!studyId && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium">{t("record.language")}</span>
                <InterviewLanguagePicker value={language} onChange={setLanguage} />
              </div>
            )}

            <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card">
              <TrackRow icon={<Mic />} title={t("record.you")}>
                <Select value={mic} onChange={(e) => setMic(e.target.value)} disabled={busy || !devices} aria-label={t("record.microphone")}>
                  {(devices?.microphones ?? []).map((d) => (
                    <option key={d.id} value={d.isDefault ? "" : d.id}>
                      {d.isDefault ? t("record.defaultDevice", { name: d.name }) : d.name}
                    </option>
                  ))}
                </Select>
              </TrackRow>
              <div className="h-px bg-line" />
              <TrackRow icon={<Monitor />} title={t("record.them")}>
                {devices?.systemAudio === "available" ? (
                  <div className="flex flex-col gap-2">
                    <label className="flex items-center gap-2 text-[13px]">
                      <Switch checked={system} onChange={setSystem} label={t("record.system")} disabled={busy} />
                      {t("record.system")}
                    </label>
                    {system && (
                      <Select value={output} onChange={(e) => setOutput(e.target.value)} disabled={busy} aria-label={t("record.output")}>
                        {devices.outputs.map((d) => (
                          <option key={d.id} value={d.isDefault ? "" : d.id}>
                            {d.isDefault ? t("record.defaultDevice", { name: d.name }) : d.name}
                          </option>
                        ))}
                      </Select>
                    )}
                    {system ? (
                      <span className="text-xs leading-relaxed text-muted">{t("record.systemHint")}</span>
                    ) : (
                      <Callout tone="warn">{t("record.micOnlyHint")}</Callout>
                    )}
                  </div>
                ) : (
                  <span className="text-xs leading-relaxed text-muted">
                    {devices === null ? <Spinner /> : t(devices.systemAudio === "needs_newer_macos" ? "record.needsMacos" : "record.unavailable")}
                  </span>
                )}
              </TrackRow>
            </section>

            <RecordingTest
              disabled={busy || !devices || devices.microphones.length === 0}
              options={{ microphone: mic || null, system: system && devices?.systemAudio === "available", output: output || null }}
            />

            <Callout tone="accent" icon={<Headphones />}>
              {t("record.headphones")} {t("record.consent")}
            </Callout>

            <div className="flex justify-end">
              <Button
                variant="primary"
                onClick={() => void start()}
                disabled={busy || !devices || devices.microphones.length === 0}
                icon={phase === "starting" ? <Spinner className="text-accent-fg" /> : <Circle className="size-3 fill-current" />}
              >
                {phase === "starting" ? t("record.starting") : t("record.start")}
              </Button>
            </div>
            {phase === "starting" && <p className="text-right text-xs text-muted">{t("record.permission")}</p>}
          </>
        ) : (
          <>
            <section className="flex flex-col items-center gap-1 rounded-2xl border border-line bg-surface px-6 py-8 shadow-card">
              <span className="flex items-center gap-2 text-[13px] font-medium text-danger">
                <span className="size-2.5 animate-pulse rounded-full bg-danger" />
                {t("record.recording")}
              </span>
              <span className="font-mono text-4xl font-semibold tabular-nums tracking-tight">{formatClock(seconds)}</span>
              <span className="text-xs text-muted">{name}</span>
            </section>

            <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card">
              <Meter icon={<Mic />} label={t("record.you")} level={level("microphone")?.level ?? 0} tick={seconds} />
              {level("system") && <Meter icon={<Monitor />} label={t("record.them")} level={level("system")?.level ?? 0} tick={seconds} />}
            </section>

            {micSilent && <Callout tone="warn">{t(os === "macos" ? "record.silentMicMac" : "record.silentMicWindows")}</Callout>}
            {soundGone && (
              <Callout tone="warn">{t("record.soundMoved", { now: soundGone.name, recorded: level("system")?.device ?? "" })}</Callout>
            )}
            {systemQuiet && <Callout tone="accent">{t(os === "macos" ? "record.quietSystemMac" : "record.quietSystem")}</Callout>}
            {problems.map((p) => (
              <Callout key={p.track} tone="danger">
                {t("record.problem", { track: t(p.track === "microphone" ? "record.you" : "record.them"), msg: p.problem ?? "" })}
              </Callout>
            ))}

            <div className="flex items-center justify-between gap-2">
              <Button variant="ghost" onClick={() => setDiscarding(true)} disabled={busy} icon={<Trash2 className="size-4" />}>
                {t("record.discard")}
              </Button>
              <Button
                variant="primary"
                onClick={() => void stop()}
                disabled={busy}
                icon={phase === "stopping" ? <Spinner className="text-accent-fg" /> : <Square className="size-3 fill-current" />}
              >
                {phase === "stopping" ? t("record.stopping") : t("record.stop")}
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted">{t("record.afterStop")}</p>
          </>
        )}
      </div>

      <Dialog
        open={discarding}
        onOpenChange={(o) => !o && setDiscarding(false)}
        title={t("record.discardTitle")}
        description={t("record.discardText")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDiscarding(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" onClick={() => void discard()}>
              {t("record.discard")}
            </Button>
          </>
        }
      />
    </Frame>
  );
}

// ------------------------------------------------------------------ the recording test

type Verdict = "ok" | "quiet" | "silent";
type Test =
  | { phase: "idle" }
  | { phase: "mic" | "system"; left: number; mic: number; sys: number }
  | { phase: "done"; mic: Verdict; system: Verdict | null; error?: string };

/** A voice reaches this level easily; a muted or wrong microphone stays below it. */
const HEARD = 0.01;
const MIC_SECONDS = 5;
const TONE_SECONDS = 3;

/**
 * Records a few seconds without keeping anything: the microphone while the researcher speaks,
 * then the computer's sound while the app plays a chime on the output being recorded (from the
 * backend, so it reaches the chosen device and not just the default one). Says plainly what does
 * not work. The recording is always thrown away, also when something goes wrong halfway.
 */
function RecordingTest({ disabled, options }: { disabled: boolean; options: { microphone: string | null; system: boolean; output: string | null } }) {
  const t = useT();
  const [test, setTest] = useState<Test>({ phase: "idle" });
  const running = test.phase === "mic" || test.phase === "system";

  const run = async () => {
    let mic = 0;
    let sys = 0;
    const watch = async (phase: "mic" | "system", seconds: number) => {
      const end = Date.now() + seconds * 1000;
      while (Date.now() < end) {
        const s = await api.recordingStatus().catch(() => null);
        if (!s) throw new Error(t("record.testStopped"));
        for (const tr of s.tracks) {
          if (tr.track === "microphone") mic = Math.max(mic, tr.level);
          if (tr.track === "system" && phase === "system") sys = Math.max(sys, tr.level);
        }
        setTest({ phase, left: Math.ceil((end - Date.now()) / 1000), mic, sys });
        await new Promise((r) => window.setTimeout(r, 150));
      }
    };
    const verdict = (peak: number): Verdict => (peak >= HEARD ? "ok" : peak > SILENT ? "quiet" : "silent");
    try {
      setTest({ phase: "mic", left: MIC_SECONDS, mic: 0, sys: 0 });
      await api.startRecording({ ...options, context: { name: "test", language: "nl", studyId: null } });
      await watch("mic", MIC_SECONDS);
      if (options.system) {
        // Watched to the end also when the chime fails; its error is reported after that.
        const chime = api.playTestTone(options.output, TONE_SECONDS);
        chime.catch(() => undefined);
        await watch("system", TONE_SECONDS);
        await chime;
      }
      setTest({ phase: "done", mic: verdict(mic), system: options.system ? verdict(sys) : null });
    } catch (e) {
      setTest({ phase: "done", mic: verdict(mic), system: options.system ? verdict(sys) : null, error: errorMessage(e) });
    } finally {
      // Nothing of the test is kept.
      await api.discardRecording().catch(() => undefined);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold">{t("record.testTitle")}</p>
          <p className="text-xs leading-relaxed text-fg-2">{t("record.testHint")}</p>
        </div>
        <Button variant="secondary" onClick={() => void run()} disabled={disabled || running} icon={running ? <Spinner /> : <Mic className="size-4" />}>
          {running ? t("record.testRunning") : t("record.testRun")}
        </Button>
      </div>
      {running && (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-medium">{test.phase === "mic" ? t("record.testSpeak", { n: test.left }) : t("record.testTone", { n: test.left })}</p>
          <Meter icon={<Mic />} label={t("record.you")} level={test.mic} tick={test.left} />
          {options.system && <Meter icon={<Monitor />} label={t("record.them")} level={test.sys} tick={test.left} />}
        </div>
      )}
      {test.phase === "done" && (
        <div className="flex flex-col gap-2">
          {test.error && <Callout tone="danger">{t("record.testError", { msg: test.error })}</Callout>}
          <Callout tone={test.mic === "ok" ? "ok" : "danger"}>
            {test.mic === "ok" ? t("record.testMicOk") : test.mic === "quiet" ? t("record.testMicQuiet") : t("record.testMicSilent")}
          </Callout>
          {test.system !== null && (
            <Callout tone={test.system === "ok" ? "ok" : "danger"}>
              {test.system === "ok" ? t("record.testSystemOk") : t("record.testSystemSilent")}
            </Callout>
          )}
        </div>
      )}
    </section>
  );
}

function TrackRow({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[180px_1fr] items-start gap-3">
      <span className="flex items-center gap-2 pt-1.5 text-[13px] font-medium [&>svg]:size-4 [&>svg]:text-muted">
        {icon}
        {title}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A level meter: -60 dB to 0 dB, with a slow fall so short sounds stay visible. */
function Meter({ icon, label, level, tick }: { icon: React.ReactNode; label: string; level: number; tick: number }) {
  const [shown, setShown] = useState(0);
  const target = level > 0 ? Math.max(0, Math.min(1, (20 * Math.log10(level) + 60) / 60)) : 0;
  useEffect(() => {
    setShown((s) => {
      const next = Math.max(target, s * 0.7);
      return next < 0.005 ? 0 : next;
    });
  }, [target, level, tick]);
  return (
    <div className="flex items-center gap-3">
      <span className="flex w-[180px] shrink-0 items-center gap-2 text-[13px] font-medium [&>svg]:size-4 [&>svg]:text-muted">
        {icon}
        {label}
      </span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-3" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(shown * 100)}>
        <div
          className={cx("h-full rounded-full transition-[width] duration-150", shown > 0.92 ? "bg-danger" : "bg-ok")}
          style={{ width: `${Math.round(shown * 100)}%` }}
        />
      </div>
    </div>
  );
}
