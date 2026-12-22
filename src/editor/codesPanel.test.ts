import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({ api: {}, errorMessage: String }));
vi.mock("@/lib/store", () => ({
  useApp: (select: (state: { settings: { uiLanguage: "en" } }) => unknown) => select({ settings: { uiLanguage: "en" } }),
}));

import { TooltipProvider } from "@/components/ui";
import { CodesPanel } from "./CodesPanel";
import { QuotesPanel } from "./panels";
import type { AnonymizeRule, Code, Coding, Proposal, Quote } from "@/lib/types";

const noop = () => {};
const noopAsync = async () => {};

const rules: AnonymizeRule[] = [
  { find: "Cedar Ward", replace: "[ward]" },
  { find: "Dr. Cedar", replace: "[clinician]" },
  { find: "Secret Clinic", replace: "" },
];

const codes: Code[] = [{ id: "c1", name: "Workload", description: "", color: 0, memo: "", createdAt: 1 }];
const codings: Coding[] = [
  {
    id: "cd1",
    code: "c1",
    s: 10,
    e: 15,
    speaker: "S2",
    memo: "Happened on Cedar Ward",
    createdAt: 1,
  },
];
const proposals: Proposal[] = [
  {
    id: "p1",
    round: "r1",
    n: 1,
    code: "c1",
    reason: "Mentions workload on Cedar Ward",
    s: 20,
    e: 25,
    speaker: "S2",
  },
];

function renderCodes(pseudonyms?: AnonymizeRule[], modelOn = true, waiting = proposals) {
  const props = {
    focus: { kind: "coding" as const, code: "c1", id: "cd1", n: 1 },
    here: [] as string[],
    codes,
    inStudy: false,
    codings,
    proposals: waiting,
    show: true,
    onShow: noop,
    passage: (s: number) =>
      s === 20
        ? "Night shifts on Cedar Ward and Secret Clinic were exhausting."
        : "Everyone on Cedar Ward noticed the pressure.",
    meta: (_speaker: string, s: number) => `Dr. Cedar · 0:${s}`,
    onPlay: noop,
    onApply: noop,
    onAddCode: noop,
    onChangeCode: noop,
    onDeleteCode: noop,
    onRemoveCoding: noop,
    onChangeCodingMemo: noop,
    onKeepCoding: noop,
    onMergeCodes: noopAsync,
    layers: [],
    ownCount: 1,
    hiddenLayers: new Set<string>(),
    onToggleLayer: noop,
    onKeepLayer: noop,
    onUndoLayer: noop,
    onAccept: noop,
    onReject: noop,
    modelOn,
    onModel: noop,
    coderName: "",
    coders: [],
    viewCoder: "",
    onViewCoder: noop,
    ...(pseudonyms ? { pseudonyms } : {}),
  };
  return renderToStaticMarkup(createElement(TooltipProvider, null, createElement(CodesPanel, props)));
}

it("offers coding by hand first, and a language model only once it was chosen", () => {
  const off = renderCodes([], false, []);
  expect(off).not.toContain("Language model (AI)</");
  // One quiet way in, folded away under the display options.
  expect(off.match(/language model/gi)).toHaveLength(1);
  expect(off).toMatch(/<details class[^>]*>(?:(?!<\/details>).)*Use a language model \(AI\)…/s);
  expect(off).toContain('data-code-row="c1"');
  // Switched off after it was used: what is waiting stays reachable.
  expect(renderCodes([], false)).toContain('data-proposal="p1"');
});

it("shows waiting proposals without opening anything", () => {
  const html = renderCodes([]);
  const open = html.slice(html.indexOf("<details open"));
  expect(open.indexOf('data-proposal="p1"')).toBeGreaterThan(-1);
  expect(open.indexOf('data-proposal="p1"')).toBeLessThan(open.indexOf("</details>"));
  expect(html).toContain("1 proposal from the language model");
});

it("keeps model and manual coding buttons outside the collapsed display options", () => {
  const html = renderCodes([]);
  expect(html.split("<details")[0]).toContain("Language model (AI)");
  const manual = html.split("</details>").at(-1)!;
  expect(manual).toContain('data-code-row="c1"');
  expect(manual).toContain("Code the selection as Workload");
  expect(manual).toContain("<form");
  expect(manual.indexOf("<form")).toBeLessThan(manual.indexOf('data-code-row="c1"'));
});

describe("pseudonym display in CodesPanel and QuotesPanel", () => {
  it("hides original names on proposal cards and coded passages when pseudonyms are shown", () => {
    const html = renderCodes(rules);
    // Proposal card passage, reason and speaker follow the pseudonym setting.
    expect(html).toContain("Night shifts on [ward] and — were exhausting.");
    expect(html).toContain("Mentions workload on [ward]");
    // Coded passage card under the open code follows the same setting.
    expect(html).toContain("Everyone on [ward] noticed the pressure.");
    expect(html).toContain("Happened on [ward]");
    expect(html).toContain("[clinician] · 0:20");
    expect(html).toContain("[clinician] · 0:10");
    expect(html).not.toContain("Cedar Ward");
    expect(html).not.toContain("Dr. Cedar");
    expect(html).not.toContain("Secret Clinic");
    // Stored objects are never mutated.
    expect(proposals[0].reason).toBe("Mentions workload on Cedar Ward");
    expect(codings[0].memo).toBe("Happened on Cedar Ward");
  });

  it("shows original names again when pseudonyms are switched off", () => {
    const html = renderCodes([]);
    expect(html).toContain("Night shifts on Cedar Ward and Secret Clinic were exhausting.");
    expect(html).toContain("Everyone on Cedar Ward noticed the pressure.");
    expect(html).toContain("Dr. Cedar · 0:20");
    expect(html).not.toContain("[ward]");
  });

  it("follows the same pseudonym setting in QuotesPanel without mutating stored quotes", () => {
    const quotes: Quote[] = [{ id: "q1", text: "Back on Cedar Ward things changed.", s: 12, e: 16, speaker: "S2", note: "", createdAt: 1 }];
    const withPseudo = renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(QuotesPanel, {
          quotes,
          speakerName: () => "Dr. Cedar",
          formatTime: () => "0:12",
          onPlay: noop,
          onChange: noop,
          onAdd: noop,
          onExport: noop,
          pseudonyms: rules,
        }),
      ),
    );
    expect(withPseudo).toContain("Back on [ward] things changed.");
    expect(withPseudo).toContain("[clinician] · 0:12");
    expect(withPseudo).not.toContain("Cedar Ward");
    expect(quotes[0].text).toBe("Back on Cedar Ward things changed.");

    const withoutPseudo = renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(QuotesPanel, {
          quotes,
          speakerName: () => "Dr. Cedar",
          formatTime: () => "0:12",
          onPlay: noop,
          onChange: noop,
          onAdd: noop,
          onExport: noop,
        }),
      ),
    );
    expect(withoutPseudo).toContain("Back on Cedar Ward things changed.");
    expect(withoutPseudo).toContain("Dr. Cedar · 0:12");
  });
});
