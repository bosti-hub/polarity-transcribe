import "./setup";
import { createElement as h } from "react";
import { expect, it, vi } from "vitest";
import { leaks, NAMES, summary } from "./fixture";
import { Root } from "./miniReact";
import { data, take } from "./apiMock";

vi.mock("@/components/ui", () => import("./fakeUi"));
vi.mock("@/lib/platform", async () => (await import("./apiMock")).platform);
vi.mock("@/lib/clipboard", async () => (await import("./apiMock")).clipboard);
vi.mock("@/lib/api", async () => (await import("./apiMock")).apiModule);
import { StudyCodes } from "@/screens/StudyCoding";
import { useApp } from "@/lib/store";

/** An interview whose extras.json is damaged: its pseudonym rules cannot be read. */
it("does not export the codebook as pseudonymised without the rules of an interview that cannot be read", async () => {
  useApp.setState({ studies: [data.study], info: { version: "1.0.1" } as never });
  // Only the damaged interview's name, so nothing else can be what leaks.
  data.study.name = "Studie";
  data.study.codes!.forEach((c, i) => Object.assign(c, { name: `Zorg ${i} voor ${NAMES.c}`, description: "", memo: "" }));
  data.projects = data.projects.filter((p) => p.id !== "d");
  const before = data.extras;
  data.extras = (id) => {
    if (id === "c") throw new Error("extras.json: EOF while parsing");
    return before(id);
  };
  const root = new Root(h(StudyCodes, { study: data.study, projects: data.projects, onImport: () => {}, section: "codebook" }));
  await root.settle();
  await root.click("Codeboek exporteren…").then(() => root.click("Markdown (.md)")).then(() => root.click("Exporteren")).catch(() => {});
  const out = take();
  if (process.env.QA_SHOW) console.log(`${out.length} file(s)\n${summary(out).join("\n")}`);
  expect(leaks(out)).toEqual([]);
});

it("shows the rest of the study, says why nothing is saved, and saves without pseudonyms when asked", async () => {
  useApp.setState({ toasts: [] });
  const root = new Root(h(StudyCodes, { study: data.study, projects: data.projects, onImport: () => {}, section: "analysis" }));
  await root.settle();
  expect(root.text()).toContain("[naam 6B]");
  await root.click("Fragmenten (CSV)…");
  expect(take()).toEqual([]);
  expect(useApp.getState().toasts.map((t) => t.message).join()).toContain("vervangingsregels");
  root.all((n) => n.type === "switch")[0].props.onChange(false);
  await root.settle();
  await root.click("Fragmenten (CSV)…");
  expect(take()).toHaveLength(2);
});
