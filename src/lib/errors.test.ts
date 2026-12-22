import { afterEach, expect, it, vi } from "vitest";
import { errorMessage } from "./errors";

afterEach(() => vi.unstubAllGlobals());

it("explains a full disk in the app's language and keeps the exact words", () => {
  const raw = "could not write x: No space left on device (os error 28)";
  expect(errorMessage(new Error(raw))).toBe(`The disk is full. Free up space and try again. (${raw})`);
  vi.stubGlobal("document", { documentElement: { lang: "nl" } });
  expect(errorMessage(raw)).toBe(`De schijf is vol. Maak ruimte en probeer het opnieuw. (${raw})`);
  expect(errorMessage("Codebook changed. Reopen the study and try again.")).toMatch(/^De codes zijn intussen veranderd/);
  expect(errorMessage("something else (os error 128)")).toBe("something else (os error 128)");
});
