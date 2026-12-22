// The tour: six short slides shown after onboarding introducing everything the
// app can do, ending with the full in-app manual and the beginner/experienced switch.
// Adding a slide is adding one entry to the array (and its matching drawing in Tutorial.tsx).
// In `points`, "{Mod+U}" and the like are shown as keys in the platform's notation.

import type { Language } from "./types";

export type SlideId = "transcribe" | "check" | "privacy" | "coding" | "export" | "help";

export interface TutorialSlide {
  id: SlideId;
  kicker: string;
  title: string;
  points: string[];
}

export interface TutorialArtText {
  transcribe: {
    offline: string;
    cards: { title: string; detail: string }[];
  };
  check: {
    words: string[];
    synced: string;
    uncertain: string;
    tag: string;
  };
  privacy: {
    pseudoTitle: string;
    pseudoFrom: string;
    pseudoTo: string;
    pseudoNote: string;
    quoteTitle: string;
    quoteLine: string;
    voiceBadge: string;
    bleepBadge: string;
  };
  coding: {
    speaker: string;
    part1: string;
    part2: string;
    code1: string;
    code2: string;
    llm: string;
    coders: string;
  };
  export: {
    formats: string[];
    shareTitle: string;
    shareDetail: string;
    importTitle: string;
    importDetail: string;
  };
  help: {
    search: string;
    sections: string[];
    articleTitle: string;
    beginnerBadge: string;
    expertBadge: string;
  };
}

export interface TutorialContent {
  slides: TutorialSlide[];
  art: TutorialArtText;
}

