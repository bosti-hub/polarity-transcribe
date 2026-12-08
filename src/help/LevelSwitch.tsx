// The reader's level: beginners get the explanations open, experienced users the details.
// The same text serves both; only what starts folded open differs.

import { GraduationCap, Zap } from "lucide-react";
import { Segmented } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { HelpLevel } from "@/lib/types";

export function LevelSwitch({ size = "md" }: { size?: "sm" | "md" }) {
  const t = useT();
  const level = useApp((s) => s.settings.helpLevel);
  const update = useApp((s) => s.updateSettings);
  return (
    <div aria-label={t("help.level")} className="inline-flex items-center gap-2">
      <span className="text-[13px] text-fg-2">{t("help.level")}</span>
      <Segmented<HelpLevel>
        size={size}
        value={level}
        onChange={(helpLevel) => update({ helpLevel })}
        options={[
          {
            value: "beginner",
            label: (
              <span className="inline-flex items-center gap-1.5">
                <GraduationCap className="size-3.5" />
                {t("help.levelBeginner")}
              </span>
            ),
            title: t("help.levelHintBeginner"),
          },
          {
            value: "expert",
            label: (
              <span className="inline-flex items-center gap-1.5">
                <Zap className="size-3.5" />
                {t("help.levelExpert")}
              </span>
            ),
            title: t("help.levelHintExpert"),
          },
        ]}
      />
    </div>
  );
}
