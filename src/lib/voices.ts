// Texts for recognising the interviewer by voice (proof of concept).

import type { TFn } from "./i18n";
import type { Language, VoiceApplied, VoiceLearned } from "./types";

/** A similarity or consistency with two decimals, in the interface language ("0,82" / "0.82"). */
export function formatScore(x: number, lang: Language): string {
  const s = x.toFixed(2);
  return lang === "nl" ? s.replace(".", ",") : s;
}

/** What happened when learning from one interview, e.g. "geleerd (45 s spraak, overeenkomst 0,93)". */
export function learnText(t: TFn, r: VoiceLearned, label: string, lang: Language): string {
  const params = {
    seconds: Math.round(r.seconds ?? 0),
    consistency: formatScore(r.consistency ?? 0, lang),
    label,
  };
  return t(`study.voice.${r.outcome}`, params);
}

/** What happened when looking for the interviewer in one interview. */
export function appliedText(t: TFn, r: VoiceApplied, lang: Language): string {
  const params = { speaker: r.speakerName ?? r.speaker ?? "", score: formatScore(r.score ?? 0, lang) };
  return t(`study.voice.${r.outcome}`, params);
}
