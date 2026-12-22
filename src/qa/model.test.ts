import "./setup";
import { createElement as h } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaks, NAMES, summary, type Written } from "./fixture";
import { Root, textOf } from "./miniReact";
import { data, resetData, take } from "./apiMock";

vi.mock("@/components/ui", () => import("./fakeUi"));
vi.mock("@/lib/platform", async () => (await import("./apiMock")).platform);
vi.mock("@/lib/clipboard", async () => (await import("./apiMock")).clipboard);
vi.mock("@/lib/api", async () => (await import("./apiMock")).apiModule);

import { ModelDialog } from "@/editor/ModelDialog";
import { StudyCodebookBuild } from "@/screens/StudyCodebookBuild";
import { StudyCodes } from "@/screens/StudyCoding";
import { mergeRules } from "@/lib/anonymize";
import { useApp } from "@/lib/store";
import type { ModelLogEntry, Round } from "@/lib/types";

const EVERY = Object.values(NAMES).join(" en ");
const check = (out: Written[], n = 1) => {
  expect(useApp.getState().toasts.filter((t) => t.tone === "error").map((t) => t.message)).toEqual([]);
  expect(out.length).toBeGreaterThanOrEqual(n);
  if (process.env.QA_SHOW) console.log(`${out.length} file(s)\n` + summary(out).join("\n"));
  expect(leaks(out)).toEqual([]);
};
const labels = (root: Root) => root.all((n) => typeof n.props.onClick === "function").map((n) => textOf(n).trim());
beforeEach(() => {
  take();
  resetData();
  localStorage.clear();
  useApp.setState({ toasts: [], studies: [data.study], info: { version: "1.0.1" } as never, settings: { ...useApp.getState().settings, coderName: "Codeur 1" } });
});

/** The dialog with what the editor gives it for interview a (Editor.tsx, the ModelDialog element). */
async function model(more: { codes?: boolean } = {}) {
  const extras = data.extras("a");
  const others = data.projects.filter((p) => p.id !== "a").flatMap((p) => data.extras(p.id).anonymize);
  const rules = mergeRules(extras.anonymize, data.study.pseudonyms);
  const kept = { rounds: [] as Round[], log: [] as ModelLogEntry[] };
  localStorage.setItem("pt.coding.context:study", `Onderzoek naar ${EVERY}.`);
  const element = () =>
    h(ModelDialog, {
      open: true, onOpenChange: () => {}, lang: "nl", codes: more.codes === false ? [] : (data.study.codes ?? []), getTranscript: () => data.transcript("a"), rules, outside: [],
      codeRules: mergeRules([...extras.anonymize, ...others], data.study.pseudonyms), keep: [], glossary: [], study: data.study, project: data.projects[0],
      rounds: kept.rounds, codings: (extras.codings ?? []).slice(0, 2), proposals: [], onRounds: (r) => void (kept.rounds = r), log: kept.log,
      onLog: (e) => void kept.log.push({ ...e, id: String(kept.log.length), at: 1 }), onProposals: () => {}, onCoder: () => {}, onCheck: () => {},
    });
  const root = new Root(element());
  await root.settle();
  const tick = async (text: string) => {
    const label = root.all((n) => n.type === "label" && textOf(n).includes(text)).pop()!;
    label.children.flatMap((c) => (typeof c === "string" ? [] : [c])).find((c) => c.type === "input")!.props.onChange({ target: { checked: true } });
    await root.settle();
  };
  const type = async (placeholder: string, value: string) => {
    root.all((n) => n.type === "textarea" && String(n.props.placeholder ?? "").startsWith(placeholder))[0].props.onChange({ target: { value } });
    await root.settle();
  };
  return { root, tick, type, kept, refresh: async () => (root.update(element()), root.settle()) };
}

