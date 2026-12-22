// Importing a REFI-QDA project (.qdpx): its codebook into a study, and its coded passages onto
// the study's interviews (found by name or by their text), or as new interviews without audio.

import { FileInput } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Callout, Dialog, Select, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { loadLinkedTranscript } from "@/lib/link";
import { MAX_CODES } from "@/lib/coding";
import { stemOf } from "@/lib/batchPaths";
import { useT } from "@/lib/i18n";
import { lastInterviewLanguage } from "@/lib/languages";
import { pickQdpxFile } from "@/lib/platform";
import { codingsFrom, interviewFrom, mergeCodebook, placeSelections, readQdc, readQdpx, suggestInterview, withoutAnnotations, type QdaProject } from "@/lib/qdpxImport";
import { useApp } from "@/lib/store";
import type { Project, Study, Transcript } from "@/lib/types";

const NEW = "new";
const SKIP = "skip";

export function QdpxImportDialog({ open, study, projects, onClose }: { open: boolean; study: Study | null; projects: Project[]; onClose: () => void }) {
  const t = useT();
  const [path, setPath] = useState<string | null>(null);
  const [qda, setQda] = useState<QdaProject | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<{ id: string; name: string; transcript: Transcript }[] | null>(null);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [found, setFound] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  // Codings by someone else (a fellow coder) are kept apart, to compare; the researcher's own are not.
  const [apart, setApart] = useState(false);
  const looksLikeDefaultSelf = (name?: string) => {
    const me = useApp.getState().settings.coderName.trim();
    return !name || (!!me && name === me) || name === "Polarity Transcribe" || (!!study?.interviewer && name === study.interviewer);
  };
  const isMe = (name?: string) => {
    const me = useApp.getState().settings.coderName.trim();
    return !name || (!!me && name === me);
  };

  const inStudy = useMemo(() => projects.filter((p) => p.status === "ready" && (!study || p.studyId === study.id)), [projects, study]);

  useEffect(() => {
    if (!open) {
      setPath(null);
      setQda(null);
      setError(null);
      setCandidates(null);
      setChoice({});
      setFound({});
    }
  }, [open]);

  const choose = async () => {
    const picked = await pickQdpxFile();
    if (!picked) return;
    setPath(picked);
    setError(null);
    setQda(null);
    try {
      const bytes = await api.readFileBytes(picked);
      // A codebook on its own (.qdc) is plain XML, a project a ZIP file.
      const codebook = /\.qdc$/i.test(picked);
      const project = withoutAnnotations(codebook ? readQdc(bytes, stemOf(picked)) : readQdpx(bytes));
      if (codebook ? project.codes.length === 0 : project.sources.length === 0) throw new Error(t(codebook ? "qdpxImport.noCodes" : "qdpxImport.noText"));
      setQda(project);
      setApart(project.coders.some((c) => !looksLikeDefaultSelf(c)));
      const loaded = study ? await Promise.all(inStudy.map(async (p) => ({ id: p.id, name: p.name, transcript: await loadLinkedTranscript(p.id) }))) : [];
      setCandidates(loaded);
      const next: Record<string, string> = {};
      const share: Record<string, number> = {};
      const taken = new Set<string>();
      for (const s of project.sources) {
        const best = suggestInterview(
          s,
          loaded.filter((c) => !taken.has(c.id)),
        );
        if (best) {
          taken.add(best.id);
          next[s.guid] = best.id;
          share[s.guid] = best.found;
        } else next[s.guid] = NEW;
      }
      setChoice(next);
      setFound(share);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const run = async () => {
    if (!qda || !candidates) return;
    const { toast, putStudy, refreshStudies, bumpLibrary, settings } = useApp.getState();
    setBusy(true);
    try {
      // The backend leaves out codes past its limit, and passages with them would vanish.
      const total = mergeCodebook(study?.codes ?? [], qda.codes).codes.length;
      if (total > MAX_CODES) throw new Error(t("qdpxImport.tooMany", { n: total, max: MAX_CODES }));
      let target = study;
      if (!target) target = await api.createStudy(qda.name || t("qdpxImport.studyName"), lastInterviewLanguage() ?? settings.uiLanguage);
      const merged = mergeCodebook(target.codes ?? [], qda.codes);
      const added = merged.codes.length - (target.codes?.length ?? 0);
      target = await api.updateStudy(target.id, { codes: merged.codes, ...(added > 0 ? { codebookEvent: { kind: "imported" as const, n: added } } : {}) });
      putStudy(target);
      let codings = 0;
      let unplaced = 0;
      let interviews = 0;
      for (const source of qda.sources) {
        const where = choice[source.guid] ?? NEW;
        if (where === SKIP || source.text.trim() === "") continue;
        let id = where;
        let transcript = candidates.find((c) => c.id === where)?.transcript;
        if (where === NEW || !transcript) {
          const fresh = interviewFrom(source, target.language, t("qdpxImport.notes", { name: qda.name }));
          transcript = fresh.transcript;
          const made = await api.importTextProject(source.name || t("qdpxImport.untitled"), target.language, target.id, transcript, fresh.notes);
          id = made.id;
          interviews++;
        }
        const { places } = placeSelections(source.text, source.selections, transcript);
        const extras = await api.loadExtras(id);
        const me = settings.coderName.trim() || undefined;
        const result = codingsFrom(
          source.selections,
          places,
          merged.idFor,
          extras.codings ?? [],
          (name) => (apart && !isMe(name) ? name : me),
          me,
        );
        codings += result.codings.length;
        unplaced += result.unplaced;
        if (result.codings.length) await api.saveExtras(id, { ...extras, codings: [...(extras.codings ?? []), ...result.codings].sort((a, b) => a.s - b.s) });
      }
      void refreshStudies();
      bumpLibrary();
      toast(qda.sources.length ? t("qdpxImport.done", { codes: merged.added, codings, interviews }) : t("qdpxImport.doneCodes", { codes: merged.added }), "ok");
      if (unplaced > 0) toast(t("qdpxImport.unplaced", { n: unplaced }), "info");
      onClose();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const onlyCodes = qda?.sources.length === 0;
  const selections = qda?.sources.reduce((n, s) => n + s.selections.length, 0) ?? 0;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t("qdpxImport.title")}
      description={t("qdpxImport.description")}
      width={600}
      dismissable={!busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void run()} disabled={!qda || !candidates} loading={busy}>
            {t("qdpxImport.run")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" icon={<FileInput className="size-4" />} onClick={() => void choose()}>
            {path ? t("transcriptImport.other") : t("qdpxImport.choose")}
          </Button>
          {path && <span className="min-w-0 truncate text-sm">{path.split(/[\\/]/).pop()}</span>}
        </div>
        {error && <Callout tone="danger">{error}</Callout>}
        {qda && !candidates && <Spinner className="size-5" />}
        {qda && candidates && (
          <>
            <Callout tone="ok">
              {onlyCodes
                ? t("qdpxImport.summaryCodes", { name: qda.name || "—", origin: qda.origin || "?", codes: qda.codes.length })
                : t("qdpxImport.summary", { name: qda.name || "—", origin: qda.origin || "?", codes: qda.codes.length, sources: qda.sources.length, selections })}
              {qda.skipped > 0 && <> {t("qdpxImport.skipped", { n: qda.skipped })}</>}
            </Callout>
            {qda.coders.length > 0 && (
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={apart} onChange={(e) => setApart(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
                <span>
                  {t("qdpxImport.apart", { names: qda.coders.join(", ") })}
                  <span className="block text-xs text-muted">{t("qdpxImport.apartHint")}</span>
                </span>
              </label>
            )}
            <p className="text-[13px] text-fg-2">
              {study
                ? t(onlyCodes ? "qdpxImport.intoCodebook" : "qdpxImport.intoStudy", { name: study.name })
                : t(onlyCodes ? "qdpxImport.newCodebook" : "qdpxImport.newStudy", { name: qda.name || t("qdpxImport.studyName") })}
            </p>
            <ul className={onlyCodes ? "hidden" : "flex flex-col divide-y divide-line rounded-xl border border-line"}>
              {qda.sources.map((s) => (
                <li key={s.guid} className="flex items-center gap-3 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{s.name || t("qdpxImport.untitled")}</p>
                    <p className="text-xs text-muted">
                      {t("qdpxImport.passages", { n: s.selections.length })}
                      {found[s.guid] !== undefined && choice[s.guid] !== NEW && choice[s.guid] !== SKIP && <> · {t("qdpxImport.found", { pct: Math.round(found[s.guid] * 100) })}</>}
                    </p>
                  </div>
                  <Select
                    value={choice[s.guid] ?? NEW}
                    onChange={(e) => {
                      const val = e.target.value;
                      setChoice({ ...choice, [s.guid]: val });
                      const cand = candidates.find((c) => c.id === val);
                      setFound((prev) => {
                        const next = { ...prev };
                        if (cand) next[s.guid] = placeSelections(s.text, [], cand.transcript).found;
                        else delete next[s.guid];
                        return next;
                      });
                    }}
                    className="h-8 w-56 text-xs"
                    aria-label={t("qdpxImport.target")}
                  >
                    {candidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    <option value={NEW}>{t("qdpxImport.asNew")}</option>
                    <option value={SKIP}>{t("qdpxImport.skip")}</option>
                  </Select>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Dialog>
  );
}
