// Switching coding with a language model on or off for a study. Off is the default, so a researcher
// (or a supervisor looking along) sees a tool for coding by hand; this is where that changes.

import { Sparkles } from "lucide-react";
import { useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { translate, useT } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { Study } from "@/lib/types";
import { Button, Dialog, Switch } from "./ui";

/** Save the choice; true when it was saved. */
export async function setStudyModel(study: Study, on: boolean): Promise<boolean> {
  const { putStudy, toast, settings } = useApp.getState();
  try {
    putStudy(await api.updateStudy(study.id, { languageModel: on }));
    toast(translate(settings.uiLanguage, on ? "modelUse.turnedOn" : "modelUse.turnedOff"), "ok");
    return true;
  } catch (e) {
    toast(errorMessage(e), "error");
    return false;
  }
}

/** What using a language model means, before it is switched on for a study (or used for one interview). */
export function AllowModelDialog({ open, inStudy, onClose, onAllow }: { open: boolean; inStudy: boolean; onClose: () => void; onAllow: () => Promise<unknown> | void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t("modelUse.title")}
      description={t("modelUse.intro")}
      width={520}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("modelUse.byHand")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            icon={<Sparkles className="size-4" />}
            onClick={async () => {
              setBusy(true);
              try {
                await onAllow();
              } finally {
                setBusy(false);
              }
            }}
          >
            {t(inStudy ? "modelUse.allowStudy" : "modelUse.allowInterview")}
          </Button>
        </>
      }
    >
      <ul className="list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-fg-2">
        <li>{t("modelUse.point1")}</li>
        <li>{t("modelUse.point2")}</li>
        <li>{t("modelUse.point3")}</li>
      </ul>
    </Dialog>
  );
}

/** The switch in the study settings. Acts at once, apart from the dialog's Save. */
export function ModelSection({ study }: { study: Study }) {
  const t = useT();
  // The study as saved now: the dialog keeps the one it was opened with.
  const on = useApp((s) => (s.studies.find((x) => x.id === study.id) ?? study).languageModel === true);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-start gap-3 rounded-xl border border-line p-3.5 sm:col-span-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[13px] font-medium">
          <Sparkles className="size-4 text-accent" />
          {t("modelUse.setting")}
        </div>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{t("modelUse.settingHint")}</p>
      </div>
      <Switch
        checked={on}
        disabled={busy}
        label={t("modelUse.setting")}
        onChange={(v) => {
          setBusy(true);
          void setStudyModel(study, v).finally(() => setBusy(false));
        }}
      />
    </div>
  );
}
