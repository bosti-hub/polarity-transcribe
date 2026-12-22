// Start the coding of a study again: the whole codebook goes, with every coding and waiting
// proposal in its interviews. Asked twice, with the offer to export the coding work first.

import { FileOutput, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, Callout, Dialog } from "@/components/ui";
import { changeCoding } from "@/lib/codingEdit";
import { errorMessage } from "@/lib/api";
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
    const { toast } = useApp.getState();
    setBusy(true);
    try {
      let removed = 0;
      const undo = await changeCoding(study, [], { kind: "cleared", n: counts.codes }, (ex) => {
        if (!ex.codings.length && !ex.proposals.length && !ex.modelLog.length) return;
        const n = ex.codings.length;
        removed += n;
        // Noted in the interview's language model log, so the log tells what happened to its coding.
        // Without such a log nothing: coding by hand is not work with a language model.
        const modelLog = !ex.modelLog.length ? ex.modelLog : appendLog(ex.modelLog, { kind: "cleared", n, detail: t("model.logClearedDetail", { c: counts.codes, n, p: ex.proposals?.length ?? 0 }) });
        return { codings: [], proposals: [], modelLog };
      });
      toast(t("studyCoding.clearDone", { c: counts.codes, n: removed }), "ok", {
        label: t("merge.undo"),
        run: () => void undo().catch((e) => toast(errorMessage(e), "error")),
      });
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
