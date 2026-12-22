import "./setup";
import { createElement as h } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as fx from "./fixture";
import { leaks, summary, type Written } from "./fixture";
import { Root } from "./miniReact";

const state = vi.hoisted(() => ({ files: [] as { path: string; bytes: Uint8Array | string }[], clips: [] as unknown[][] }));
vi.mock("@/components/ui", () => import("./fakeUi"));
vi.mock("@/lib/platform", () => ({
  pickFolder: async () => "/keuze",
  isVideoPath: () => false,
  pickSavePath: async (name: string) => (state.files.push({ path: name, bytes: "" }), `/keuze/${name}`),
}));
vi.mock("@/lib/api", async () => {
  const f = await import("./fixture");
  return {
    isTauri: false,
    errorMessage: (e: unknown) => String(e),
    events: {},
    api: {
      loadManual: async () => null,
      loadTranscript: async (id: string) => f.transcriptOf(id),
      loadExtras: async (id: string) => f.extrasOf(id),
      listProjects: async () => f.projects(),
      writeFile: async (path: string, bytes: Uint8Array) => void state.files.push({ path, bytes }),
      copyOriginal: async (_: string, path: string) => (state.files.push({ path, bytes: "" }), true),
      exportClip: async (...a: unknown[]) => (state.clips.push(a), void state.files.push({ path: String(a[3]), bytes: "" })),
      exportRecording: async (_: string, path: string) => void state.files.push({ path, bytes: "" }),
      revealInFolder: async () => {},
    },
  };
});

import { StudyExportDialog } from "@/screens/StudyExport";
import { useApp } from "@/lib/store";

const files = () => state.files.splice(0) as Written[];
beforeEach(() => {
  files();
  state.clips.length = 0;
  localStorage.clear();
  const study = fx.study();
  useApp.setState({ studies: [study], info: { version: "1.0.1" } as never, settings: { ...useApp.getState().settings, coderName: "Codeur 1" } });
});

async function dialog(tab: "transcript" | "quotes" = "transcript") {
  const root = new Root(h(StudyExportDialog, { study: fx.study(), projects: fx.projects(), onClose: () => {}, tab, onTab: () => {} }));
  await root.settle();
  return root;
}
const toggle = async (root: Root, label: string) => {
  const s = root.all((n) => n.type === "switch" && n.props.label === label)[0];
  if (!s) throw new Error(`no switch ${label}`);
  s.props.onChange(!s.props.checked);
  await root.settle();
};
const errors = () => useApp.getState().toasts.filter((t) => t.tone === "error").map((t) => t.message);

describe("study export", () => {
  for (const format of ["Word", "MAXQDA", "NVivo", "CSV", "Tekst", "Markdown", "JSON"]) {
    it(`leaks nothing (${format})`, async () => {
      const root = await dialog();
      const card = root.all((n) => n.props.role === "radio").find((n) => root && JSON.stringify(n.children).toLowerCase().includes(format.toLowerCase()));
      if (!card) throw new Error(`no format ${format}: ${root.all((n) => n.props.role === "radio").map((n) => JSON.stringify(n.children.length)).join()}`);
      card.props.onClick();
      await root.settle();
      await toggle(root, "Oorspronkelijke opnames kopiëren");
      await root.click("Map kiezen en exporteren");
      expect(errors()).toEqual([]);
      const out = files();
      expect(out.length).toBeGreaterThan(4);
      { if (process.env.QA_SHOW) console.log(summary(out).join("\n")); expect(leaks(out)).toEqual([]); };
    });
  }
});

describe("study export, only checked interviews", () => {
  it("still applies the rules of the interviews left out", async () => {
    const root = await dialog();
    await toggle(root, "Alleen gecontroleerde interviews");
    await root.click("Map kiezen en exporteren");
    { const out = files(); if (process.env.QA_SHOW) console.log(summary(out).join("\n")); expect(leaks(out)).toEqual([]); };
  });
});

describe("quotes of a study", () => {
  for (const format of ["Word (.docx)", "CSV", "Platte tekst (.txt)", "Markdown (.md)"]) {
    it(`leak nothing (${format})`, async () => {
      const root = await dialog("quotes");
      await root.all((n) => n.props.role === "radio").find((n) => JSON.stringify(n.children).includes(format.slice(0, 4)))!.props.onClick();
      await root.settle();
      await root.click("Kies map en exporteer");
      expect(errors()).toEqual([]);
      const out = files();
      expect(out.length).toBeGreaterThan(1);
      { if (process.env.QA_SHOW) console.log(summary(out).join("\n")); expect(leaks(out)).toEqual([]); };
    });
  }
});
