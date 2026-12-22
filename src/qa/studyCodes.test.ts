import "./setup";
import { createElement as h } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaks, summary, type Written } from "./fixture";
import { Root, textOf } from "./miniReact";
import { data, resetData, take } from "./apiMock";

vi.mock("@/components/ui", () => import("./fakeUi"));
vi.mock("@/lib/platform", async () => (await import("./apiMock")).platform);
vi.mock("@/lib/clipboard", async () => (await import("./apiMock")).clipboard);
vi.mock("@/lib/api", async () => (await import("./apiMock")).apiModule);

import { StudyCodes, type CodingSection } from "@/screens/StudyCoding";
import { ParticipantsTable } from "@/screens/Participants";
import { MethodsDialog } from "@/screens/StudyTools";
import { useApp } from "@/lib/store";

const check = (out: Written[], n = 1) => {
  expect(useApp.getState().toasts.filter((t) => t.tone === "error").map((t) => t.message)).toEqual([]);
  expect(out.length).toBeGreaterThanOrEqual(n);
  if (process.env.QA_SHOW) console.log(`${out.length} file(s)\n` + summary(out).join("\n"));
  expect(leaks(out)).toEqual([]);
};
beforeEach(() => {
  take();
  resetData();
  localStorage.clear();
  useApp.setState({ toasts: [], studies: [data.study], info: { version: "1.0.1" } as never, settings: { ...useApp.getState().settings, coderName: "Codeur 1" } });
});
async function codes(section: CodingSection) {
  const root = new Root(h(StudyCodes, { study: data.study, projects: data.projects, onImport: () => {}, section }));
  await root.settle();
  return root;
}
const labels = (root: Root) => root.all((n) => typeof n.props.onClick === "function").map((n) => textOf(n).trim());

describe("codes of a study", () => {
  it("coding work (.qdpx)", async () => {
    const root = await codes("coders");
    await root.click("Codeerwerk exporteren (.qdpx)…").catch((e) => {
      throw new Error(`${e}\n${labels(root).join(" | ")}`);
    });
    check(take(), 2);
  });
  for (const format of ["Word", "Markdown", "Codeboek (.qdc)"]) {
    it(`codebook as ${format}`, async () => {
      const root = await codes("codebook");
      await root.click("Codeboek exporteren…").catch((e) => {
        throw new Error(`${e}\n${labels(root).join(" | ")}`);
      });
      const pick = labels(root).find((l) => l.toLowerCase().startsWith(format.toLowerCase()))!;
      await root.click(pick);
      if (labels(root).includes("Alle")) await root.click("Alle");
      await root.click("Exporteren…").catch(() => root.click("Exporteren"));
      check(take(), 2);
    });
  }
  it("codebook log", async () => {
    const root = await codes("codebook");
    await root.click("Logboek");
    await root.click("Opslaan als tekst").catch((e) => {
      throw new Error(`${e}\n${labels(root).join(" | ")}`);
    });
    check(take(), 2);
  });
  it("passages (CSV)", async () => {
    const root = await codes("analysis");
    await root.click("Fragmenten (CSV)…").catch((e) => {
      throw new Error(`${e}\n${labels(root).join(" | ")}`);
    });
    check(take(), 2);
  });
  for (const by of ["", "attr"]) {
    it(`matrix ${by ? "per attribute" : "per interview"}, all formats`, async () => {
      const root = await codes("analysis");
      await root.click("Matrix");
      if (by) {
        root.all((n) => n.type === "select")[0].props.onChange({ target: { value: data.study.attributes[0] } });
        await root.settle();
      }
      const items = root.all((n) => n.type === "item").map((n) => textOf(n));
      expect(items.length).toBe(4);
      for (const l of items) await root.click(l);
      check(take(), 8);
    });
  }
});

describe("participants", () => {
  it("table (CSV)", async () => {
    const root = new Root(h(ParticipantsTable, { study: data.study, projects: data.projects }));
    await root.settle();
    await root.click("Exporteren als CSV").catch((e) => {
      throw new Error(`${e}\n${labels(root).join(" | ")}`);
    });
    check(take(), 2);
  });
});

describe("methods", () => {
  it("paragraph", async () => {
    const root = new Root(h(MethodsDialog, { study: data.study, projects: data.projects, onClose: () => {} }));
    await root.settle();
    await root.click("Kopiëren").catch((e) => {
      throw new Error(`${e}\n${labels(root).join(" | ")}`);
    });
    const out = take();
    expect(String(out[0].bytes)).toContain("Polarity Transcribe");
    check(out);
  });
});

describe("names cut in two", () => {
  // Interview a: "Mijn arts Jan [uhm] [stilte] de [hm-hm] [hoest] Vries, Bakker's huisarts, …": coded from "Vries," on.
  it("a coded passage that starts halfway through a name (CSV)", async () => {
    const before = data.extras;
    data.extras = (id) => ({ ...before(id), codings: [{ id: "1", code: data.study.codes![0].id, s: 15, e: 17.4, speaker: "S2", memo: "", createdAt: 1 }] });
    const root = await codes("analysis");
    await root.click("Fragmenten (CSV)…");
    const out = take();
    expect(String(new TextDecoder().decode(out[1].bytes as Uint8Array))).toContain("huisarts");
    check(out, 2);
  });
});

describe("a participant code that is a name with a rule", () => {
  beforeEach(() => {
    data.study.participants.forEach((p, i) => (p.code = ["Bakker", "Kuipers", "Overmars", "Dekkers"][i]));
  });
  it("coding work (.qdpx)", async () => {
    const root = await codes("coders");
    await root.click("Codeerwerk exporteren (.qdpx)…");
    check(take(), 2);
  });
  it("passages (CSV)", async () => {
    const root = await codes("analysis");
    await root.click("Fragmenten (CSV)…");
    check(take(), 2);
  });
  it("table (CSV)", async () => {
    const root = new Root(h(ParticipantsTable, { study: data.study, projects: data.projects }));
    await root.settle();
    await root.click("Exporteren als CSV");
    check(take(), 2);
  });
});
