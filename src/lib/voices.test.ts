import { describe, expect, it, vi } from "vitest";

// i18n only needs the store for its hook; the real one would start the mock backend.
vi.mock("./store", () => ({ useApp: () => "nl" }));

import { translate } from "./i18n";
import type { TFn } from "./i18n";
import { appliedText, formatScore, learnText } from "./voices";

const nl: TFn = (key, params) => translate("nl", key, params);
const en: TFn = (key, params) => translate("en", key, params);

describe("voice recognition texts", () => {
  it("writes scores the way each language does", () => {
    expect(formatScore(0.8234, "nl")).toBe("0,82");
    expect(formatScore(0.8234, "en")).toBe("0.82");
  });

  it("explains each learning outcome", () => {
    const base = { projectId: "p", name: "R01", seconds: 44.6, consistency: 0.931 };
    expect(learnText(nl, { ...base, outcome: "learned" }, "Interviewer", "nl")).toBe("geleerd (45 s spraak, overeenkomst 0,93)");
    expect(learnText(nl, { ...base, outcome: "no_speaker" }, "Interviewer", "nl")).toContain("‘Interviewer’");
    expect(learnText(en, { ...base, outcome: "mixed", consistency: 0.71 }, "I", "en")).toContain("consistency 0.71");
  });

  it("names the speaker that was recognised", () => {
    const row = { projectId: "p", name: "R02", outcome: "auto" as const, speaker: "S2", speakerName: "Interviewer", score: 0.82, renamed: true };
    expect(appliedText(nl, row, "nl")).toBe("herkend: Interviewer (score 0,82)");
    expect(appliedText(en, { ...row, outcome: "unknown", score: 0.18 }, "en")).toBe("interviewer not found (highest score 0.18)");
  });
});
