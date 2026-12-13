import { expect, it, vi } from "vitest";
import type { Project, Study } from "./types";
import { addDemo, exportShare } from "./share";
import { translate } from "./i18n";

const mocks = vi.hoisted(() => ({ ask: vi.fn(), pick: vi.fn(), archive: vi.fn(), demo: vi.fn(), refresh: vi.fn(), show: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ ask: mocks.ask }));
vi.mock("./platform", () => ({ pickSavePath: mocks.pick }));
vi.mock("./api", () => ({ isTauri: true, errorMessage: String, api: { exportArchive: mocks.archive, addDemo: mocks.demo } }));
vi.mock("./store", () => ({ useApp: { getState: () => ({ toast: vi.fn(), dismissToast: vi.fn(), refreshStudies: mocks.refresh, showLibrary: mocks.show, bumpLibrary: vi.fn() }) } }));

it.each(["nl", "en"] as const)("requires confirmation before sharing a project or study (%s)", async (lang) => {
  const t = (key: Parameters<typeof translate>[1]) => translate(lang, key);
  for (const what of [{ project: { id: "p", name: "test" } as Project }, { study: { id: "s", name: "test" } as Study, inStudy: 1 }]) {
    vi.clearAllMocks();
    mocks.ask.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    mocks.pick.mockResolvedValue("copy.zip");
    mocks.archive.mockResolvedValue(1);
    await exportShare(t, what);
    expect(mocks.ask.mock.calls[0][0]).toContain(t("export.zipPrivacy"));
    expect(mocks.ask.mock.calls[0][0]).toContain(t("export.zipExcluded"));
    expect(mocks.pick).not.toHaveBeenCalled();
    expect(mocks.archive).not.toHaveBeenCalled();
    await exportShare(t, what);
    expect(mocks.archive).toHaveBeenCalledOnce();
  }
});

it("opens the bundled example only once it is available in the library", async () => {
  const t = (key: Parameters<typeof translate>[1]) => translate("nl", key);
  mocks.demo.mockResolvedValue("example");
  mocks.refresh.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "example" }]);
  expect(await addDemo(t)).toBe(false);
  expect(mocks.show).not.toHaveBeenCalled();
  expect(await addDemo(t)).toBe(true);
  expect(mocks.show).toHaveBeenCalledWith("example");
});

it("keeps the first-run choices available if the demo cannot be imported", async () => {
  vi.clearAllMocks();
  mocks.demo.mockRejectedValueOnce(new Error("missing archive"));
  expect(await addDemo((key) => translate("en", key))).toBe(false);
  expect(mocks.show).not.toHaveBeenCalled();
});
