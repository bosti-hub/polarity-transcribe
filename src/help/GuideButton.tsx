// Saves the manual as one Markdown file for an AI assistant (see guide.ts). Nothing is sent: the
// user chooses where the file goes and gives it to an assistant themselves.

import { Bot } from "lucide-react";
import { Button } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { lookupKey, useT } from "@/lib/i18n";
import { isMac } from "@/lib/keys";
import { pickSavePath } from "@/lib/platform";
import { useApp } from "@/lib/store";
import type { Language } from "@/lib/types";
import { guideMarkdown } from "./guide";
import type { Registry } from "./registry";

/** The app's public repository: the guide points to the source of the version that saved it. */
const SOURCE = "https://github.com/bosti-hub/polarity-transcribe";

export function GuideButton({ registry, lang }: { registry: Registry; lang: Language }) {
  const t = useT();
  const save = async () => {
    try {
      const info = useApp.getState().info ?? (await api.appInfo().catch(() => null));
      const version = `${info?.version ?? "?"}${__BUILD__.number > 0 ? ` (build ${__BUILD__.number})` : ""}`;
      const text = guideMarkdown(registry, lang, {
        ui: (key) => lookupKey(lang, key),
        version,
        os: isMac ? "macOS" : "Windows",
        source: __BUILD__.commit ? `${SOURCE}/tree/${__BUILD__.commit}` : undefined,
      });
      const path = await pickSavePath(t("help.guideFile"), "md");
      if (!path) return;
      await api.writeFile(path, new TextEncoder().encode(text));
      useApp.getState().toast(path, "ok");
    } catch (e) {
      useApp.getState().toast(errorMessage(e), "error");
    }
  };
  return (
    <Button size="sm" variant="secondary" icon={<Bot className="size-4" />} onClick={() => void save()}>
      {t("help.saveGuide")}
    </Button>
  );
}
