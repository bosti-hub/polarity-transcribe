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

it("says what to do when the file being replaced is open in Word (Windows)", async () => {
  vi.resetModules();
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" });
  const { errorMessage } = await import("./errors");
  expect(errorMessage("could not replace C:\\a\\R01.docx: Access is denied. (os error 5)")).toMatch(/^This file cannot be replaced\. Is it still open/);
  expect(errorMessage("could not write C:\\a\\R01.tmp: Access is denied. (os error 5)")).toMatch(/^No access to this file/);
});
