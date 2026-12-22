// Recording an interview in the app: either online (Teams, Zoom, Meet — microphone and computer
// sound on two separate tracks) or in the same room (microphone only).
// The recording runs in the backend (pt_core::record) with segment-based automatic failover and
// device-change handling; this screen sets it up, shows live levels and lets the researcher
// switch microphones without stopping.

import { AlertTriangle, Bluetooth, Circle, HardDrive, Headphones, Mic, Monitor, Square, Trash2, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Frame, OfflineBadge } from "@/components/Frame";
import { InterviewLanguagePicker, lastInterviewLanguage, rememberInterviewLanguage } from "@/components/InterviewLanguagePicker";
import { Button, Callout, cx, Dialog, Field, Segmented, Select, Spinner, TextInput } from "@/components/ui";
import { HelpButton } from "@/help/HelpLink";
import { api, errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { detectSpeakerBleed, onlineSetupAdvice, preferredNonBluetoothMic, soundMovedTo } from "@/lib/recordingDevice";
import { useApp } from "@/lib/store";
import { formatClock } from "@/lib/transcript";
import type {
  DeviceTransport,
  InterviewLanguage,
  RecordingDevices,
  RecordingStatus,
  RecordingTrack,
  RecordingTrackStatus,
  TrackSwitch,
} from "@/lib/types";

type Phase = "setup" | "starting" | "recording" | "stopping";
type Mode = "online" | "room";

/** Below this the track is digitally silent: no device, or no permission to use it. */
const SILENT = 0.0005;
const LOW_DISK_BYTES = 2 * 1024 ** 3;
const CRITICAL_DISK_BYTES = 500 * 1024 ** 2;

function notifyBackground(title: string, body: string) {
  if (!document.hidden || typeof Notification === "undefined") return;
  try {
    if (Notification.permission === "granted") {
      new Notification(title, { body, silent: true });
    }
  } catch {
    // WebView may not expose desktop notifications; the in-app banner still shows.
  }
}

export function RecordScreen({ studyId }: { studyId: string | null }) {
  const t = useT();
  const go = useApp((s) => s.go);
  const ui = useApp((s) => s.settings.uiLanguage);
  const os = useApp((s) => s.info?.os);
  const study = useApp((s) => s.studies.find((x) => x.id === studyId) ?? null);

  const dateLabel = new Intl.DateTimeFormat(ui === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date());
  const defaultTitle = (m: Mode) => t(m === "online" ? "record.defaultName" : "record.defaultNameRoom", { date: dateLabel });

  const [devices, setDevices] = useState<RecordingDevices | null>(null);
  const [mode, setMode] = useState<Mode>("online");
  const [name, setName] = useState(() => defaultTitle("online"));
  const [nameTouched, setNameTouched] = useState(false);
  const [language, setLanguage] = useState<InterviewLanguage>(() => lastInterviewLanguage() ?? ui);
  const [mic, setMic] = useState<string>("");
  const [output, setOutput] = useState<string>("");
  const [phase, setPhase] = useState<Phase>("setup");
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<RecordingStatus | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [switchingMic, setSwitchingMic] = useState(false);
  const [switchBanner, setSwitchBanner] = useState<{ text: string; tone: "accent" | "warn" } | null>(null);

  // When each track last had sound (seconds into the recording).
  const heard = useRef<Record<RecordingTrack, number>>({ microphone: 0, system: 0 });
  // Last seen switch sequence per track so we react once per switch.
  const seenSwitch = useRef<Record<RecordingTrack, number>>({ microphone: 0, system: 0 });
  // Background notifications already sent during this recording.
  const notified = useRef<Set<string>>(new Set());

  const systemAvailable = devices?.systemAudio === "available";
  const system = mode === "online" && systemAvailable;
  const globalSystem = devices?.systemAudioMode === "global";

  const changeMode = (next: Mode) => {
    if (busy || testing) return;
    if (next === "online" && !systemAvailable) return;
    setMode(next);
    if (!nameTouched) setName(defaultTitle(next));
  };

  useEffect(() => {
    let live = true;
    api.recordingDevices().then(
      (d) => {
        if (!live) return;
        setDevices(d);
        if (d.systemAudio !== "available") {
          setMode("room");
          if (!nameTouched) setName(defaultTitle("room"));
        }
      },
      (e) => useApp.getState().toast(errorMessage(e), "error"),
    );
    // A recording still running (the screen was left and opened again) is picked up.
    void api.recordingStatus().then((s) => {
      if (live && s) {
        heard.current = { microphone: s.seconds, system: s.seconds };
        seenSwitch.current = {
          microphone: s.tracks.find((x) => x.track === "microphone")?.lastSwitch?.seq ?? 0,
          system: s.tracks.find((x) => x.track === "system")?.lastSwitch?.seq ?? 0,
        };
        setMode(s.tracks.some((x) => x.track === "system") ? "online" : "room");
        setStatus(s);
        setPhase("recording");
      }
    });
    return () => {
      live = false;
    };
    // Only on initial mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the device lists fresh both while setting up and while recording (so plugging in or
  // unplugging a headset shows up in the live mic switcher too). Pause during the recording test
  // and guard against overlapping calls so Core Audio / WASAPI queries cannot pile up.
  const watchDevices = (phase === "setup" && !testing) || phase === "recording";
  useEffect(() => {
    if (!watchDevices) return;
    let live = true;
    let inFlight = false;
    let last = "";
    const refresh = () => {
      if (document.hidden || inFlight) return;
      inFlight = true;
      void api
        .recordingDevices()
        .then(
          (d) => {
            const key = JSON.stringify([d.microphones, d.outputs, d.freeBytes]);
            if (!live || key === last) return;
            last = key;
            setDevices(d);
            // A chosen device that is gone (or is now the default) falls back to automatic default.
            setMic((m) => (m && !d.microphones.some((x) => x.id === m && !x.isDefault) ? "" : m));
            setOutput((o) => (o && !d.outputs.some((x) => x.id === o && !x.isDefault) ? "" : o));
          },
          () => undefined,
        )
        .finally(() => {
          inFlight = false;
        });
    };
    refresh();
    const timer = window.setInterval(refresh, phase === "setup" ? 3000 : 4000);
    const media = navigator.mediaDevices;
    media?.addEventListener?.("devicechange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.clearInterval(timer);
      media?.removeEventListener?.("devicechange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [watchDevices, phase]);

  const formatSwitch = (track: RecordingTrack, sw: TrackSwitch) => {
    const trackLabel = t(track === "microphone" ? (system ? "record.you" : "record.micRoom") : "record.them");
    switch (sw.reason) {
      case "default_changed":
        return t("record.switchedDefault", { track: trackLabel, device: sw.device });
      case "fallback":
        return t("record.switchedFallback", { track: trackLabel, device: sw.device });
      case "reconnected":
        return t("record.switchedReconnected", { device: sw.device });
      case "manual":
        return t("record.switchedManual", { device: sw.device });
    }
  };

  useEffect(() => {
    if (phase !== "recording") return;
    const timer = window.setInterval(() => {
      void api.recordingStatus().then((s) => {
        if (!s) return;
        for (const tr of s.tracks) {
          if (tr.level > SILENT) heard.current[tr.track] = s.seconds;
          if (tr.lastSwitch && tr.lastSwitch.seq > seenSwitch.current[tr.track]) {
            seenSwitch.current[tr.track] = tr.lastSwitch.seq;
            const text = formatSwitch(tr.track, tr.lastSwitch);
            const warn = tr.lastSwitch.reason === "fallback" || tr.lastSwitch.reason === "reconnected";
            setSwitchBanner({ text, tone: warn ? "warn" : "accent" });
            if (warn) notifyBackground(t("record.notifyTitle"), text);
          }
          if (tr.problem) {
            const key = `problem:${tr.track}:${tr.problem}`;
            if (!notified.current.has(key)) {
              notified.current.add(key);
              const trackLabel = t(tr.track === "microphone" ? (system ? "record.you" : "record.micRoom") : "record.them");
              notifyBackground(t("record.notifyTitle"), t("record.problem", { track: trackLabel, msg: tr.problem }));
            }
          }
        }
        if (s.seconds > 15 && s.seconds - heard.current.microphone > 15 && !notified.current.has("mic-silent")) {
          notified.current.add("mic-silent");
          notifyBackground(t("record.notifyTitle"), t(os === "macos" ? "record.silentMicMac" : "record.silentMicWindows"));
        }
        if (
          s.tracks.some((x) => x.track === "system") &&
          s.seconds > 30 &&
          heard.current.microphone > 5 &&
          s.seconds - heard.current.system > 30 &&
          !notified.current.has("sys-silent")
        ) {
          notified.current.add("sys-silent");
          notifyBackground(t("record.notifyTitle"), t(os === "macos" ? "record.quietSystemMac" : "record.quietSystem"));
        }
        if (s.freeBytes !== null && s.freeBytes < CRITICAL_DISK_BYTES && !notified.current.has("disk-critical")) {
          notified.current.add("disk-critical");
          notifyBackground(t("record.notifyTitle"), t("record.lowDiskCritical", { mb: Math.max(1, Math.round(s.freeBytes / 1024 ** 2)) }));
        }
        setStatus(s);
      });
    }, 200);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, os, system]);

  const start = async () => {
    setPhase("starting");
    heard.current = { microphone: 0, system: 0 };
    seenSwitch.current = { microphone: 0, system: 0 };
    notified.current.clear();
    setSwitchBanner(null);
    try {
      if (!studyId) rememberInterviewLanguage(language);
      await api.startRecording({
        microphone: mic || null,
        system,
        output: globalSystem ? null : output || null,
        context: { name: name.trim() || defaultTitle(mode), language, studyId },
      });
      setPhase("recording");
    } catch (e) {
      setPhase("setup");
      useApp.getState().toast(t("record.startFailed", { msg: errorMessage(e) }), "error");
    }
  };

  const switchMicLive = async (nextMic: string) => {
    setMic(nextMic);
    setSwitchingMic(true);
    try {
      await api.switchRecordingMicrophone(nextMic || null);
      heard.current.microphone = status?.seconds ?? 0;
    } catch (e) {
      useApp.getState().toast(errorMessage(e), "error");
    } finally {
      setSwitchingMic(false);
    }
  };

  const stop = async () => {
    const hadSystem = !!level("system");
    setPhase("stopping");
    try {
      const project = await api.stopRecording();
      if (studyId) void useApp.getState().refreshStudies();
      if (hadSystem && project.splitStereo === false) {
        useApp.getState().toast(t("record.finishedSystemSilent"), "info");
      }
      go({ name: "setup", id: project.id });
    } catch (e) {
      // Recorder may already have stopped (e.g. recording < 1 s or render error): do not trap the user.
      const still = await api.recordingStatus().catch(() => null);
      const msg = errorMessage(e);
      const kept = !still && !msg.includes("the recording is empty") && !msg.includes("no recording is running");
      if (still) {
        setStatus(still);
        setPhase("recording");
      } else {
        setStatus(null);
        setPhase("setup");
      }
      useApp.getState().toast(kept ? t("record.notFinished", { msg }) : msg, "error");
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
  const formLocked = busy || testing;
  const recording = phase === "recording" || phase === "stopping";
  const locked = recording || formLocked;
  useEffect(() => {
    useApp.getState().setRecordingActive(locked);
  }, [locked]);
  useEffect(() => () => useApp.getState().setRecordingActive(false), []);
  const level = (track: RecordingTrack) => status?.tracks.find((x) => x.track === track);
  const seconds = status?.seconds ?? 0;
  const systemTrack = level("system");
  // In Windows 10 PerDevice mode with an explicitly pinned output, warn if the OS default moved away.
  const movedTo = recording && !globalSystem && output !== "" && systemTrack && devices ? soundMovedTo(systemTrack, devices.outputs) : null;
  const micSilent = recording && seconds > 5 && seconds - heard.current.microphone > 5;
  const systemQuiet = recording && !!systemTrack && !movedTo && seconds > 20 && seconds - heard.current.system > 20;
  const problems = (status?.tracks ?? []).filter((x) => x.problem);

  const selectedMic = devices
    ? (mic ? devices.microphones.find((d) => d.id === mic) : devices.microphones.find((d) => d.isDefault) ?? devices.microphones[0]) ?? null
    : null;
  const activeOutput = devices
    ? (output && !globalSystem ? devices.outputs.find((d) => d.id === output) : devices.outputs.find((d) => d.isDefault) ?? devices.outputs[0]) ?? null
    : null;
  const fallbackMic = devices ? preferredNonBluetoothMic(devices.microphones) : null;
  const advice = system ? onlineSetupAdvice(selectedMic, activeOutput) : null;
  const lowDiskSetup = !recording && devices?.freeBytes != null && devices.freeBytes < LOW_DISK_BYTES;
  const criticalDiskRecording = recording && status?.freeBytes != null && status.freeBytes < CRITICAL_DISK_BYTES;

  const trackSub = (tr: RecordingTrackStatus | undefined) => {
    if (!tr) return undefined;
    const khz = tr.rate > 0 ? `${Math.round(tr.rate / 100) / 10} kHz` : "";
    const bt = tr.transport === "bluetooth" && tr.rate > 0 && tr.rate <= 16000 ? ` · ${t("record.bluetoothCallQuality")}` : "";
    return [tr.device, khz].filter(Boolean).join(" · ") + bt;
  };

  return (
    <Frame
      title={t("record.title")}
      subtitle={study ? t("record.inStudy", { study: study.name }) : t("record.subtitle")}
      onBack={locked ? undefined : () => go({ name: "home" })}
      actions={
        <>
          <OfflineBadge />
          {!locked && <HelpButton topic="record-online" />}
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-6 py-6">
        {!recording ? (
          <>
            <Field label={t("record.name")}>
              <TextInput
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameTouched(true);
                }}
                disabled={formLocked}
              />
            </Field>
            {!studyId && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium">{t("record.language")}</span>
                <InterviewLanguagePicker value={language} onChange={setLanguage} />
              </div>
            )}

            <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card">
              <TrackRow icon={mode === "online" ? <Monitor /> : <Users />} title={t("record.modeLabel")}>
                <div className="flex flex-col gap-2">
                  <Segmented<Mode>
                    value={mode}
                    onChange={changeMode}
                    options={[
                      { value: "online", label: t("record.modeOnline") },
                      { value: "room", label: t("record.modeRoom") },
                    ]}
                  />
                  {devices !== null && !systemAvailable ? (
                    <span className="text-xs leading-relaxed text-muted">
                      {t(devices.systemAudio === "needs_newer_macos" ? "record.needsMacos" : "record.unavailable")}
                    </span>
                  ) : mode === "room" ? (
                    <span className="text-xs leading-relaxed text-muted">{t("record.roomHint")}</span>
                  ) : null}
                </div>
              </TrackRow>

              <div className="h-px bg-line" />

              <TrackRow icon={<Mic />} title={mode === "online" ? t("record.you") : t("record.micRoom")}>
                <div className="flex flex-col gap-2">
                  <Select value={mic} onChange={(e) => setMic(e.target.value)} disabled={formLocked || !devices} aria-label={t("record.microphone")}>
                    {(devices?.microphones ?? []).map((d) => (
                      <option key={d.id} value={d.isDefault ? "" : d.id}>
                        {d.isDefault ? t("record.defaultDeviceAuto", { name: d.name }) : d.name}
                      </option>
                    ))}
                  </Select>
                  {selectedMic?.transport === "bluetooth" && (
                    <Callout tone="warn" icon={<Bluetooth />}>
                      <div className="flex flex-col gap-2">
                        <span>{t("record.bluetoothWarn")}</span>
                        {fallbackMic && (
                          <div>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setMic(fallbackMic.isDefault ? "" : fallbackMic.id)}
                              disabled={formLocked}
                            >
                              {t("record.useBuiltIn", { name: fallbackMic.name })}
                            </Button>
                          </div>
                        )}
                      </div>
                    </Callout>
                  )}
                </div>
              </TrackRow>

              {mode === "online" && (
                <>
                  <div className="h-px bg-line" />
                  <TrackRow icon={<Monitor />} title={t("record.them")}>
                    {devices === null ? (
                      <Spinner />
                    ) : systemAvailable ? (
                      <div className="flex flex-col gap-2">
                        {!globalSystem && (
                          <Select value={output} onChange={(e) => setOutput(e.target.value)} disabled={formLocked} aria-label={t("record.output")}>
                            {devices.outputs.map((d) => (
                              <option key={d.id} value={d.isDefault ? "" : d.id}>
                                {d.isDefault ? t("record.defaultDeviceAuto", { name: d.name }) : d.name}
                              </option>
                            ))}
                          </Select>
                        )}
                        <span className="text-xs leading-relaxed text-muted">
                          {globalSystem ? t("record.globalSystemHint") : t("record.systemHint")}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs leading-relaxed text-muted">
                        {t(devices.systemAudio === "needs_newer_macos" ? "record.needsMacos" : "record.unavailable")}
                      </span>
                    )}
                  </TrackRow>
                </>
              )}
            </section>

            {lowDiskSetup && devices?.freeBytes != null && (
              <Callout tone="warn" icon={<HardDrive />}>
                {t("record.lowDisk", { gb: (devices.freeBytes / 1024 ** 3).toLocaleString(ui === "nl" ? "nl-NL" : "en-GB", { maximumFractionDigits: 1 }) })}
              </Callout>
            )}

            <RecordingTest
              disabled={busy || !devices || devices.microphones.length === 0}
              globalSystem={globalSystem}
              options={{ microphone: mic || null, system, output: globalSystem ? null : output || null }}
              onTestingChange={setTesting}
            />

            <Callout
              tone={advice?.kind === "speakers" || advice?.kind === "speakers_camera" ? "warn" : "accent"}
              icon={system ? <Headphones /> : <Users />}
            >
              {system
                ? advice?.kind === "speakers_camera"
                  ? `${t("record.setupSpeakersCamera", { output: advice.outputName, mic: advice.micName })} ${t("record.consent")}`
                  : advice?.kind === "speakers"
                    ? `${t("record.setupSpeakers", { output: advice.outputName })} ${t("record.consent")}`
                    : advice?.kind === "headphones_ok"
                      ? `${t("record.setupHeadphonesOk", { output: advice.outputName, mic: advice.micName })} ${t("record.consent")}`
                      : `${t("record.headphones")} ${t("record.consent")}`
                : t("record.consent")}
            </Callout>

            <div className="flex justify-end">
              <Button
                variant="primary"
                onClick={() => void start()}
                disabled={formLocked || !devices || devices.microphones.length === 0}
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
              <Meter
                icon={<Mic />}
                label={level("system") ? t("record.you") : t("record.micRoom")}
                sub={trackSub(level("microphone"))}
                level={level("microphone")?.level ?? 0}
                tick={seconds}
              />
              {level("system") && (
                <Meter icon={<Monitor />} label={t("record.them")} sub={trackSub(level("system"))} level={level("system")?.level ?? 0} tick={seconds} />
              )}
              {devices && devices.microphones.length > 1 && (
                <>
                  <div className="h-px bg-line" />
                  <div className="flex items-center gap-3">
                    <span className="w-[180px] shrink-0 text-xs font-medium text-muted">{t("record.switchMic")}</span>
                    <Select
                      value={mic}
                      onChange={(e) => void switchMicLive(e.target.value)}
                      disabled={busy || switchingMic}
                      aria-label={t("record.switchMic")}
                      className="min-w-0 flex-1"
                    >
                      {devices.microphones.map((d) => (
                        <option key={d.id} value={d.isDefault ? "" : d.id}>
                          {d.isDefault ? t("record.defaultDeviceAuto", { name: d.name }) : d.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </>
              )}
            </section>

            {switchBanner && <Callout tone={switchBanner.tone}>{switchBanner.text}</Callout>}
            {criticalDiskRecording && status?.freeBytes != null && (
              <Callout tone="danger" icon={<AlertTriangle />}>
                {t("record.lowDiskCritical", { mb: Math.max(1, Math.round(status.freeBytes / 1024 ** 2)) })}
              </Callout>
            )}
            {movedTo && systemTrack && (
              <Callout tone="warn">{t("record.soundMoved", { now: movedTo.name, recorded: systemTrack.device })}</Callout>
            )}
            {micSilent && <Callout tone="warn">{t(os === "macos" ? "record.silentMicMac" : "record.silentMicWindows")}</Callout>}
            {systemQuiet && <Callout tone="accent">{t(os === "macos" ? "record.quietSystemMac" : "record.quietSystem")}</Callout>}
            {problems.map((p) => (
              <Callout key={p.track} tone="danger">
                {t("record.problem", { track: t(p.track === "microphone" ? (level("system") ? "record.you" : "record.micRoom") : "record.them"), msg: p.problem ?? "" })}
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
            <p className="text-xs leading-relaxed text-muted">{t(level("system") ? "record.afterStop" : "record.afterStopRoom")}</p>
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

type Verdict = "ok" | "soft" | "quiet" | "silent";
type Test =
  | { phase: "idle" }
  | { phase: "starting" }
  | { phase: "mic" | "system"; left: number; liveMic: number; liveSys: number; tick: number }
  | { phase: "done"; mic: Verdict; micBluetoothLowRate: number | null; system: Verdict | null; speakerBleed: boolean; error?: string };

/** A voice reaches this level easily; a muted or wrong microphone stays below it. */
const HEARD = 0.01;
/** Comfortable voice level; below this (but above HEARD) works, though the mic is quite soft. */
const COMFORTABLE = 0.045;
const MIC_SECONDS = 5;
const TONE_SECONDS = 3;

/**
 * Records a few seconds without keeping anything: the microphone while the researcher speaks,
 * then (in online mode) the computer's sound while the app plays a chime on the output being
 * recorded. Shows live bouncing levels during the test, checks whether speakers bleed into the
 * microphone during the chime, and discards everything afterwards.
 */
function RecordingTest({
  disabled,
  globalSystem,
  options,
  onTestingChange,
}: {
  disabled: boolean;
  globalSystem: boolean;
  options: { microphone: string | null; system: boolean; output: string | null };
  onTestingChange: (testing: boolean) => void;
}) {
  const t = useT();
  const [test, setTest] = useState<Test>({ phase: "idle" });
  const running = test.phase === "starting" || test.phase === "mic" || test.phase === "system";
  const cancelledRef = useRef(false);
  const runningRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
      if (runningRef.current) void api.discardRecording().catch(() => undefined);
    };
  }, []);

  const run = async () => {
    cancelledRef.current = false;
    runningRef.current = true;
    let peakMic = 0;
    let peakSys = 0;
    const toneMicSamples: number[] = [];
    let micTransport: DeviceTransport = "other";
    let micRate = 0;
    let tick = 0;
    const watch = async (phase: "mic" | "system", seconds: number) => {
      const end = Date.now() + seconds * 1000;
      let phaseTick = 0;
      while (Date.now() < end && !cancelledRef.current) {
        const s = await api.recordingStatus().catch(() => null);
        if (cancelledRef.current) return;
        if (!s) throw new Error(t("record.testStopped"));
        let liveMic = 0;
        let liveSys = 0;
        for (const tr of s.tracks) {
          if (tr.track === "microphone") {
            liveMic = tr.level;
            if (phase === "mic") {
              peakMic = Math.max(peakMic, tr.level);
            }
            micTransport = tr.transport;
            if (tr.rate > 0) micRate = tr.rate;
          }
          if (tr.track === "system" && phase === "system") {
            liveSys = tr.level;
            peakSys = Math.max(peakSys, tr.level);
          }
        }
        // Skip the first ~450 ms of the chime phase so any tail from the user's test speech settles.
        if (phase === "system" && phaseTick >= 3) {
          toneMicSamples.push(liveMic);
        }
        phaseTick += 1;
        tick += 1;
        setTest({ phase, left: Math.ceil((end - Date.now()) / 1000), liveMic, liveSys, tick });
        await new Promise((r) => window.setTimeout(r, 150));
      }
    };
    const micVerdict = (peak: number): Verdict => (peak >= COMFORTABLE ? "ok" : peak >= HEARD ? "soft" : peak > SILENT ? "quiet" : "silent");
    const sysVerdict = (peak: number): Verdict => (peak >= HEARD ? "ok" : peak > SILENT ? "quiet" : "silent");
    const btLow = () => (micTransport === "bluetooth" && micRate > 0 && micRate <= 16000 ? micRate : null);
    onTestingChange(true);
    try {
      setTest({ phase: "starting" });
      // `includeSelf: true` lets global system-audio capture hear our own test chime.
      await api.startRecording({ ...options, includeSelf: true, context: { name: "test", language: "nl", studyId: null } });
      if (cancelledRef.current) return;
      setTest({ phase: "mic", left: MIC_SECONDS, liveMic: 0, liveSys: 0, tick: 0 });
      await watch("mic", MIC_SECONDS);
      if (cancelledRef.current) return;
      if (options.system) {
        const chime = api.playTestTone(options.output, TONE_SECONDS);
        chime.catch(() => undefined);
        await watch("system", TONE_SECONDS);
        if (cancelledRef.current) return;
        await chime;
      }
      if (!cancelledRef.current) {
        setTest({
          phase: "done",
          mic: micVerdict(peakMic),
          micBluetoothLowRate: btLow(),
          system: options.system ? sysVerdict(peakSys) : null,
          speakerBleed: options.system && detectSpeakerBleed(peakSys, toneMicSamples),
        });
      }
    } catch (e) {
      if (!cancelledRef.current) {
        setTest({
          phase: "done",
          mic: micVerdict(peakMic),
          micBluetoothLowRate: btLow(),
          system: options.system ? sysVerdict(peakSys) : null,
          speakerBleed: false,
          error: errorMessage(e),
        });
      }
    } finally {
      runningRef.current = false;
      // Nothing of the test is kept.
      await api.discardRecording().catch(() => undefined);
      if (!cancelledRef.current) onTestingChange(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold">{t("record.testTitle")}</p>
          <p className="text-xs leading-relaxed text-fg-2">{t(options.system ? "record.testHint" : "record.testHintRoom")}</p>
        </div>
        <Button variant="secondary" onClick={() => void run()} disabled={disabled || running} icon={running ? <Spinner /> : <Mic className="size-4" />}>
          {running ? t("record.testRunning") : t("record.testRun")}
        </Button>
      </div>
      {test.phase === "starting" && (
        <div className="flex flex-col gap-1">
          <p className="text-[13px] font-medium">{t("record.starting")}</p>
          <p className="text-xs text-muted">{t("record.permission")}</p>
        </div>
      )}
      {(test.phase === "mic" || test.phase === "system") && (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-medium">{test.phase === "mic" ? t("record.testSpeak", { n: test.left }) : t("record.testTone", { n: test.left })}</p>
          <Meter icon={<Mic />} label={options.system ? t("record.you") : t("record.micRoom")} level={test.liveMic} tick={test.tick} />
          {options.system && <Meter icon={<Monitor />} label={t("record.them")} level={test.liveSys} tick={test.tick} />}
        </div>
      )}
      {test.phase === "done" && (
        <div className="flex flex-col gap-2">
          {test.error && <Callout tone="danger">{t("record.testError", { msg: test.error })}</Callout>}
          <Callout tone={test.mic === "ok" ? (test.micBluetoothLowRate ? "warn" : "ok") : test.mic === "soft" ? "warn" : "danger"}>
            {test.mic === "ok"
              ? test.micBluetoothLowRate
                ? t("record.testMicBluetooth", { khz: Math.round(test.micBluetoothLowRate / 1000) })
                : t("record.testMicOk")
              : test.mic === "soft"
                ? test.micBluetoothLowRate
                  ? t("record.testMicBluetooth", { khz: Math.round(test.micBluetoothLowRate / 1000) })
                  : t("record.testMicSoft")
                : test.mic === "quiet"
                  ? t("record.testMicQuiet")
                  : t("record.testMicSilent")}
          </Callout>
          {test.system !== null && (
            <Callout tone={test.system === "ok" ? "ok" : "danger"}>
              {test.system === "ok" ? t("record.testSystemOk") : t(globalSystem ? "record.testSystemSilentGlobal" : "record.testSystemSilent")}
            </Callout>
          )}
          {test.speakerBleed && <Callout tone="warn">{t("record.testSpeakerBleed")}</Callout>}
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
function Meter({ icon, label, sub, level, tick }: { icon: React.ReactNode; label: string; sub?: string; level: number; tick: number }) {
  const [shown, setShown] = useState(0);
  const target = level > 0 ? Math.max(0, Math.min(1, (20 * Math.log10(level) + 60) / 60)) : 0;
  useEffect(() => {
    setShown((s) => {
      const next = Math.max(target, s * 0.7);
      return next < 0.005 ? 0 : next;
    });
  }, [target, level, tick]);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-3">
        <span className="flex w-[180px] shrink-0 items-center gap-2 text-[13px] font-medium [&>svg]:size-4 [&>svg]:text-muted">
          {icon}
          {label}
        </span>
        <div
          className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-3"
          role="meter"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(shown * 100)}
        >
          <div
            className={cx("h-full rounded-full transition-[width] duration-150", shown > 0.92 ? "bg-danger" : "bg-ok")}
            style={{ width: `${Math.round(shown * 100)}%` }}
          />
        </div>
      </div>
      {sub && <span className="pl-[192px] text-[11px] text-muted">{sub}</span>}
    </div>
  );
}
