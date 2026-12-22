import { expect, it, vi } from "vitest";
import { translate, type TFn } from "@/lib/i18n";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", async () => ({ api: {}, errorMessage: (await import("@/lib/errors")).errorMessage }));
vi.mock("@/lib/store", () => ({ useApp: { getState: () => ({ toast }) } }));

import { toastMerged } from "./MergeCodes";

const t: TFn = (key, params) => translate("en", key, params);

it("explains why a merge cannot be undone any more", async () => {
  toastMerged(t, 2, "Workload", () => Promise.reject("Codebook changed. Reopen the study and try again."));
  toast.mock.calls[0][2].run();
  await vi.waitFor(() => expect(toast).toHaveBeenCalledTimes(2));
  expect(toast.mock.calls[1]).toEqual([expect.stringMatching(/^The codes changed in the meantime/), "error"]);
});
