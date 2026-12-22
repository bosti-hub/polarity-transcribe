// Shown when leaving the editor (or closing the app) while the last changes could not be saved, for
// example because the disk is full. Without it the only way out was to end the app by force.

import { Download } from "lucide-react";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { useT } from "@/lib/i18n";

export function UnsavedDialog({
  open,
  reason,
  onRetry,
  onExport,
  onDiscard,
  onClose,
}: {
  open: boolean;
  /** Why saving failed. */
  reason: string;
  onRetry: () => Promise<unknown>;
  onExport: () => void;
  onDiscard: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t("unsaved.title")}
      description={t("unsaved.body")}
      width={560}
      footer={
        <>
          <Button variant="ghost" className="mr-auto text-danger" disabled={busy} onClick={onDiscard}>
            {t("unsaved.discard")}
          </Button>
          <Button variant="secondary" icon={<Download className="size-4" />} disabled={busy} onClick={onExport}>
            {t("unsaved.export")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={() => {
              setBusy(true);
              void onRetry().finally(() => setBusy(false));
            }}
          >
            {t("common.retry")}
          </Button>
        </>
      }
    >
      {reason && <p className="selectable rounded-lg bg-surface-2 px-3 py-2 text-xs text-fg-2">{reason}</p>}
    </Dialog>
  );
}
