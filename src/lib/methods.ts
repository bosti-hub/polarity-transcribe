// A methods paragraph for a thesis or article, from what the app knows about a study.

import { wholePercent } from "./agreement";
import type { CodingFacts } from "./codingFacts";
import { formatDuration } from "./transcript";
import type { Language } from "./types";

export interface MethodsFacts {
  n: number;
  /** Length of the recordings (a typed transcript without one has only estimated times). */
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
  /** How the study was coded; null or missing when nothing is coded. */
  coding?: CodingFacts | null;
  /** The researcher wants the agreement between two coders in the text (as it is stored now). */
  withAgreement?: boolean;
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
  const one = f.n === 1;
  // With typed transcripts among them, the length is that of the recordings only.
  const length = allManual ? "" : manual > 0 ? (nl ? `samen ${duration} aan opnamen` : `${duration} of recordings in total`) : nl ? `samen ${duration}` : `${duration} in total`;
  const opening = nl
    ? one ? `Het interview${allManual ? "" : ` (${duration})`} is` : `De interviews (${[`n = ${f.n}`, length].filter(Boolean).join(", ")}) zijn`
    : one ? `The interview${allManual ? "" : ` (${duration})`} was` : `The interviews (${[`n = ${f.n}`, length].filter(Boolean).join(", ")}) were`;
  return [
    nl
      ? `${opening} verwerkt met Polarity Transcribe ${f.version}, open-sourcesoftware die lokaal werkt.`
      : `${opening} processed with Polarity Transcribe ${f.version}, open-source software that runs locally.`,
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
      ? `De ingestelde stiltedrempel van de studie is ${f.pause.toLocaleString("nl-NL")} ${f.pause === 1 ? "seconde" : "seconden"}.`
      : `The study pause threshold is set to ${f.pause} ${f.pause === 1 ? "second" : "seconds"}.`),
    speakers,
    one
      ? nl
        ? `De app vermeldt voor het transcript ${f.checked ? "de status gecontroleerd of een volgende status" : "nog niet de status gecontroleerd"}.`
        : f.checked ? "The app lists the transcript as checked or at a later stage." : "The app does not list the transcript as checked yet."
      : nl
        ? `De app vermeldt voor ${f.checked} van de ${f.n} transcripten de status gecontroleerd of een volgende status.`
        : `The app lists ${f.checked} of ${f.n} transcripts as checked or at a later stage.`,
    replaced && (nl
      ? "Herleidbare gegevens zijn vervangen door pseudoniemen."
      : "Identifying details were replaced with pseudonyms."),
    replaced && f.confirmedKey && (nl
      ? "De sleutel is apart van de transcripten bewaard."
      : "The key was stored separately from the transcripts."),
  ].filter(Boolean).join(" ") + (f.coding ? "\n\n" + codingText(f.coding, f.withAgreement === true, lang) : "");
}

