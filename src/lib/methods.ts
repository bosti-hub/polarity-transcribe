// A methods paragraph for a thesis or article, from what the app knows about a study.

import { formatDuration } from "./transcript";
import type { Language } from "./types";

export interface MethodsFacts {
  n: number;
  seconds: number;
  checked: number;
  version: string;
  models: string[];
  methods: string[];
  pause: number;
  pseudonyms: boolean;
  confirmedReplacement?: boolean;
  confirmedKey?: boolean;
  unknownModels?: number;
  /** Number of ready interviews imported as manual transcripts (without automatic speech recognition). */
  manual?: number;
}

const MODEL_NAMES: Record<string, string> = {
  "ggml-large-v3-turbo-q8_0.bin": "large-v3-turbo",
  "ggml-large-v3-turbo.bin": "large-v3-turbo",
  "ggml-large-v3-q5_0.bin": "large-v3",
  "ggml-small-q5_1.bin": "small",
};

/** The methods paragraph in Dutch or English, from what the app knows about the study. */
export function methodsText(f: MethodsFacts, lang: Language): string {
  if (!f.n) return "";
  const models = f.models.map((m) => MODEL_NAMES[m] ?? m.replace(/^ggml-|\.bin$/g, "")).join(", ");
  const nl = lang === "nl";
  const manual = f.manual ?? 0;
  const allManual = f.n > 0 && manual >= f.n && f.models.length === 0;

  const speakerSentences: Record<string, [string, string]> = {
    own_mic: ["Sprekers zijn toegewezen op basis van een eigen microfoon per spreker.", "Speakers were attributed using a separate microphone per speaker."],
    delay: ["Sprekers zijn onderscheiden op basis van het tijdsverschil waarmee hun stem twee microfoons bereikte.", "Speakers were distinguished by the time difference with which their voice reached two microphones."],
    voice: ["Sprekers zijn onderscheiden op basis van stemkenmerken (sprekerherkenning met het WeSpeaker-model).", "Speakers were distinguished by voice characteristics (speaker embeddings from the WeSpeaker model)."],
  };
  const speakers = f.methods.filter((m) => m in speakerSentences).map((m) => speakerSentences[m][nl ? 0 : 1]).join(" ");
  const duration = formatDuration(f.seconds);
  const replaced = f.pseudonyms && f.confirmedReplacement;
  const unknown = f.unknownModels ?? (models ? 0 : f.n - manual);
  const known = f.n - manual - unknown;
  const interviews = (n: number) => `${n} interview${n === 1 ? "" : "s"}`;
  return [
    nl
      ? `De interviews (n = ${f.n}${allManual ? "" : ", samen " + duration}) zijn verwerkt met Polarity Transcribe ${f.version}, open-sourcesoftware die lokaal werkt.`
      : `The interviews (n = ${f.n}${allManual ? "" : ", " + duration + " in total"}) were processed with Polarity Transcribe ${f.version}, open-source software that runs locally.`,
    manual > 0 && (nl
      ? `${interviews(manual)} ${manual === 1 ? "is als bestaand transcript" : "zijn als bestaande transcripten"} geïmporteerd.`
      : `${interviews(manual)} ${manual === 1 ? "was imported as an existing transcript" : "were imported as existing transcripts"}.`),
    models && (nl
      ? `Voor ${interviews(known)} vermeldt de app ${f.models.length > 1 ? "de Whisper-modellen" : "het Whisper-model"} ${models} (via whisper.cpp).`
      : `For ${interviews(known)} the app records ${models} as the Whisper ${f.models.length > 1 ? "models" : "model"} used via whisper.cpp.`),
    unknown > 0 && (nl
      ? `Voor ${interviews(unknown)} is het spraakmodel onbekend.`
      : `For ${interviews(unknown)} the speech recognition model is unknown.`),
    !allManual && (nl
      ? `De ingestelde stiltedrempel van de studie is ${f.pause.toLocaleString("nl-NL")} seconden.`
      : `The study pause threshold is set to ${f.pause} seconds.`),
    speakers,
    nl
      ? `De app vermeldt voor ${f.checked} van de ${f.n} ${f.n === 1 ? "transcript" : "transcripten"} de status gecontroleerd of een volgende status.`
      : `The app lists ${f.checked} of ${f.n} ${f.n === 1 ? "transcript" : "transcripts"} as checked or at a later stage.`,
    replaced && (nl
      ? "Herleidbare gegevens zijn vervangen door pseudoniemen."
      : "Identifying details were replaced with pseudonyms."),
    replaced && f.confirmedKey && (nl
      ? "De sleutel is apart van de transcripten bewaard."
      : "The key was stored separately from the transcripts."),
  ].filter(Boolean).join(" ");
}
