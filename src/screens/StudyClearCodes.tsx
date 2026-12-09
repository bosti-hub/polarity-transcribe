// Start the coding of a study again: the whole codebook goes, with every coding and waiting
// proposal in its interviews. Asked twice, with the offer to export the coding work first.

import { FileOutput, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, Callout, Dialog } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { appendLog } from "@/lib/coding";
import { useT } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { Study } from "@/lib/types";

export interface ClearCounts {
  codes: number;
  codings: number;
  interviews: number;
}

export function ClearCodesDialog({
  study,
  counts,
  open,
  onClose,
  onExport,
}: {
  study: Study;
  counts: ClearCounts;
  open: boolean;
  onClose: () => void;
  onExport: () => void;
}) {
  const t = useT();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setSure(false);
    onClose();
  };

  const clear = async () => {
    const { putStudy, toast, bumpLibrary } = useApp.getState();
    setBusy(true);
    try {
      // Every interview of the study, also those not transcribed yet (an import may have coded them).
      const list = (await api.listProjects()).filter((p) => p.studyId === study.id);
      let removed = 0;
      for (const p of list) {
        const ex = await api.loadExtras(p.id).catch(() => null);
        if (!ex || (!ex.codings?.length && !ex.proposals?.length && !ex.modelLog?.length)) continue;
        const n = ex.codings?.length ?? 0;
        removed += n;
        // Noted in the interview's language model log, so the log tells what happened to its coding.
        const modelLog = appendLog(ex.modelLog ?? [], { kind: "cleared", n, detail: t("model.logClearedDetail", { c: counts.codes, n, p: ex.proposals?.length ?? 0 }) });
        await api.saveExtras(p.id, { ...ex, codings: [], proposals: [], modelLog });
      }
      putStudy(await api.updateStudy(study.id, { codes: [], codebookEvent: { kind: "cleared", n: counts.codes } }));
      bumpLibrary();
      toast(t("studyCoding.clearDone", { c: counts.codes, n: removed }), "ok");
      close();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !busy && close()}
      title={sure ? t("studyCoding.clearSureTitle") : t("studyCoding.clearTitle")}
      width={520}
      footer={
        sure ? (
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setSure(false)}>
              {t("common.back")}
            </Button>
            <Button variant="danger" loading={busy} icon={<Trash2 className="size-4" />} onClick={() => void clear()}>
              {t("studyCoding.clearConfirm")}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" className="mr-auto" icon={<FileOutput className="size-4" />} onClick={onExport}>
              {t("studyCoding.clearExport")}
            </Button>
            <Button variant="ghost" onClick={close}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" onClick={() => setSure(true)}>
              {t("studyCoding.clearNext")}
            </Button>
          </>
        )
      }
    >
      {sure ? (
        <Callout tone="danger">{t("studyCoding.clearSure", { c: counts.codes, n: counts.codings, k: counts.interviews })}</Callout>
      ) : (
        <div className="flex flex-col gap-3 text-[13px] text-fg-2">
          <p>{t("studyCoding.clearIntro", { c: counts.codes, n: counts.codings, k: counts.interviews })}</p>
          <p>{t("studyCoding.clearKept")}</p>
          <p>{t("studyCoding.clearExportHint")}</p>
        </div>
      )}
    </Dialog>
  );
}
