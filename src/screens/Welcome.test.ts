import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Welcome } from "./Welcome";

vi.mock("@/lib/api", () => ({ api: {}, isTauri: false }));
vi.mock("@/lib/share", () => ({ addDemo: vi.fn() }));
const state = vi.hoisted(() => ({ settings: { uiLanguage: "nl" }, models: [] }));
vi.mock("@/lib/store", () => ({
  useApp: (select: (s: typeof state) => unknown) => select(state),
  activeModel: () => null,
}));

it.each([
  ["nl", "Oefenen", "Opname transcriberen", "Bestaande tekst coderen"],
  ["en", "Practise", "Transcribe a recording", "Code existing text"],
])("offers all three first-run choices without an installed model (%s)", (lang, ...choices) => {
  state.settings.uiLanguage = lang;
  const html = renderToStaticMarkup(createElement(Welcome));
  for (const choice of choices) expect(html).toContain(choice);
  expect(html).not.toContain("disabled=");
});
