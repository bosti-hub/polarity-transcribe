import type { Language, Transcript } from "../lib/types";
import { formatDuration } from "../lib/transcript";
import { languageName } from "../lib/languages";

/** A labelled line of the summary header ("Datum: 5 maart 2026"). */
export interface HeaderField {
  label: string;
  value: string;
}

/** The subset of export options the header needs. */
export interface HeaderOptions {
  date: Date;
  uiLanguage: Language;
  /** Interview details shown in the header when known. */
  meta?: InterviewMeta;
}

export interface InterviewMeta {
  study?: string;
  participant?: string;
  interviewer?: string;
}

/** Everything a renderer needs besides the transcript. */
export interface RenderOptions extends HeaderOptions {
  projectName: string;
  timestamps: boolean;
  numbering: "none" | "paragraph" | "line";
}

const LABELS: Record<
  Language,
  { date: string; duration: string; speakers: string; language: string; study: string; participant: string; interviewer: string }
> = {
  nl: { date: "Datum", duration: "Duur", speakers: "Sprekers", language: "Taal", study: "Studie", participant: "Deelnemer", interviewer: "Interviewer" },
  en: { date: "Date", duration: "Duration", speakers: "Speakers", language: "Language", study: "Study", participant: "Participant", interviewer: "Interviewer" },
};

/** Long, localised calendar date, e.g. "5 maart 2026" / "5 March 2026". */
export function formatLongDate(date: Date, lang: Language): string {
  return new Intl.DateTimeFormat(lang === "nl" ? "nl-NL" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** Local calendar date as "YYYY-MM-DD". */
export function isoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Whether turns carry the speaker's name: not when one person speaks throughout (a lecture). */
export function labelsTurns(transcript: Transcript): boolean {
  // The speaker list, not the turns: a clean export may drop every turn of one speaker.
  return transcript.speakers.length > 1;
}

/** Date, duration, speakers and language, labelled in the UI language. */
export function headerFields(transcript: Transcript, options: HeaderOptions): HeaderField[] {
  const labels = LABELS[options.uiLanguage];
  const meta = options.meta ?? {};
  const optional = (label: string, value: string | undefined): HeaderField[] => (value?.trim() ? [{ label, value: value.trim() }] : []);
  return [
    ...optional(labels.study, meta.study),
    ...optional(labels.participant, meta.participant),
    { label: labels.date, value: formatLongDate(options.date, options.uiLanguage) },
    ...optional(labels.interviewer, meta.interviewer),
    { label: labels.duration, value: formatDuration(transcript.duration) },
    { label: labels.speakers, value: transcript.speakers.map((s) => s.name).join(", ") },
    { label: labels.language, value: languageName(transcript.language, options.uiLanguage) },
  ];
}

/** Device names in Windows, also with something after a dot ("aux.v2"). */
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;
/** Longest file name before the extension, in UTF-16 units. */
const MAX_FILE_NAME = 120;

/** Turns a project name into a file name that is valid on Windows, macOS and Linux. */
export function sanitizeFileName(name: string, extension: string): string {
  let base = name
    // "é" as one character or as a letter with an accent is the same file name on a Mac.
    .normalize("NFC")
    .replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_FILE_NAME)
    .replace(/[\uD800-\uDBFF]$/, "")
    .replace(/[. ]+$/, "");
  if (base === "") base = "transcript";
  if (WINDOWS_RESERVED.test(base)) base = `_${base}`;
  return `${base}.${extension}`;
}

/**
 * A file name that is unique among `used` (lower-case names, added to): "name.ext", then
 * "name (2).ext" and so on. A long name is shortened first so the number always fits.
 */
export function uniqueFileName(base: string, extension: string, used: Set<string>): string {
  let name = sanitizeFileName(base, extension);
  const stem = sanitizeFileName(base, "x").slice(0, -2);
  for (let i = 2; used.has(name.toLowerCase()); i++) {
    if (i > 9999) throw new Error(`no free file name for ${name}`);
    const suffix = ` (${i})`;
    // Not half a character (a surrogate pair).
    const cut = stem.slice(0, MAX_FILE_NAME - suffix.length).replace(/[\uD800-\uDBFF]$/, "");
    name = sanitizeFileName(cut + suffix, extension);
  }
  used.add(name.toLowerCase());
  return name;
}

/** Longest name part of the file name, in characters; the date and time come after it. */
const MAX_NAME = 60;

/** Local date and time as "2026-11-19 1430": sorts by time and tells versions apart. */
export function stamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}${pad(date.getMinutes())}`;
}

/**
 * File name of an export: the interview's or study's name without characters that are not
 * allowed in file names, shortened (at a word where possible), then the date and time.
 */
export function shareFileName(name: string, date: Date): string {
  let base = name
    .replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const chars = Array.from(base);
  if (chars.length > MAX_NAME) {
    const cut = chars.slice(0, MAX_NAME).join("");
    const space = cut.lastIndexOf(" ");
    base = space > MAX_NAME / 2 ? cut.slice(0, space) : cut;
  }
  base = base.replace(/[. ]+$/, "") || "Polarity Transcribe";
  // With the date after it, the name is never a reserved Windows name such as "CON".
  return `${base} ${stamp(date)}.zip`;
}
