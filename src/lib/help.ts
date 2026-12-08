// The in-app manual: short on purpose. One section per step of the workflow, a few lines each.
// Shortcuts are written as "Mod+U" etc. and shown in the platform's notation.

import { isMac, MOD, shortcutLabel } from "./keys";
import type { Language } from "./types";

export interface HelpSection {
  title: string;
  points: string[];
}

/** "Mod" in a shortcut is ⌘ on a Mac and Ctrl elsewhere. */
const k = (shortcut: string) => shortcutLabel(shortcut.replace(/\bMod\b/g, MOD));
/** On a Mac keyboard F8 is the play key; the function key itself needs fn. */
const F8 = isMac ? "fn F8" : "F8";

export function helpSections(lang: Language): HelpSection[] {
  if (lang === "nl") {
    return [
      {
        title: "1. Opname toevoegen",
        points: [
          "Klik Nieuw interview en sleep je opname erin.",
          "Twee microfoons of telefoons? Voeg beide bestanden aan hetzelfde interview toe. De app legt ze zelf gelijk.",
          "Leg dan elke telefoon dicht bij één spreker: zo herkent de app het best wie er praat.",
        ],
      },
      {
        title: "2. Transcriberen",
        points: [
          "Kies de taal en het aantal sprekers en klik Transcriptie starten.",
          "Alles gebeurt op je eigen computer. Je kunt intussen doorwerken.",
          "Meerdere interviews? Alles transcriberen zet ze in de wachtrij.",
        ],
      },
      {
        title: "3. Corrigeren",
        points: [
          `Klik op een woord om vanaf daar te luisteren. Afspelen/pauzeren: Esc of ⏯ (met tekst geselecteerd ook de spatiebalk).`,
          `Gele woorden zijn onzeker. ${F8}: volgende, ${k("Mod+Enter")}: klopt.`,
          `${k("Alt+←")} / ${k("Alt+→")}: terug/vooruit. ${k("Alt+↓")} / ${k("Alt+↑")}: langzamer/sneller. ${k("Mod+L")}: selectie herhalen.`,
          `${k("Mod+1")}–9: notatie invoegen, zoals [lacht].`,
          "Enter splitst een beurt, Backspace aan het begin voegt samen. Klik op de sprekernaam om een beurt aan iemand anders te geven.",
          "Zegt de ander iets korts midden in een beurt (\"ja, klopt\")? Selecteer het en kies Gezegd door…: één zin wordt [Naam: ja, klopt] in dezelfde alinea, meer zinnen worden een eigen alinea.",
          "Klik op de naam van het interview bovenaan om die te wijzigen.",
          `Alles wordt automatisch opgeslagen. Vergissing? ${k("Mod+Z")}.`,
        ],
      },
      {
        title: "4. Pseudonimiseren",
        points: [
          "Paneel Pseudonimiseren: vul in wat vervangen moet worden en waardoor, bijvoorbeeld Jan → [collega 1]. Selecteer je eerst een naam in de tekst, dan staat die er bij Regel toevoegen al in.",
          "Regels van de studie gelden voor al haar interviews.",
          "Je ziet het pseudoniem meteen in de tekst; wijs het aan voor het origineel. Het origineel blijft bewaard en wordt pas bij het exporteren vervangen.",
          "De audio wordt niet gepseudonimiseerd.",
        ],
      },
      {
        title: "5. Citaten",
        points: [
          `Selecteer tekst en druk ${k("Mod+U")}.`,
          "Exporteren via het paneel Citaten of via de studie: genummerd, met per citaat een audiofragment (desgewenst met onherkenbare stem en weggepiepte namen).",
        ],
      },
      {
        title: "6. Coderen",
        points: [
          "Paneel Codes: maak een codeboek (met subcodes onder een hoofdcode), selecteer tekst en klik op + bij een code. In een studie gebruiken alle interviews hetzelfde codeboek.",
          "Met twee codeurs: vul allebei je naam in bij Codeur, codeer apart, exporteer je codeerwerk (.qdpx) en importeer dat van de ander. In de studie > Codes > Vergelijken zie je de overeenstemming (ook Cohens kappa), leg je de verschillen bij en voeg je samen.",
          "Coderen met een taalmodel: de app maakt een gepseudonimiseerd pakket voor een chatmodel naar keuze (zoals de Copilot van je universiteit). Je plakt het antwoord terug en beslist per voorstel.",
          "In de studie: tabblad Codes voor het codeboek, Analyse voor alle fragmenten per code, een matrix per interview of deelnemerskenmerk, codes die samen voorkomen, zoekopdrachten en een overzicht, ook als CSV. REFI-QDA (.qdpx) neemt codes en gecodeerde fragmenten mee, en Importeren (.qdpx) haalt codes uit ATLAS.ti, MAXQDA of NVivo terug.",
          "Zelf getypt of in Word verbeterd? Nieuwe transcriptie > Bestaand transcript importeren. Zonder opname kun je meteen lezen en coderen; met opname krijgen je eigen woorden de tijden uit de opname (synchroniseren). Later koppelen kan ook: Opname koppelen… in de editor.",
        ],
      },
      {
        title: "7. Exporteren",
        points: [
          "Exporteren (rechtsboven): Word, tekst, MAXQDA, ATLAS.ti, NVivo, REFI-QDA (.qdpx) of ondertitels.",
          "Met Audio meeleveren komt het bijgesneden en gesynchroniseerde geluid ernaast; de tijden in het transcript lopen daar gelijk mee.",
          "Een hele studie in één keer: open de studie en kies Exporteren.",
        ],
      },
      {
        title: "8. Delen met een medestudent",
        points: [
          "Kies bij een interview of studie ⋯ > Delen als ZIP. Het bestand heet naar het interview of de studie, met datum en tijd erachter.",
          "Er gaan transcript, opname, citaten en pseudonimiseringsregels mee. Stuur het alleen via een kanaal dat je instelling toestaat voor onderzoeksdata.",
          "De ander kiest ZIP importeren (linksonder) of sleept het bestand in de app. Bestaat het interview of de studie daar al, dan komt er een kopie naast, met ‘geïmporteerd’ en de datum in de naam.",
          "Opnieuw transcriberen kan alleen op de computer met de oorspronkelijke opnames.",
        ],
      },
      {
        title: "Privacy",
        points: [
          "De app verstuurt zelf nooit opnames of transcripten. Alleen wat jij exporteert, deelt of kopieert verlaat je computer, zoals een pakket voor een taalmodel.",
          "Internet wordt alleen gebruikt om spraakmodellen te downloaden en om op updates te controleren (uit te zetten in Instellingen).",
        ],
      },
      {
        title: "Hulp nodig?",
        points: [
          "Instellingen > Over > Systeeminformatie: kopieer die tekst en stuur hem mee met je vraag of melding. Er staan geen opnames, transcripten of namen in, en er wordt niets verstuurd.",
        ],
      },
    ];
  }
  return [
    {
      title: "1. Add a recording",
      points: [
        "Click New interview and drop your recording in.",
        "Two microphones or phones? Add both files to the same interview. The app lines them up itself.",
        "Put each phone close to one speaker: that is how the app best tells who is talking.",
      ],
    },
    {
      title: "2. Transcribe",
      points: [
        "Choose the language and number of speakers and click Start transcription.",
        "Everything runs on your own computer. You can keep working meanwhile.",
        "Several interviews? Transcribe all puts them in a queue.",
      ],
    },
    {
      title: "3. Correct",
      points: [
        "Click a word to listen from there. Play/pause: Esc or ⏯ (with text selected, also the space bar).",
        `Yellow words are uncertain. ${F8}: next, ${k("Mod+Enter")}: correct.`,
        `${k("Alt+←")} / ${k("Alt+→")}: back/forward. ${k("Alt+↓")} / ${k("Alt+↑")}: slower/faster. ${k("Mod+L")}: repeat selection.`,
        `${k("Mod+1")}–9: insert an annotation, such as [laughs].`,
        "Enter splits a turn, Backspace at its start merges. Click the speaker name to give a turn to someone else.",
        "Does the other person say something short in the middle of a turn (\"yes, right\")? Select it and choose Said by…: one sentence becomes [Name: yes, right] in the same paragraph, more sentences become a paragraph of their own.",
        "Click the interview's name at the top to rename it.",
        `Everything is saved automatically. Mistake? ${k("Mod+Z")}.`,
      ],
    },
    {
      title: "4. Pseudonymise",
      points: [
        "Pseudonymise panel: enter what to replace and with what, for example John → [colleague 1]. Select a name in the text first and Add rule fills it in.",
        "A study's rules apply to all its interviews.",
        "You see the pseudonym in the text straight away; point at it for the original. The original is kept and only replaced when exporting.",
        "The audio is not pseudonymised.",
      ],
    },
    {
      title: "5. Quotes",
      points: [
        `Select text and press ${k("Mod+U")}.`,
        "Export from the Quotes panel or from the study: numbered, with an audio fragment per quote (optionally with an unrecognisable voice and bleeped names).",
      ],
    },
    {
      title: "6. Coding",
      points: [
        "Codes panel: make a codebook (with subcodes under a main code), select text and click + next to a code. In a study all interviews share one codebook.",
        "With two coders: both fill in your name under Coder, code separately, export your coding work (.qdpx) and import the other's. In the study > Codes > Compare you see the agreement (Cohen's kappa too), settle the differences and merge.",
        "Code with a language model: the app makes a pseudonymised package for a chat model of your choice (such as your university's Copilot). You paste the answer back and decide on each proposal.",
        "In the study: the Codes tab for the codebook, Analysis for every passage per code, a matrix per interview or participant attribute, codes that occur together, queries and an overview, also as CSV. REFI-QDA (.qdpx) takes codes and coded passages along, and Import (.qdpx) brings codes back from ATLAS.ti, MAXQDA or NVivo.",
        "Typed yourself or corrected in Word? New transcription > Import an existing transcript. Without the recording you can read and code at once; with it, your own words get the recording's times (sync). Linking later works too: Link recording… in the editor.",
      ],
    },
    {
      title: "7. Export",
      points: [
        "Export (top right): Word, text, MAXQDA, ATLAS.ti, NVivo, REFI-QDA (.qdpx) or subtitles.",
        "Include audio puts the trimmed and aligned sound next to it; the times in the transcript match it.",
        "A whole study at once: open the study and choose Export.",
      ],
    },
    {
      title: "8. Share with a fellow student",
      points: [
        "On an interview or study choose ⋯ > Share as ZIP. The file is named after the interview or study, followed by the date and time.",
        "It holds the transcript, recording, quotes and pseudonymisation rules. Only send it through a channel your institution allows for research data.",
        "The other person chooses Import ZIP (bottom left) or drops the file on the app. If the interview or study is already there, a copy is added next to it, with ‘imported’ and the date in its name.",
        "Transcribing again is only possible on the computer with the original recordings.",
      ],
    },
    {
      title: "Privacy",
      points: [
        "The app itself never sends recordings or transcripts. Only what you export, share or copy leaves your computer, such as a package for a language model.",
        "The internet is only used to download speech models and to check for updates (can be turned off in Settings).",
      ],
    },
    {
      title: "Need help?",
      points: [
        "Settings > About > System information: copy that text and send it along with your question or report. It holds no recordings, transcripts or names, and nothing is sent.",
      ],
    },
  ];
}
