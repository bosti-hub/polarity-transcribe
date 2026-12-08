// The languages an interview can be transcribed in. The engine has the same list, in the same
// order, in crates/core/src/language.rs (a test there compares the codes).
//
// Only languages written with spaces between words and from left to right: the transcript is
// built from words, and the editor and exports assume that direction.

import type { InterviewLanguage, Language, Transcript } from "./types";

/** `reliable`: Whisper makes few mistakes in this language (about 10% of words or fewer). */
export const INTERVIEW_LANGUAGES: { code: InterviewLanguage; reliable: boolean }[] = [
  { code: "nl", reliable: true },
  { code: "en", reliable: true },
  { code: "de", reliable: true },
  { code: "fr", reliable: true },
  { code: "es", reliable: true },
  { code: "it", reliable: true },
  { code: "pt", reliable: true },
  { code: "pl", reliable: true },
  { code: "tr", reliable: true },
  { code: "ro", reliable: true },
  { code: "uk", reliable: true },
  { code: "ru", reliable: true },
  { code: "cs", reliable: true },
  { code: "sv", reliable: true },
  { code: "da", reliable: true },
  { code: "no", reliable: true },
  { code: "fi", reliable: true },
  { code: "ca", reliable: true },
  { code: "id", reliable: true },
  { code: "bg", reliable: false },
  { code: "el", reliable: false },
  { code: "hu", reliable: false },
  { code: "sk", reliable: false },
  { code: "hr", reliable: false },
  { code: "sl", reliable: false },
  { code: "lt", reliable: false },
  { code: "lv", reliable: false },
  { code: "et", reliable: false },
  { code: "vi", reliable: false },
  { code: "hi", reliable: false },
];

export function isInterviewLanguage(code: unknown): code is InterviewLanguage {
  return typeof code === "string" && INTERVIEW_LANGUAGES.some((l) => l.code === code);
}

export function isReliable(code: InterviewLanguage): boolean {
  return INTERVIEW_LANGUAGES.find((l) => l.code === code)?.reliable ?? false;
}

const names = new Map<string, Intl.DisplayNames | null>();

/** The language's name in the interface language: "Duits", "German". */
export function languageName(code: InterviewLanguage, ui: Language): string {
  if (!names.has(ui)) {
    try {
      names.set(ui, new Intl.DisplayNames([ui === "nl" ? "nl-NL" : "en-GB"], { type: "language" }));
    } catch {
      names.set(ui, null);
    }
  }
  const name = names.get(ui)?.of(code);
  if (!name || name === code) return code.toUpperCase();
  // A menu entry starts with a capital, also where the name itself does not.
  return name.charAt(0).toLocaleUpperCase(ui) + name.slice(1);
}

/** Every interview language, Dutch and English first, the rest by name. */
export function sortedLanguages(ui: Language): { code: InterviewLanguage; reliable: boolean; name: string }[] {
  const [nl, en, ...rest] = INTERVIEW_LANGUAGES.map((l) => ({ ...l, name: languageName(l.code, ui) }));
  rest.sort((a, b) => a.name.localeCompare(b.name, ui));
  return [nl, en, ...rest];
}

/**
 * The language of the app's own words in a transcript: pause tags, annotations and default
 * speaker names. Dutch or English, also for an interview in another language.
 */
export function tagLanguage(t: Pick<Transcript, "language" | "tagLanguage">): Language {
  return t.tagLanguage ?? (t.language === "nl" ? "nl" : "en");
}

/** A language tag for the browser's spell checker and hyphenation. */
export function bcp47(code: InterviewLanguage): string {
  return code === "nl" ? "nl-NL" : code === "en" ? "en-GB" : code === "no" ? "nb" : code;
}

/** Dutch or English for things that only exist in those two (a methods paragraph). */
export function dutchOrEnglish(code: InterviewLanguage, ui: Language): Language {
  return code === "nl" || code === "en" ? code : ui;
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
