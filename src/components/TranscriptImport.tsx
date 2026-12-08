// Importing a transcript made outside the app (typed by hand, or corrected in Word): as an
// interview without audio, or linked to its recording ("sync"), which transcribes the recording
// and gives the researcher's own words its times.

import { FileAudio, FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Callout, Dialog, Field, Segmented, TextInput } from "@/components/ui";
import { InterviewLanguagePicker } from "@/components/InterviewLanguagePicker";
import { api, errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { lastInterviewLanguage, rememberInterviewLanguage } from "@/lib/languages";
import { manualTranscript, parseTurns, readTranscriptFile, TRANSCRIPT_EXTENSIONS, type ManualDoc } from "@/lib/manual";
import { pickAudioFiles, pickTranscriptFile } from "@/lib/platform";
import { useApp } from "@/lib/store";
import type { InterviewLanguage } from "@/lib/types";

const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path;

export function TranscriptImportDialog({ open, studyId, onClose }: { open: boolean; studyId: string | null; onClose: () => void }) {
  const t = useT();
  const settings = useApp((s) => s.settings);
  const [path, setPath] = useState<string | null>(null);
  const [doc, setDoc] = useState<ManualDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const studyLanguage = useApp((s) => s.studies.find((x) => x.id === studyId)?.language);
  const [language, setLanguage] = useState<InterviewLanguage>(() => studyLanguage ?? lastInterviewLanguage() ?? settings.uiLanguage);
  // In a study, the study's language; else the last one used.
  useEffect(() => {
    if (open) setLanguage(studyLanguage ?? lastInterviewLanguage() ?? settings.uiLanguage);
  }, [open, studyLanguage, settings.uiLanguage]);
  const [mode, setMode] = useState<"text" | "sync">("text");
  const [audio, setAudio] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setPath(null);
    setDoc(null);
    setError(null);
    setName("");
    setMode("text");
    setAudio(null);
  };
  const close = () => {
    reset();
    onClose();
  };

  const choose = async () => {
    const picked = await pickTranscriptFile(TRANSCRIPT_EXTENSIONS);
    if (!picked) return;
    setPath(picked);
    setError(null);
    try {
      const parsed = parseTurns(readTranscriptFile(picked, await api.readFileBytes(picked)));
      if (parsed.turns.length === 0) throw new Error(t("transcriptImport.empty"));
      setDoc(parsed);
      setName(fileName(picked).replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim());
    } catch (e) {
      setDoc(null);
      setError(errorMessage(e));
    }
  };

  const chooseAudio = async () => {
    const [picked] = await pickAudioFiles(false);
    if (picked) setAudio(picked);
  };

  const run = async () => {
    if (!doc) return;
    const { go, queueImports, refreshStudies, toast } = useApp.getState();
    setBusy(true);
    try {
      rememberInterviewLanguage(language);
      const tagLang = language === "nl" || language === "en" ? undefined : settings.uiLanguage;
      const transcript = manualTranscript(doc, language, tagLang);
      const notes = doc.header.join("\n");
      const title = name.trim() || fileName(path ?? "");
      if (mode === "text") {
        const project = await api.importTextProject(title, language, studyId, transcript, notes);
        if (studyId) void refreshStudies();
        close();
        go({ name: "editor", id: project.id });
        return;
      }
      if (!audio) return;
      const project = await api.createProject(title, language, studyId);
      if (notes) await api.updateProject(project.id, { notes });
      await api.saveManual(project.id, { transcript, pending: true });
      if (studyId) void refreshStudies();
      queueImports(project.id, [audio]);
      close();
      toast(t("transcriptImport.syncStarted"), "ok");
      go({ name: "setup", id: project.id });
    } catch (e) {
      useApp.getState().toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const ready = !!doc && (mode === "text" || !!audio);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !busy && close()}
      title={t("transcriptImport.title")}
      description={t("transcriptImport.description")}
      width={560}
      dismissable={!busy}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void run()} disabled={!ready} loading={busy}>
            {mode === "sync" ? t("transcriptImport.runSync") : t("transcriptImport.run")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" icon={<FileText className="size-4" />} onClick={() => void choose()}>
            {path ? t("transcriptImport.other") : t("transcriptImport.choose")}
          </Button>
          {path ? <span className="min-w-0 truncate text-sm">{fileName(path)}</span> : <span className="text-xs text-muted">{t("transcriptImport.formats")}</span>}
        </div>
        {error && <Callout tone="danger">{error}</Callout>}
        {doc && (
          <>
            <Callout tone={doc.labels.length ? "ok" : "warn"}>
              {doc.labels.length
                ? t("transcriptImport.found", { turns: doc.turns.length, n: doc.labels.length, speakers: doc.labels.join(", ") })
                : t("transcriptImport.noSpeakers")}
              {doc.header.length > 0 && <> {t("transcriptImport.header", { n: doc.header.length })}</>}
            </Callout>
            <ul className="flex flex-col gap-1 rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-fg-2">
              {doc.turns.slice(0, 3).map((turn, i) => (
                <li key={i} className="truncate">
                  {turn.label && <strong className="text-fg">{turn.label}: </strong>}
                  {turn.text}
                </li>
              ))}
            </ul>
            <Field label={t("transcriptImport.name")}>
              <TextInput value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label={t("transcriptImport.language")}>
              <InterviewLanguagePicker value={language} onChange={setLanguage} hints={false} />
            </Field>
            <Field label={t("transcriptImport.audio")} hint={mode === "text" ? t("transcriptImport.textHint") : t("transcriptImport.syncHint")}>
              <Segmented
                size="sm"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "text", label: t("transcriptImport.withoutAudio") },
                  { value: "sync", label: t("transcriptImport.withAudio") },
                ]}
              />
            </Field>
            {mode === "sync" && (
              <div className="-mt-2 flex flex-wrap items-center gap-3">
                <Button variant="secondary" size="sm" icon={<FileAudio className="size-3.5" />} onClick={() => void chooseAudio()}>
                  {audio ? t("transcriptImport.otherAudio") : t("transcriptImport.chooseAudio")}
                </Button>
                {audio && <span className="min-w-0 truncate text-sm">{fileName(audio)}</span>}
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