describe("a package for a language model", () => {
  for (const mode of ["Het hele interview", "Alleen wat nog open ligt", "Open, codeboek nog niet vast"]) {
    it(`copied: ${mode}`, async () => {
      const m = await model();
      if (mode.startsWith("Alleen")) await m.tick("Interviewer"); // the interviewer's turn has no code yet
      await m.root.click(mode).catch((e) => {
        throw new Error(`${e}\n${labels(m.root).join(" | ")}`);
      });
      await m.tick("er staat niets meer in");
      await m.root.click("Kopiëren");
      const out = take();
      expect(String(out[0].bytes)).toContain("[arts]");
      check(out);
    });
  }
  it("extra instruction with a name from another interview", async () => {
    const m = await model();
    await m.type("Bijvoorbeeld: let ook op", `Let op ${EVERY}`);
    await m.tick("er staat niets meer in");
    await m.root.click("Kopiëren");
    check(take());
  });
  it("saved as files, and the log saved", async () => {
    const m = await model();
    await m.tick("er staat niets meer in");
    await m.root.click("Als bijlage");
    await m.root.click("Opdracht kopiëren");
    await m.root.click("Bestand bewaren…");
    await m.refresh();
    await m.root.click("3. Logboek").catch((e) => {
      throw new Error(`${e}\n${labels(m.root).join(" | ")}`);
    });
    await m.root.click("Exporteren…").catch((e) => {
      throw new Error(`${e}\n${labels(m.root).join(" | ")}`);
    });
    check(take(), 3);
  });
});

describe("a package to build the codebook", () => {
  it("leaks nothing", async () => {
    localStorage.setItem("pt.coding.context:study", `Onderzoek naar ${EVERY}.`);
    const items = data.projects.filter((p) => p.status === "ready").map((project) => ({ project, extras: data.extras(project.id) }));
    const root = new Root(h(StudyCodebookBuild, { open: true, onClose: () => {}, study: data.study, items, rules: mergeRules(data.projects.flatMap((p) => data.extras(p.id).anonymize), data.study.pseudonyms) } as never));
    await root.settle();
    await root.click("Pakket kopiëren").catch((e) => {
      throw new Error(`${e}\n${labels(root).join(" | ")}`);
    });
    check(take());
  });
});

describe("a third opinion", () => {
  it("leaks nothing", async () => {
    localStorage.setItem("pt.coding.context:study", `Onderzoek naar ${EVERY}.`);
    const root = new Root(h(StudyCodes, { study: data.study, projects: data.projects, onImport: () => {}, section: "coders" }));
    await root.settle();
    await root.click("Voorleggen aan een taalmodel…");
    const box = root.all((n) => n.type === "input" && n.props.type === "checkbox")[0];
    box.props.onChange({ target: { checked: true } });
    await root.settle();
    await root.click("Kopiëren");
    const out = take();
    expect(String(out[0].bytes)).toContain("FRAGMENTEN");
    check(out);
  });
});

describe("names cut in two", () => {
  it("a third opinion: a fragment that ends after an initial", async () => {
    // 26 words, the last "J.": the turn is cut after it, as after the end of a sentence.
    const words = [..."een twee drie vier vijf zes zeven acht negen tien elf twaalf dertien veertien vijftien zestien zeventien achttien negentien twintig en toen kwam onze huisarts J.".split(" "), ..."de Vries langs en die zei dat het allemaal wel goed zou komen met mijn moeder en met mij, zei hij toen.".split(" ")];
    data.transcript = () => ({
      version: 1, language: "nl", duration: 90, speakers: [{ id: "S1", name: "Interviewer" }, { id: "S2", name: "R01" }],
      paragraphs: [{ id: "p", speaker: "S2", start: 0, end: 60, items: words.map((t, i) => ({ k: "w" as const, t, s: i, e: i + 0.9, c: 1 })) }],
    });
    const before = data.extras;
    data.extras = (id) => ({ ...before(id), anonymize: [{ find: "J. de Vries", replace: "[arts]" }], codings: [
      { id: "1", code: data.study.codes![0].id, s: 0, e: 60, speaker: "S2", memo: "", createdAt: 1 },
      { id: "2", code: data.study.codes![1].id, s: 0, e: 60, speaker: "S2", memo: "", createdAt: 1, coder: "Codeur 2" },
    ] });
    data.study.codes!.forEach((c) => Object.assign(c, { name: c.id.slice(-1), description: "", memo: "" }));
    const root = new Root(h(StudyCodes, { study: data.study, projects: data.projects, onImport: () => {}, section: "coders" }));
    await root.settle();
    await root.click("Voorleggen aan een taalmodel…");
    root.all((n) => n.type === "input" && n.props.type === "checkbox")[0].props.onChange({ target: { checked: true } });
    await root.settle();
    await root.click("Kopiëren");
    const out = take();
    expect(String(out[0].bytes)).toContain("onze huisarts");
    check(out);
  });
});
