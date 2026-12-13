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

  it("does not report Whisper ASR when all transcripts were imported manually", () => {
    const manualOnly = methodsText({ ...facts, n: 3, manual: 3, models: [], methods: [], checked: 3 }, "nl");
    expect(manualOnly).not.toContain("Whisper");
    expect(manualOnly).toContain("bestaande transcripten");
    const mixed = methodsText({ ...facts, n: 4, manual: 1, checked: 4 }, "en");
    expect(mixed).toContain("3 interviews");
    expect(mixed).toContain("1 interview was imported");
  });
});
