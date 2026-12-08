// The spoken language of an interview: Dutch and English side by side, the other languages in
// a list next to them, with a word on what a less common language means for the transcript.

import { Segmented, Select } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { isInterviewLanguage, isReliable, languageName, sortedLanguages } from "@/lib/languages";
import { useApp } from "@/lib/store";
import type { InterviewLanguage } from "@/lib/types";

const OTHER = "";

export function InterviewLanguagePicker({
  value,
  onChange,
  hints = true,
}: {
  value: InterviewLanguage;
  onChange: (language: InterviewLanguage) => void;
  /** Explain below the picker what another language means (off where space is short). */
  hints?: boolean;
}) {
  const t = useT();
  const ui = useApp((s) => s.settings.uiLanguage);
  const main = value === "nl" || value === "en";
  const others = sortedLanguages(ui).slice(2);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<string>
          value={main ? value : OTHER}
          onChange={onChange}
          options={[
            { value: "nl", label: t("common.dutch") },
            { value: "en", label: t("common.english") },
          ]}
        />
        <Select
          aria-label={t("common.otherLanguage")}
          value={main ? OTHER : value}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className={main ? "text-fg-2" : undefined}
        >
          <option value={OTHER}>{t("common.otherLanguage")}</option>
          {others.map((l) => (
            <option key={l.code} value={l.code}>
              {l.reliable ? l.name : `${l.name} (${t("common.lessReliable")})`}
            </option>
          ))}
        </Select>
      </div>
      {hints && !main && (
        <span className="text-xs leading-relaxed text-muted">
          {!isReliable(value) && `${t("common.unreliableHint", { lang: languageName(value, ui) })} `}
          {t("common.otherLanguageHint")}
        </span>
      )}
    </div>
  );
}

/** Remember the language of the interview just set up: the next one is usually the same. */
export function rememberInterviewLanguage(language: InterviewLanguage) {
  try {
    localStorage.setItem("pt.interviewLanguage", language);
  } catch {
    // Remembering the choice is a convenience only.
  }
}

/** The interview language chosen last time: people usually transcribe a series in one language. */
export function lastInterviewLanguage(): InterviewLanguage | null {
  try {
    const v = localStorage.getItem("pt.interviewLanguage");
    return isInterviewLanguage(v) ? v : null;
  } catch {
    return null;
  }
}
