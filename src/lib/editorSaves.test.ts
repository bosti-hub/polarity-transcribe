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

  it("says that leaving is blocked, and leaves when the researcher gives up the changes", async () => {
    const saves = new EditorSaves(vi.fn());
    const blocked = vi.fn();
    const off = protectEditor(() => saves.flush(), undefined, blocked);
    try {
      saves.put("transcript", vi.fn().mockRejectedValue(new Error("disk full")));
      const [leave, close] = [vi.fn(), vi.fn()];
      afterEditorSave(leave);
      await vi.waitFor(() => expect(blocked).toHaveBeenCalledOnce());
      const event = { preventDefault: vi.fn() };
      await handleEditorClose(event, close);
      expect(event.preventDefault).toHaveBeenCalledOnce();
      expect(blocked).toHaveBeenCalledTimes(2);
      expect(leave).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
      saves.discard();
      blocked.mock.calls[0][0]();
      blocked.mock.calls[1][0]();
      expect(leave).toHaveBeenCalledOnce();
      expect(close).toHaveBeenCalledOnce();
      // Nothing left to save: leaving works again without asking.
      await handleEditorClose(event, close);
      expect(event.preventDefault).toHaveBeenCalledOnce();
    } finally {
      off();
    }
  });

  it("saves the text also when codes or quotes keep failing, and does not write codings before their codes", async () => {
    const failed = vi.fn();
    const saves = new EditorSaves(failed);
    const [text, extras] = [vi.fn().mockResolvedValue(undefined), vi.fn().mockResolvedValue(undefined)];
    saves.put("codes:s1", vi.fn().mockRejectedValue(new Error("Coding recovery pending")));
    saves.put("extras", extras);
    saves.put("transcript", text);
    expect(await saves.flush()).toBe(false);
    expect(text).toHaveBeenCalledOnce();
    expect(extras).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledExactlyOnceWith(new Error("Coding recovery pending"));
    expect(saves.dirty).toBe(true);
  });

  it("saves a memo still being typed when leaving with the keyboard or closing the window", async () => {
    const saves = new EditorSaves(vi.fn());
    const memo = vi.fn().mockResolvedValue(undefined);
    // Saved when the field loses the focus, as the memo fields do.
    vi.stubGlobal("document", { activeElement: { tagName: "TEXTAREA", blur: () => saves.put("extras", memo) } });
    const off = protectEditor(() => saves.flush());
    try {
      const leave = vi.fn();
      afterEditorSave(leave);
      await vi.waitFor(() => expect(leave).toHaveBeenCalledOnce());
      expect(memo).toHaveBeenCalledOnce();
      await handleEditorClose({ preventDefault: vi.fn() });
      expect(memo).toHaveBeenCalledTimes(2);
    } finally {
      off();
      vi.unstubAllGlobals();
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

  it("still saves the transcript when something else cannot be saved", async () => {
    const failed = vi.fn();
    const saves = new EditorSaves(failed);
    const transcript = vi.fn().mockResolvedValue(undefined);
    // Damaged or locked: fails every time, and was changed before the text.
    saves.put("extras", vi.fn().mockRejectedValue(new Error("extras.json: damaged")));
    saves.put("transcript", transcript);
    expect(await saves.flush()).toBe(false);
    expect(transcript).toHaveBeenCalledOnce();
    expect(failed).toHaveBeenCalledOnce();
    expect(saves.dirty).toBe(true);
    // Only what failed is tried again.
    expect(await saves.flush()).toBe(false);
    expect(transcript).toHaveBeenCalledOnce();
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
