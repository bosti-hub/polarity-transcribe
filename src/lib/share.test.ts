import { expect, it, vi } from "vitest";
import type { Project, Study } from "./types";
import { exportShare } from "./share";
import { translate } from "./i18n";

const mocks = vi.hoisted(() => ({ ask: vi.fn(), pick: vi.fn(), archive: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ ask: mocks.ask }));
vi.mock("./platform", () => ({ pickSavePath: mocks.pick }));
vi.mock("./api", () => ({ isTauri: true, api: { exportArchive: mocks.archive } }));
vi.mock("./store", () => ({ useApp: { getState: () => ({ toast: vi.fn(), dismissToast: vi.fn() }) } }));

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
