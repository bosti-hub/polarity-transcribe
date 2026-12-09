// Export the codebook: as a document to write with (Word or Markdown, with no passages, a few
// examples per code, or all coded passages), or as a REFI-QDA codebook (.qdc) for ATLAS.ti,
// MAXQDA or NVivo. Pseudonymised unless the researcher turns that off.

import { FileDown } from "lucide-react";
import { useState } from "react";
import { Button, Dialog, Field, Segmented } from "@/components/ui";
import type { CodebookPassages } from "@/export/codebook";
import { EXAMPLES } from "@/export/codebook";
import { useT } from "@/lib/i18n";

export type CodebookFormat = "docx" | "md" | "qdc";

export function CodebookExportDialog({
  open,
  onClose,
  hasPseudonyms,
  onExport,
}: {
  open: boolean;
  onClose: () => void;
  hasPseudonyms: boolean;
  onExport: (o: { format: CodebookFormat; passages: CodebookPassages; pseudo: boolean }) => Promise<boolean>;
}) {
  const t = useT();
  const [format, setFormat] = useState<CodebookFormat>("docx");
  const [passages, setPassages] = useState<CodebookPassages>("examples");
  const [pseudo, setPseudo] = useState(true);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      if (await onExport({ format, passages, pseudo: hasPseudonyms && pseudo })) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("codebookExport.title")}
      description={t("codebookExport.description")}
      width={480}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button icon={<FileDown className="size-4" />} disabled={busy} onClick={() => void run()}>
            {t("codebookExport.export")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t("codebookExport.format")}>
          <Segmented
            size="sm"
            value={format}
            onChange={setFormat}
            options={[
              { value: "docx", label: t("codebookExport.word") },
              { value: "md", label: t("codebookExport.markdown") },
              { value: "qdc", label: t("codebookExport.qdc") },
            ]}
          />
          {format === "qdc" && <p className="mt-1.5 text-xs leading-relaxed text-muted">{t("codebookExport.qdcHint")}</p>}
        </Field>
        {format !== "qdc" && (
          <Field label={t("codebookExport.passages")}>
            <Segmented
              size="sm"
              value={passages}
              onChange={setPassages}
              options={[
                { value: "none", label: t("codebookExport.none") },
                { value: "examples", label: t("codebookExport.examples", { n: EXAMPLES }) },
                { value: "all", label: t("codebookExport.all") },
              ]}
            />
          </Field>
        )}
        {hasPseudonyms && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={pseudo} onChange={(e) => setPseudo(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
            <span>{t("codebookExport.pseudo")}</span>
          </label>
        )}
      </div>
    </Dialog>
  );
}
