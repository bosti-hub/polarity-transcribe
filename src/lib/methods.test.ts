import { describe, expect, it } from "vitest";
import { methodsText } from "./methods";

describe("methods paragraph", () => {
  const facts = { n: 12, seconds: 12 * 3600, checked: 10, version: "0.2.0", models: ["ggml-large-v3-turbo-q8_0.bin"], methods: ["delay", "voice"], pause: 3, pseudonyms: true };
  it("describes the study in Dutch and English", () => {
    const nl = methodsText(facts, "nl");
    expect(nl).toContain("(n = 12, samen 12 h 0 min)");
    expect(nl).toContain("Polarity Transcribe 0.2.0");
    expect(nl).toContain("Whisper-model large-v3-turbo");
    expect(nl).toContain("twee microfoons");
    expect(nl).toContain("WeSpeaker");
    expect(nl).toContain("10 van de 12 transcripten");
    expect(nl).not.toContain("pseudoniemen");
    const en = methodsText({ ...facts, checked: 12, pseudonyms: false }, "en");
    expect(en).toContain("12 of 12");
    expect(en).not.toContain("marked as checked");
    expect(en).not.toContain("pseudonyms");
  });

  it("only reports confirmed actions and never invents missing models or corrections", () => {
    expect(methodsText({ ...facts, n: 0 }, "nl")).toBe("");
    const input = { ...facts, checked: 0, models: [] };
    for (const lang of ["nl", "en"] as const) {
      const text = methodsText(input, lang);
      expect(text).toContain(lang === "nl" ? "0 van de 12" : "0 of 12");
      expect(text).not.toMatch(/turbo|corrected|gecorrigeerd|Whisper|pseudon|sleutel|key/i);
      const confirmed = { ...input, confirmedReplacement: true };
      expect(methodsText(confirmed, lang)).toMatch(/pseudon/i);
      expect(methodsText(confirmed, lang)).not.toMatch(/sleutel|key/i);
      expect(methodsText({ ...confirmed, confirmedKey: true }, lang)).toMatch(/sleutel|key/i);
    }
    expect(methodsText({ ...facts, unknownModels: 2 }, "nl")).toContain("2 interviews is het spraakmodel onbekend");
  });

  describe("coding", () => {
    const coding = { mains: 5, subs: 12, passages: 84, interviews: 6, coders: 1, agreement: null, model: null, offered: false };
    it("has no coding paragraph when nothing is coded", () => {
      expect(methodsText(facts, "nl")).not.toContain("\n");
      expect(methodsText({ ...facts, coding: null }, "en")).not.toMatch(/codebook/);
    });
    it("describes coding by hand and says no language model was recorded", () => {
      const nl = methodsText({ ...facts, coding }, "nl").split("\n\n")[1];
      expect(nl).toBe(
        "Het codeboek telt 5 hoofdcodes en 12 subcodes; er zijn 84 fragmenten gecodeerd in 6 interviews. De app vermeldt geen gebruik van een taalmodel (AI) bij het coderen.",
      );
      expect(methodsText({ ...facts, coding: { ...coding, subs: 0, mains: 1, passages: 1, interviews: 1 } }, "nl")).toContain("Het codeboek telt 1 code; er is 1 fragment gecodeerd in 1 interview.");
      // On offer but without a trace: a third opinion on differences may have been asked.
      expect(methodsText({ ...facts, coding: { ...coding, offered: true } }, "en")).not.toMatch(/language model/);
    });
    it("gives the agreement of two coders only when the researcher asks for it, rounded down", () => {
      const two = { ...coding, coders: 2, agreement: { interviews: 3, agreement: 0.9996, kappa: 0.714 } };
      expect(methodsText({ ...facts, coding: two }, "nl")).not.toMatch(/kappa/);
      expect(methodsText({ ...facts, coding: two }, "nl")).toContain("Er waren 2 codeurs.");
      expect(methodsText({ ...facts, coding: two, withAgreement: true }, "nl")).toContain("was de overeenstemming per fragment 99% (Cohens kappa 0,71)");
      expect(methodsText({ ...facts, coding: { ...two, agreement: { ...two.agreement, kappa: null } }, withAgreement: true }, "en")).toContain("agreement per fragment was 99%.");
    });
    it("names each language model for what it did", () => {
      const model = { names: ["Claude Sonnet"], builder: "Mistral", interviews: 1, accepted: 1, of: 9, rejected: 0, codebook: true, coder: false };
      const nl = methodsText({ ...facts, coding: { ...coding, model } }, "nl");
      expect(nl).toContain("Een taalmodel (Mistral) stelde uit de eerste codes");
      expect(nl).toContain("is een taalmodel (Claude Sonnet) gebruikt");
      // The researcher did not say which model built the codebook: no other one is named for it.
      const en = methodsText({ ...facts, coding: { ...coding, model: { ...model, builder: undefined } } }, "en");
      expect(en).toContain("A language model drafted the codebook");
      expect(en).toContain("A language model (Claude Sonnet) was used in coding 1 interview;");
    });
    it("says so when only the descriptions of codes came from a language model", () => {
      const model = { names: [], describer: "Mistral", interviews: 0, accepted: 0, of: 9, rejected: 0, codebook: false, coder: false };
      const nl = methodsText({ ...facts, coding: { ...coding, model } }, "nl");
      expect(nl).toContain("Beschrijvingen van codes zijn overgenomen uit het antwoord van een taalmodel (Mistral).");
      expect(nl).not.toContain("geen gebruik");
    });
    it("writes correct Dutch about one interview coded by both", () => {
      const both = { ...coding, coders: 2, agreement: { interviews: 1, agreement: 0.9, kappa: 0.8 } };
      expect(methodsText({ ...facts, coding: both, withAgreement: true }, "nl")).toContain("Voor 1 interview dat beiden codeerden, was");
      expect(methodsText({ ...facts, coding: { ...both, agreement: { ...both.agreement, interviews: 2 } }, withAgreement: true }, "nl")).toContain("Voor 2 interviews die beiden codeerden, was");
    });
    it("reports what a language model did", () => {
      const model = { names: ["Claude Sonnet"], builder: "Claude Sonnet", interviews: 4, accepted: 30, of: 84, rejected: 11, codebook: true, coder: false };
      const nl = methodsText({ ...facts, coding: { ...coding, offered: true, model } }, "nl");
      expect(nl).toContain("Een taalmodel (Claude Sonnet) stelde uit de eerste codes een voorstel voor het codeboek op.");
      expect(nl).toContain("Bij het coderen van 4 interviews is een taalmodel gebruikt");
      expect(nl).toContain("30 van de 84 coderingen komen uit een aanvaard voorstel, 11 voorstellen zijn verworpen.");
      expect(nl).not.toContain("geen gebruik");
      const two = methodsText({ ...facts, coding: { ...coding, coders: 2, model: { ...model, rejected: 0 } } }, "nl");
      expect(two).toContain("30 van de 84 coderingen van de codeurs samen komen uit een aanvaard voorstel.");
      const en = methodsText({ ...facts, coding: { ...coding, model: { ...model, names: [], builder: undefined, codebook: false, accepted: 0, rejected: 0, coder: true } } }, "en");
      expect(en).toContain("A language model was used in coding 4 interviews");
      expect(en).toContain("also coded as a separate second coder");
      expect(en).not.toContain("rejected");
    });
  });

  it("does not report Whisper ASR when all transcripts were imported manually", () => {
    const manualOnly = methodsText({ ...facts, n: 3, manual: 3, models: [], methods: [], checked: 3 }, "nl");
    expect(manualOnly).not.toContain("Whisper");
    expect(manualOnly).toContain("bestaande transcripten");
    const mixed = methodsText({ ...facts, n: 4, manual: 1, checked: 4 }, "en");
    expect(mixed).toContain("3 interviews");
    expect(mixed).toContain("1 interview was imported");
  });
});