export function tutorialContent(lang: Language): TutorialContent {
  if (lang === "nl") {
    return {
      slides: [
        {
          id: "transcribe",
          kicker: "Opnemen & transcriberen",
          title: "Van opname naar tekst, volledig offline",
          points: [
            "Sleep audio- of videobestanden in de app, neem direct een (online) interview op (microfoon en computergeluid apart, of in dezelfde ruimte) of verwerk een hele map tegelijk met Batch.",
            "De app herkent 30 talen en houdt sprekers uit elkaar: met een microfoon per spreker, of op stem, tot 8 mensen in een focusgroep.",
            "Laat de app een map in de gaten houden voor nieuwe opnames. Alles blijft op je eigen computer.",
          ],
        },
        {
          id: "check",
          kicker: "Nakijken & corrigeren",
          title: "Elk woord loopt gelijk met de opname",
          points: [
            "Klik op een woord om meteen vanaf daar te luisteren en typ direct je verbetering. {Esc} speelt af of pauzeert, {Alt+←} {Alt+→} spoelt terug of vooruit.",
            "Gele woorden zijn onzeker: met {F8} spring je naar de volgende. Geef sprekers een naam, splits beurten of gebruik Gezegd door… voor korte reacties tussendoor.",
            "Voeg notaties zoals [lacht] of [stilte] toe met het zijpaneel of met {Mod+1}–9.",
          ],
        },
        {
          id: "privacy",
          kicker: "Privacy & citaten",
          title: "Pseudonimiseren en citaten met audio bewaren",
          points: [
            "Vervang namen, plaatsen en datums met regels voor je hele studie (bijvoorbeeld Jan → [collega 1]). Het origineel blijft bewaard en wordt pas bij het exporteren vervangen.",
            "Selecteer een sterke uitspraak en druk {Mod+U} om een genummerde citatenlijst op te bouwen.",
            "Exporteer citaten als tekst én als losse audiofragmenten — desgewenst met onherkenbare stem en weggepiepte namen.",
          ],
        },
        {
          id: "coding",
          kicker: "Coderen & analyseren",
          title: "Een lichte codeeromgeving voor kleine studies",
          points: [
            "Maak per studie een gedeeld codeboek met subcodes en memo's, en codeer fragmenten direct naast de opname.",
            "Standaard codeer je zelf. Wil je hulp van een taalmodel, dan zet je dat per studie aan; jij kopieert en plakt de gepseudonimiseerde tekst en beslist per voorstel.",
            "Werk samen met een tweede codeur (met overeenstemming en Cohens kappa) en bekijk onder Analyse fragmenten, matrixen en zoekopdrachten.",
          ],
        },
        {
          id: "export",
          kicker: "Exporteren & delen",
          title: "Verder werken in Word, QDA-software of samen",
          points: [
            "Exporteer naar Word, MAXQDA, ATLAS.ti, NVivo, REFI-QDA (.qdpx), ondertitels of Afdrukken / PDF — met gesynchroniseerde audio en een kant-en-klare methodetekst.",
            "Importeer ook zelf getypte transcripten (.docx, .txt, .md) om te coderen of te synchroniseren met een opname, of haal codes terug uit .qdpx.",
            "Deel een interview of hele studie als één ZIP-bestand met een medestudent of collega.",
          ],
        },
        {
          id: "help",
          kicker: "Uitgebreide handleiding",
          title: "Elke functie wordt stap voor stap uitgelegd",
          points: [
            "Via het vraagteken (?) rechtsboven open je de uitgebreide handleiding met een zoekfunctie en heldere uitleg voor elke functie — ook over wat coderen precies is.",
            "Kies hieronder op welk niveau je de handleiding wilt lezen. Beginners krijgen extra uitleg open; ervaren gebruikers zien meteen de details en sneltoetsen. Je kunt altijd wisselen.",
          ],
        },
      ],
      art: {
        transcribe: {
          offline: "Alles blijft op deze computer",
          cards: [
            { title: "(Online) opnemen", detail: "1 of 2 sporen + test" },
            { title: "30 talen", detail: "Tot 8 sprekers" },
            { title: "Batch", detail: "Hele map in één keer" },
            { title: "Map volgen", detail: "Nieuwe opnames vanzelf" },
          ],
        },
        check: {
          words: ["Ik", "merkte", "vooral", "in", "de", "eerste", "weken", "veel", "stress."],
          synced: "gesynchroniseerd",
          uncertain: "eerste",
          tag: "[lacht]",
        },
        privacy: {
          pseudoTitle: "Pseudonimiseren",
          pseudoFrom: "Jan",
          pseudoTo: "[collega 1]",
          pseudoNote: "Origineel blijft lokaal",
          quoteTitle: "Citaat 1 · 04:12",
          quoteLine: "“Dat heeft me er echt doorheen gesleept.”",
          voiceBadge: "Onherkenbare stem",
          bleepBadge: "Namen gepiept",
        },
        coding: {
          speaker: "R01",
          part1: "Niemand had echt tijd om mee te kijken.",
          part2: "Gelukkig kon ik bij mijn collega mijn verhaal kwijt.",
          code1: "Werkdruk / Tijd",
          code2: "Steun van collega's",
          llm: "Taalmodel (copy-paste)",
          coders: "2 codeurs · Cohens κ",
        },
        export: {
          formats: ["Word", "MAXQDA", "ATLAS.ti", "NVivo", "REFI-QDA", "PDF / SRT"],
          shareTitle: "Delen als ZIP",
          shareDetail: "Interview of hele studie",
          importTitle: "Bestaand transcript",
          importDetail: ".docx, .txt, .md of .qdpx",
        },
        help: {
          search: "Zoeken in de handleiding…",
          sections: ["Aan de slag", "Nakijken", "Coderen", "Exporteren"],
          articleTitle: "Wat is coderen?",
          beginnerBadge: "Voor beginners",
          expertBadge: "Voor ervaren gebruikers",
        },
      },
    };
  }

  return {
    slides: [
      {
        id: "transcribe",
        kicker: "Recording & transcribing",
        title: "From recording to text, completely offline",
        points: [
          "Drop audio or video files into the app, record an (online) interview directly (microphone and computer sound apart, or in the same room) or transcribe a whole folder at once in Batch.",
          "The app recognises 30 languages and tells speakers apart: with a microphone per speaker, or by voice, up to 8 people in a focus group.",
          "Watch a folder so new recordings appear automatically. Everything stays on your own computer.",
        ],
      },
      {
        id: "check",
        kicker: "Checking & correcting",
        title: "Every word stays in sync with the recording",
        points: [
          "Click any word to listen from that moment and type your correction straight away. {Esc} plays or pauses, {Alt+←} {Alt+→} skips back or forward.",
          "Yellow words are uncertain: press {F8} to jump to the next one. Name speakers, split turns, or use Said by… for short remarks in between.",
          "Insert annotations like [laughs] or [silence] from the side panel or with {Mod+1}–9.",
        ],
      },
      {
        id: "privacy",
        kicker: "Privacy & quotes",
        title: "Pseudonymise names and save quotes with audio",
        points: [
          "Replace names, places and dates consistently across a study (for example John → [colleague 1]). Originals stay in the app and are only replaced on export.",
          "Select a key passage and press {Mod+U} to build a numbered quote list for your study.",
          "Export quotes as text and individual audio clips — optionally with an unrecognisable voice and bleeped names.",
        ],
      },
      {
        id: "coding",
        kicker: "Coding & analysing",
        title: "A light coding workspace for small studies",
        points: [
          "Build a shared codebook per study with subcodes and memos, and code passages right beside the recording.",
          "By default you code yourself. If you want help from a language model, switch it on per study; you copy and paste the pseudonymised text and decide on each proposal.",
          "Compare two coders (with agreement and Cohen's kappa) and explore passages, matrices and queries under Analysis.",
        ],
      },
      {
        id: "export",
        kicker: "Exporting & sharing",
        title: "Continue in Word, QDA software or together",
        points: [
          "Export to Word, MAXQDA, ATLAS.ti, NVivo, REFI-QDA (.qdpx), subtitles or Print / PDF — with synchronised audio and a generated methods paragraph.",
          "Import transcripts typed elsewhere (.docx, .txt, .md) to code or sync with audio, or bring codes back from .qdpx.",
          "Share a single interview or a whole study as one ZIP file with a fellow student or colleague.",
        ],
      },
      {
        id: "help",
        kicker: "Full manual",
        title: "Every feature is explained step by step",
        points: [
          "Click the question mark (?) at the top right to open the full manual with search and plain-language guides for every feature — including what qualitative coding is.",
          "Choose your reading level below. Beginners get background explanations open by default; experienced users see details and shortcuts first. You can switch any time.",
        ],
      },
    ],
    art: {
      transcribe: {
        offline: "Everything stays on this computer",
        cards: [
          { title: "(Online) recording", detail: "1 or 2 tracks + test" },
          { title: "30 languages", detail: "Up to 8 speakers" },
          { title: "Batch", detail: "Whole folder at once" },
          { title: "Watch folder", detail: "New files automatically" },
        ],
      },
      check: {
        words: ["Especially", "in", "the", "first", "weeks", "I", "felt", "a", "lot", "of", "stress."],
        synced: "synchronised",
        uncertain: "first",
        tag: "[laughs]",
      },
      privacy: {
        pseudoTitle: "Pseudonymise",
        pseudoFrom: "John",
        pseudoTo: "[colleague 1]",
        pseudoNote: "Original stays local",
        quoteTitle: "Quote 1 · 04:12",
        quoteLine: "“That really got me through those first months.”",
        voiceBadge: "Disguised voice",
        bleepBadge: "Names bleeped",
      },
      coding: {
        speaker: "R01",
        part1: "Nobody really had time to look along with me.",
        part2: "Luckily I could always talk things through with my colleague.",
        code1: "Workload / Time",
        code2: "Peer support",
        llm: "Language model (copy-paste)",
        coders: "2 coders · Cohen's κ",
      },
      export: {
        formats: ["Word", "MAXQDA", "ATLAS.ti", "NVivo", "REFI-QDA", "PDF / SRT"],
        shareTitle: "Share as ZIP",
        shareDetail: "Interview or whole study",
        importTitle: "Existing transcript",
        importDetail: ".docx, .txt, .md or .qdpx",
      },
      help: {
        search: "Search the manual…",
        sections: ["Getting started", "Checking", "Coding", "Exporting"],
        articleTitle: "What is coding?",
        beginnerBadge: "For beginners",
        expertBadge: "For experienced users",
      },
    },
  };
}
