import { describe, expect, it, vi } from "vitest";
import { afterEditorSave, EditorSaves, handleEditorClose, protectEditor } from "./editorSaves";

describe("editor saves", () => {
  it.each(["transcript", "rules", "extras"])("blocks navigation and retains %s after failure", async (key) => {
    const failed = vi.fn();
    const saves = new EditorSaves(failed);
    const write = vi.fn().mockRejectedValueOnce(new Error("disk full")).mockResolvedValue(undefined);
    const leave = vi.fn();
    const off = protectEditor(() => saves.flush());
    try {
      saves.put(key, write);
      const event = { preventDefault: vi.fn() };
      afterEditorSave(leave);
      await handleEditorClose(event);
      expect(event.preventDefault).toHaveBeenCalledOnce();
      expect(leave).not.toHaveBeenCalled();
      expect(failed).toHaveBeenCalledTimes(1);
      expect(saves.dirty).toBe(true);
      afterEditorSave(leave);
      await handleEditorClose(event);
      expect(event.preventDefault).toHaveBeenCalledOnce();
      expect(leave).toHaveBeenCalledOnce();
      expect(write).toHaveBeenCalledTimes(2);
      expect(saves.dirty).toBe(false);
    } finally {
      off();
    }
  });

  it("drains edits made during a write and keeps the latest rules on retry", async () => {
    const saves = new EditorSaves(vi.fn());
    const events: string[] = [];
    let release!: () => void;
    saves.put("rules", () => new Promise<void>((resolve) => { release = resolve; events.push("first"); }));
    const done = saves.flush();
    await Promise.resolve();
    saves.put("rules", async () => events.push("obsolete"));
    saves.put("rules", async () => events.push("latest"));
    saves.put("extras", async () => events.push("extras"));
    expect(saves.flush()).toBe(done);
    expect(events).toEqual(["first"]);
    release();
    expect(await done).toBe(true);
    expect(events).toEqual(["first", "latest", "extras"]);
  });

  it("retries the latest version when a pending write fails", async () => {
    const saves = new EditorSaves(vi.fn());
    const latest = vi.fn().mockResolvedValue(undefined);
    saves.put("rules", async () => { saves.put("rules", latest); throw new Error("failed"); });
    expect(await saves.flush()).toBe(false);
    expect(await saves.flush()).toBe(true);
    expect(latest).toHaveBeenCalledOnce();
  });
});
