import "./setup";
import { createElement as h } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaks, summary, type Written } from "./fixture";
import { Root } from "./miniReact";
import { data, resetData, take, written } from "./apiMock";

vi.mock("@/components/ui", () => import("./fakeUi"));
vi.mock("@/lib/platform", async () => (await import("./apiMock")).platform);
vi.mock("@/lib/clipboard", async () => (await import("./apiMock")).clipboard);
vi.mock("@/lib/api", async () => (await import("./apiMock")).apiModule);
vi.mock("@/export/print", async (real) => ({ ...(await real<object>()), printHtml: async (html: string, title: string) => void written.push({ path: `${title}.pdf`, bytes: html }) }));

import { ExportDialog } from "@/editor/ExportDialog";
import { studyQuoteItems } from "@/screens/StudyTools";
import { mergeRules } from "@/lib/anonymize";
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
  // With subtitles also the copy of the video: its subtitles and its name are looked through too.
  localStorage.setItem("pt.exportEmbed", "1");
  useApp.setState({ toasts: [], studies: [data.study], info: { version: "1.0.1" } as never });
});
const dialog = async (tab: "transcript" | "quotes") => {
  const project = data.projects[0];
  const extras = data.extras("a");
  const rules = mergeRules(extras.anonymize, data.study.pseudonyms);
  const everyRule = mergeRules(data.projects.flatMap((p) => data.extras(p.id).anonymize), data.study.pseudonyms);
  const root = new Root(
    h(ExportDialog, {
      open: true, onOpenChange: () => {}, project, rules, getTranscript: () => data.transcript("a"), doubts: 0, tab, onTab: () => {},
      quotes: { name: () => "x", count: 1, hasPseudonyms: true, build: (pseudo) => studyQuoteItems([{ project, transcript: data.transcript("a"), extras }], data.study, pseudo, everyRule) },
    }),
  );
  await root.settle();
  return root;
};
describe("export of one interview", () => {
  for (const [format, clean] of ["Word (.docx)", "Platte tekst", "Markdown", "PDF", "MAXQDA", "NVivo", "CSV", "SRT", "WebVTT", "JSON"].flatMap((f) => [[f, false], [f, true]] as const)) {
    it(`${format}${clean ? ", clean" : ""}`, async () => {
      const root = await dialog("transcript");
      const cards = root.all((n) => n.props.role === "radio");
      const card = cards.find((n) => JSON.stringify(n.children).toLowerCase().includes(format.toLowerCase()));
      if (!card) throw new Error(cards.map((n) => JSON.stringify(n.children).replace(/.*children":\["/, "")).join("\n"));
      card.props.onClick();
      await root.settle();
      if (clean) root.all((n) => n.type === "switch" && String(n.props.label).startsWith("Leesversie"))[0]?.props.onChange(true);
      await root.settle();
      await root.click(format === "PDF" ? "Afdrukken…" : "Opslaan als…");
      // For subtitles: the save dialog's name, the file and the copy of the video.
      check(take(), /SRT|VTT/.test(format) ? 3 : 1);
    });
  }
  it("quotes", async () => {
    const root = await dialog("quotes");
    await root.click("Kies map en exporteer");
    check(take(), 2);
  });
});
