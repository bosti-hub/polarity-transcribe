// The manual's sections, in the order they are shown. A topic names its section by `id` in its
// front matter; a new section is one more entry here.

import type { Language } from "@/lib/types";

export interface HelpCategory {
  id: string;
  /** A lucide icon, by name (drawn in the Help screen). */
  icon: "rocket" | "mic" | "audio" | "pen" | "shield" | "quote" | "tag" | "folders" | "share" | "book" | "bot";
  title: Record<Language, string>;
  blurb: Record<Language, string>;
}

export const CATEGORIES: HelpCategory[] = [
  {
    id: "start",
    icon: "rocket",
    title: { nl: "Aan de slag", en: "Getting started" },
    blurb: { nl: "Wat de app doet en je eerste interview.", en: "What the app does and your first interview." },
  },
  {
    id: "record",
    icon: "mic",
    title: { nl: "Opnemen en importeren", en: "Recording and importing" },
    blurb: { nl: "Een opname in de app krijgen, ook veel tegelijk.", en: "Getting a recording into the app, also many at once." },
  },
  {
    id: "transcribe",
    icon: "audio",
    title: { nl: "Transcriberen", en: "Transcribing" },
    blurb: { nl: "De opties vóór het starten en wat er gebeurt.", en: "The options before you start and what happens." },
  },
  {
    id: "check",
    icon: "pen",
    title: { nl: "Nakijken en corrigeren", en: "Checking and correcting" },
    blurb: { nl: "De editor, sprekers, notaties en sneltoetsen.", en: "The editor, speakers, annotations and shortcuts." },
  },
  {
    id: "privacy",
    icon: "shield",
    title: { nl: "Privacy en pseudoniemen", en: "Privacy and pseudonyms" },
    blurb: { nl: "Wat de app doet met je gegevens.", en: "What the app does with your data." },
  },
  {
    id: "quotes",
    icon: "quote",
    title: { nl: "Citaten", en: "Quotes" },
    blurb: { nl: "Passages bewaren en delen, ook met audio.", en: "Keep and share passages, also with audio." },
  },
  {
    id: "coding",
    icon: "tag",
    title: { nl: "Coderen en analyseren", en: "Coding and analysing" },
    blurb: { nl: "Van codeboek tot analyse, voor kleine studies.", en: "From codebook to analysis, for small studies." },
  },
  {
    id: "studies",
    icon: "folders",
    title: { nl: "Studies en deelnemers", en: "Studies and participants" },
    blurb: { nl: "Interviews bundelen en beheren.", en: "Bundling and managing interviews." },
  },
  {
    id: "export",
    icon: "share",
    title: { nl: "Exporteren en delen", en: "Exporting and sharing" },
    blurb: { nl: "Naar Word, MAXQDA, ATLAS.ti, NVivo en collega's.", en: "To Word, MAXQDA, ATLAS.ti, NVivo and colleagues." },
  },
  {
    id: "reference",
    icon: "book",
    title: { nl: "Naslag", en: "Reference" },
    blurb: { nl: "Sneltoetsen, woordenlijst, problemen oplossen.", en: "Shortcuts, glossary, troubleshooting." },
  },
  {
    id: "assistant",
    icon: "bot",
    title: { nl: "Hulp van een AI-assistent", en: "Help from an AI assistant" },
    blurb: { nl: "De handleiding meegeven aan Claude, ChatGPT, Copilot of Gemini.", en: "Give the manual to Claude, ChatGPT, Copilot or Gemini." },
  },
];
