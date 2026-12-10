import { describe, expect, it, vi } from "vitest";

// i18n only needs the store for its hook; the real one would start the mock backend.
vi.mock("./store", () => ({ useApp: () => "nl" }));

import { allTexts, choosePlurals, translate } from "./i18n";

describe("plural forms", () => {
  it("picks the first form for one and the second otherwise, also inside a form", () => {
    const text = "{n:the proposal|all {n} proposals}, {k} {k:code|codes}";
    expect(choosePlurals(text, { n: 1, k: 2 })).toBe("the proposal, {k} codes");
    expect(choosePlurals(text, { n: 0, k: 1 })).toBe("all {n} proposals, {k} code");
    expect(choosePlurals(text)).toBe("all {n} proposals, {k} codes");
  });

  it("says 1 proposal, not 1 proposals, in both languages", () => {
    expect(translate("en", "coding.proposals", { n: 1 })).toBe("1 proposal from the language model");
    expect(translate("en", "coding.proposals", { n: 3 })).toBe("3 proposals from the language model");
    expect(translate("nl", "coding.proposals", { n: 1 })).toBe("1 voorstel van het taalmodel");
    expect(translate("en", "model.pseudoRules", { n: 1 })).toBe("The package is always pseudonymised: 1 replacement rule is applied.");
    expect(translate("nl", "model.pseudoRules", { n: 2 })).toBe("Het pakket wordt altijd gepseudonimiseerd: 2 vervangingsregels worden toegepast.");
    expect(translate("en", "coding.rejectAllConfirm", { n: 1 })).toBe("Reject the proposal?");
    expect(translate("en", "coding.rejectAllConfirm", { n: 4 })).toBe("Reject all 4 proposals?");
  });

  it("has only well-formed plural forms, and no (s) after a number", () => {
    const bad: string[] = [];
    for (const lang of ["nl", "en"] as const) {
      for (const [key, text] of allTexts(lang)) {
        if (/\{\w+:/.test(choosePlurals(text))) bad.push(`${lang} ${key}: unclosed plural form`);
        if (/\{\w+\}[^.,;:]*\(s\)/.test(text)) bad.push(`${lang} ${key}: "(s)" instead of a plural form`);
        for (const m of text.matchAll(/\{(\w+):/g)) if (!text.includes(`{${m[1]}}`) && !/\{\w+:[^}]*\{\w+\}/.test(text)) bad.push(`${lang} ${key}: plural on {${m[1]}} without the number`);
      }
    }
    expect(bad).toEqual([]);
  });
});
