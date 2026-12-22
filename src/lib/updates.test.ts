import { beforeEach, expect, it, vi } from "vitest";
import { useUpdates } from "./updates";

const calls = vi.hoisted(() => [] as string[]);
/** What happens in the app while the update downloads. */
const during = vi.hoisted(() => ({ run: () => {} }));
vi.mock("./api", () => ({ isTauri: true }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: async () => void calls.push("relaunch") }));
vi.mock("@tauri-apps/plugin-updater", () => {
  const download = async () => {
    calls.push("download");
    during.run();
  };
  const install = async () => void calls.push("install");
  return {
    check: async () => ({
      version: "1.0.1",
      download,
      install,
      downloadAndInstall: async () => {
        await download();
        await install();
      },
    }),
  };
});

beforeEach(async () => {
  calls.length = 0;
  during.run = () => {};
  await useUpdates.getState().check();
});

it("installs and restarts when nothing is going on", async () => {
  await useUpdates.getState().install(() => true);
  expect(calls).toEqual(["download", "install", "relaunch"]);
});

/** Installing closes the app: a recording started while the update downloaded was cut off. */
it("does not close the app under something started during the download", async () => {
  let free = true;
  during.run = () => {
    free = false;
  };
  await useUpdates.getState().install(() => free);
  expect(calls).toEqual(["download"]);
  // "Update now" is back, and installs what was downloaded.
  expect(useUpdates.getState().phase).toBe("available");
  free = true;
  await useUpdates.getState().install(() => free);
  expect(calls).toEqual(["download", "install", "relaunch"]);
});