/** The second paragraph: the codebook, the coders, and whether a language model was used. */
function codingText(c: CodingFacts, withAgreement: boolean, lang: Language): string {
  const nl = lang === "nl";
  const locale = nl ? "nl-NL" : "en-GB";
  const num = (x: number, digits = 0) => x.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const plural = (n: number, one: string, more: string) => `${num(n)} ${n === 1 ? one : more}`;
  const interviews = (n: number) => plural(n, "interview", "interviews");
  const mains = nl ? plural(c.mains, "hoofdcode", "hoofdcodes") : plural(c.mains, "main code", "main codes");
  const subs = nl ? plural(c.subs, "subcode", "subcodes") : plural(c.subs, "subcode", "subcodes");
  const book = c.subs > 0 ? `${mains} ${nl ? "en" : "and"} ${subs}` : nl ? plural(c.mains, "code", "codes") : plural(c.mains, "code", "codes");
  const a = withAgreement ? c.agreement : null;
  const m = c.model;
  // Rounded down, so it never says 100% for less than all of it.
  const percent = a ? num(wholePercent(a.agreement)) : "";
  // Each model is named for what it did; the same one is not named twice.
  const named = (names: (string | undefined)[]) => (names.some(Boolean) ? ` (${names.filter(Boolean).join(", ")})` : "");
  const builder = named([m?.builder]);
  const by = named(m?.names ?? []);
  const coder = m?.codebook && by === builder ? "" : by;
  const taken = m?.taken ?? 0;
  return [
    nl
      ? `Het codeboek telt ${book}; er ${c.passages === 1 ? "is" : "zijn"} ${plural(c.passages, "fragment", "fragmenten")} gecodeerd in ${interviews(c.interviews)}.`
      : `The codebook has ${book}; ${plural(c.passages, "passage was", "passages were")} coded in ${interviews(c.interviews)}.`,
    c.coders > 1 && (nl ? `Er waren ${num(c.coders)} codeurs.` : `There were ${num(c.coders)} coders.`),
    a && (nl
      ? `Voor ${interviews(a.interviews)} ${a.interviews === 1 ? "dat" : "die"} beiden codeerden, was de overeenstemming per fragment ${percent}%${a.kappa === null ? "" : ` (Cohens kappa ${num(a.kappa, 2)})`}.`
      : `For ${interviews(a.interviews)} coded by both, agreement per fragment was ${percent}%${a.kappa === null ? "" : ` (Cohen's kappa ${num(a.kappa, 2)})`}.`),
    !m && !c.offered && !c.traces && !c.opinions && (nl
      ? "De app vermeldt geen gebruik van een taalmodel (AI) bij het coderen."
      : "The app has no record of a language model (AI) being used for the coding."),
    !m && c.traces && (nl
      ? "De app vermeldt wel werk met een taalmodel (AI) in deze studie, maar volgens de app komt geen van de coderingen van nu daaruit."
      : "The app does have a record of work with a language model (AI) in this study, but according to the app none of the present codings come from it."),
    m && m.codebook && (nl
      ? `Een taalmodel${builder} stelde uit de eerste codes een voorstel voor het codeboek op.`
      : `A language model${builder} drafted the codebook from the first codes.`),
    m && m.describer !== undefined && (nl
      ? `Beschrijvingen van codes zijn overgenomen uit het antwoord van een taalmodel${named([m.describer])}.`
      : `Descriptions of codes were taken from the answer of a language model${named([m.describer])}.`),
    m && m.interviews > 0 && (nl
      ? `Bij het coderen van ${interviews(m.interviews)} is een taalmodel${coder} gebruikt; de app stuurt zelf niets naar een taalmodel, de tekst is met de hand gekopieerd.`
      : `A language model${coder} was used in coding ${interviews(m.interviews)}; the app itself sends nothing to a language model, the text was copied by hand.`),
    m && (m.accepted > 0 || m.rejected > 0) && (nl
      ? `Voorstellen van het model telden pas mee na aanvaarding door de onderzoeker: ${num(m.accepted)} van de ${plural(m.of, "codering", "coderingen")}${c.coders > 1 ? " van de codeurs samen" : ""} ${m.accepted === 1 ? "komt" : "komen"} uit een aanvaard voorstel${m.rejected > 0 ? `, ${plural(m.rejected, "voorstel is", "voorstellen zijn")} verworpen` : ""}.`
      : `The model's proposals only counted once the researcher accepted them: ${num(m.accepted)} of the ${plural(m.of, "coding", "codings")}${c.coders > 1 ? " of the coders together" : ""} ${m.accepted === 1 ? "comes" : "come"} from an accepted proposal${m.rejected > 0 ? `, ${plural(m.rejected, "proposal was", "proposals were")} rejected` : ""}.`),
    m && (m.coder || taken > 0) && (nl
      ? `Het taalmodel codeerde daarnaast als aparte tweede codeur${taken > 0 ? `; ${plural(taken, "codering", "coderingen")} daarvan ${taken === 1 ? "is" : "zijn"} bij het samenvoegen overgenomen` : ""}.`
      : `The language model also coded as a separate second coder${taken > 0 ? `; ${num(taken)} of its codings ${taken === 1 ? "was" : "were"} taken over when the two were merged` : ""}.`),
    c.opinions && (nl
      ? "Over verschillen tussen de codeurs is een taalmodel (AI) om een derde mening gevraagd; de onderzoeker besliste."
      : "A language model (AI) was asked for a third opinion on differences between the coders; the researcher decided."),
  ].filter(Boolean).join(" ");
}
