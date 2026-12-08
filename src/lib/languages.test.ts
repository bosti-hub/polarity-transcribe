import { describe, expect, it } from "vitest";
import { dutchOrEnglish, isInterviewLanguage, languageName, sortedLanguages, tagLanguage } from "./languages";

describe("interview languages", () => {
  it("names languages in the interface language", () => {
    expect(languageName("de", "nl")).toBe("Duits");
    expect(languageName("de", "en")).toBe("German");
    expect(languageName("no", "nl")).toBe("Noors");
  });

  it("lists Dutch and English first, the rest by name", () => {
    const list = sortedLanguages("nl").map((l) => l.code);
    expect(list.slice(0, 2)).toEqual(["nl", "en"]);
    expect(list.indexOf("de")).toBeLessThan(list.indexOf("tr"));
    expect(new Set(list).size).toBe(list.length);
  });

  it("knows which codes it offers", () => {
    expect(isInterviewLanguage("tr")).toBe(true);
    expect(isInterviewLanguage("zh")).toBe(false);
    expect(isInterviewLanguage(null)).toBe(false);
  });

  it("writes tags in Dutch or English", () => {
    expect(tagLanguage({ language: "nl" })).toBe("nl");
    expect(tagLanguage({ language: "de" })).toBe("en");
    expect(tagLanguage({ language: "de", tagLanguage: "nl" })).toBe("nl");
    expect(dutchOrEnglish("fr", "nl")).toBe("nl");
    expect(dutchOrEnglish("en", "nl")).toBe("en");
  });
});
