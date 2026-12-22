// The steps on the codebook card: ticked when done, not before, and none that can never be ticked.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
vi.mock("@/lib/api", () => ({ api: {}, errorMessage: String }));
vi.mock("@/lib/store", () => ({ useApp: (select: (s: object) => unknown) => select({ settings: { uiLanguage: "en" } }) }));

import { CodebookGuide } from "./StudyCodebookGuide";
import type { ProjectExtras, Study } from "@/lib/types";

const coded = { codings: [{ id: "c", code: "a", s: 0, e: 1, speaker: "S2", memo: "", createdAt: 1 }] };
/** Which step the card says is next: 1 for the first, "done" when all are. */
function next(study: object, extras: object[], model = false): number | "done" {
  const items = extras.map((e, i) => ({ project: { id: `p${i}`, name: `P${i}`, participantIds: [] }, extras: e as ProjectExtras }));
  const html = renderToStaticMarkup(
    createElement(CodebookGuide, { model, total: items.length, study: { id: "s", participants: [], ...study } as unknown as Study, items: items as never, onBuild() {}, onShowUndescribed() {}, onHide() {} }),
  );
  return html.includes("all steps done") ? "done" : Number(/step (\d) of/.exec(html)?.[1]);
}
const codes = [{ id: "a", name: "A", description: "when", color: 0, memo: "" }, { id: "b", name: "B", description: "when", color: 1, memo: "" }];

describe("the steps on the codebook card", () => {
  it("can be finished with a flat list of codes that needs no merging", () => {
    expect(next({ codes }, [coded, {}])).toBe(1);
    expect(next({ codes: codes.map((c) => ({ ...c, description: "" })) }, [coded, coded])).toBe(2);
    expect(next({ codes }, [coded, coded])).toBe("done");
  });
  it("do not count what was done to codes that were all deleted, or a merge that was undone", () => {
    const fresh = codes.map((c) => ({ ...c, description: "" }));
    expect(next({ codes: fresh, codebookLog: [{ at: 1, kind: "merged" }, { at: 2, kind: "cleared" }] }, [coded, coded])).toBe(2);
    expect(next({ codes: fresh, codebookLog: [{ at: 1, kind: "merged" }, { at: 2, kind: "undone", from: "merged" }] }, [coded, coded])).toBe(2);
    expect(next({ codes: fresh, codebookLog: [{ at: 1, kind: "merged" }] }, [coded, coded])).toBe(3);
    // With a language model: the codebook built before is gone, so building is the next step.
    expect(next({ codes, codebookLog: [{ at: 1, kind: "built" }, { at: 2, kind: "cleared" }] }, [coded, coded], true)).toBe(2);
  });
  it("take an interview as coded with the codebook when every part is answered", () => {
    const round = { id: "r", createdAt: 5, fragments: [], parts: [[1, 5], [6, 9]], speakers: ["S2"], complete: true };
    const answered = (...parts: number[]) => ({ ...coded, rounds: [round], modelLog: parts.map((p) => ({ id: `${p}`, at: 6, kind: "answer", round: "r", parts: [p] })) });
    const book = { codes, codebookLog: [{ at: 1, kind: "built" }] };
    expect(next(book, [answered(0), answered(0, 1)], true)).toBe(4);
    expect(next(book, [answered(0, 1), answered(0, 1)], true)).toBe("done");
  });
});
