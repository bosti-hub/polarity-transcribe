// Reading a corrected version of an interview back in: the text was exported, corrected in Word
// (or another editor) and now takes the place of the interview's text. The corrected text leads;
// its words get the times of the current text, so codings and quotes stay on their passages.

import { FileText } from "lucide-react";
import { useState } from "react";
import { Button, Callout, Dialog } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import {
  dropExportHeader,
  docxParagraphs,
  EXPORT_HEADER_STYLES,
  resyncTranscript,
  textParagraphs,
  TRANSCRIPT_EXTENSIONS,
  type Resync,
} from "@/lib/manual";
import { pickTranscriptFile } from "@/lib/platform";
import { formatClock } from "@/lib/transcript";
import type { AnonymizeRule, Coding, Transcript } from "@/lib/types";

const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path;

/** The first lines, quoted and cut short, and how many more there are. */
const quoteLines = (lines: string[]) =>
  lines
    .slice(0, 2)
    .map((l) => `“${l.length > 60 ? `${l.slice(0, 59)}…` : l}”`)
    .join(", ") + (lines.length > 2 ? ` (+${lines.length - 2})` : "");

/** Below this share of words found in the current text, the file is probably another interview. */
const LOW_MATCH = 0.5;

export function CorrectedImportDialog({
  open,
  current,
  codings,
  rules,
  offset,
  onClose,
  onApply,
}: {
  open: boolean;
  /** The interview's text as it is now (saved). */
  current: Transcript | null;
  codings: Coding[];
  /** Pseudonym rules, to put names back for placeholders of a pseudonymised export. */
  rules: AnonymizeRule[];
  /** Where the recording starts on the clock shown to the user. */
  offset: number;
  onClose: () => void;
  onApply: (result: Resync) => Promise<void>;
}) {
  const t = useT();
  const [path, setPath] = useState<string | null>(null);
  const [result, setResult] = useState<Resync | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setPath(null);
    setResult(null);
    setError(null);
    onClose();
  };

  const choose = async () => {
    if (!current) return;
    const picked = await pickTranscriptFile(TRANSCRIPT_EXTENSIONS);
    if (!picked) return;
    setPath(picked);
    setError(null);
    try {
      const bytes = await api.readFileBytes(picked);
      const raw = picked.toLowerCase().endsWith(".docx") ? docxParagraphs(bytes, EXPORT_HEADER_STYLES) : textParagraphs(bytes);
      const lines = dropExportHeader(
        raw,
        current.speakers.map((s) => s.name),
      );
      setResult(resyncTranscript(lines, current, codings, rules));
    } catch (e) {
      setResult(null);
      setError(errorMessage(e) === "no text" ? t("transcriptImport.empty") : errorMessage(e));
    }
  };

  const apply = async () => {
    if (!result) return;
    setBusy(true);
    try {
      await onApply(result);
      close();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const share = result ? result.matched / Math.max(1, result.words) : 0;
  const missing = result?.missing ?? [];
  const spans =
    missing
      .slice(0, 3)
      .map((m) => `${formatClock(m.s + offset)}–${formatClock(m.e + offset)}`)
      .join(", ") + (missing.length > 3 ? ` (+${missing.length - 3})` : "");
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !busy && close()}
      title={t("corrected.title")}
      description={t("corrected.description")}
      width={560}
      dismissable={!busy}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void apply()} disabled={!result} loading={busy}>
            {t("corrected.run")}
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
        {result && (
          <>
            <Callout tone={share < LOW_MATCH ? "warn" : "ok"}>
              {t("corrected.found", { turns: result.turns, pct: Math.round(100 * share) })}
              {share < LOW_MATCH && <> {t("corrected.lowMatch")}</>}
            </Callout>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-fg-2">
              {spans && <li>{t("corrected.leftOut", { spans })}</li>}
              {result.newSpeakers.length > 0 && <li>{t("corrected.newSpeakers", { names: result.newSpeakers.join(", ") })}</li>}
              {result.orphaned > 0 && <li className="text-warn">{t("corrected.orphaned", { n: result.orphaned })}</li>}
              {result.notRead.length > 0 && <li className="text-warn">{t("corrected.notRead", { n: result.notRead.length, lines: quoteLines(result.notRead) })}</li>}
              {result.placeholders.length > 0 && (
                <li className="text-warn">
                  {t("corrected.placeholders", {
                    n: result.placeholders.reduce((sum, p) => sum + p.n, 0),
                    list: result.placeholders.map((p) => (p.n > 1 ? `${p.placeholder} (${p.n}×)` : p.placeholder)).join(", "),
                  })}
                </li>
              )}
              <li>{t("corrected.kept")}</li>
            </ul>
          </>
        )}
      </div>
    </Dialog>
  );
}
