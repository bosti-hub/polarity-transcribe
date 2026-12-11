import { describe, expect, it } from "vitest";
import { altArrowAction, comboLabel, digitKey, isTypingKey, keyCombo, keyName, shortcutLabel } from "./keys";

const ev = (code: string, mods: Partial<Record<"ctrlKey" | "metaKey" | "altKey" | "shiftKey", boolean>> = {}) => ({
  ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, key: "", code, ...mods,
});

describe("keys", () => {
  it("records modifiers and the physical key", () => {
    expect(keyCombo(ev("F9"))).toBe("F9");
    expect(keyCombo(ev("KeyB", { ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Shift+KeyB");
    expect(keyCombo(ev("MediaPlayPause"))).toBe("MediaPlayPause");
  });

  it("refuses keys that are needed for typing, unless combined with Ctrl or Alt", () => {
    for (const combo of ["KeyA", "Shift+KeyA", "Digit1", "Space", "Enter", "Backspace", "ArrowLeft", "Comma"]) expect(isTypingKey(combo)).toBe(true);
    for (const combo of ["F9", "Ctrl+KeyB", "Alt+Space", "MediaPlayPause", "Pause", "ScrollLock"]) expect(isTypingKey(combo)).toBe(false);
  });

  it("shows readable labels", () => {
    expect(comboLabel("Ctrl+Shift+KeyB", false)).toBe("Ctrl+Shift+B");
    expect(comboLabel("MediaPlayPause", false)).toBe("Play/Pause");
    expect(comboLabel("Alt+ArrowLeft", false)).toBe("Alt+Left");
  });

  it("uses Mac symbols in the standard modifier order on a Mac", () => {
    expect(comboLabel("Ctrl+Shift+KeyB", true)).toBe("⌃⇧B");
    expect(comboLabel("Alt+ArrowLeft", true)).toBe("⌥Left");
    expect(shortcutLabel("Alt+←", true)).toBe("⌥←");
    expect(shortcutLabel("⌘+Shift+Enter", true)).toBe("⇧⌘↩");
    expect(shortcutLabel("Esc / ⏯", true)).toBe("Esc / ⏯");
    expect(shortcutLabel("Alt+←", false)).toBe("Alt+←");
    expect(keyName("Alt", true)).toBe("⌥");
    expect(keyName("Alt", false)).toBe("Alt");
  });

  it("reads Ctrl+1 … Ctrl+9 by the key's place, so they also work on AZERTY", () => {
    // On AZERTY the digit row types & é " ' ( - è _ ç without Shift.
    expect(digitKey({ code: "Digit1", key: "&" })).toBe(1);
    expect(digitKey({ code: "Digit9", key: "ç" })).toBe(9);
    expect(digitKey({ code: "Digit3", key: "3" })).toBe(3);
    expect(digitKey({ code: "Numpad4", key: "4" })).toBe(4);
    // The numpad without Num Lock is End, arrows, …; 0 and letters are no tag keys.
    expect(digitKey({ code: "Numpad1", key: "End" })).toBe(0);
    expect(digitKey({ code: "Digit0", key: "à" })).toBe(0);
    expect(digitKey({ code: "KeyA", key: "a" })).toBe(0);
  });

  it("leaves ⌥ arrows that move or select text to the transcript on a Mac", () => {
    const alt = (key: string, shiftKey = false) => ({ key, altKey: true, shiftKey, ctrlKey: false, metaKey: false });
    // Windows: Alt+arrows are playback keys, also in the text.
    expect(["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"].map((k) => altArrowAction(alt(k), true, false))).toEqual(["back", "forward", "slower", "faster"]);
    // Mac, cursor outside the text: the same.
    expect(["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"].map((k) => altArrowAction(alt(k), false, true))).toEqual(["back", "forward", "slower", "faster"]);
    // Mac, cursor in the text: ⌥↑/⌥↓ go to the start or end of the paragraph.
    expect(["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"].map((k) => altArrowAction(alt(k), true, true))).toEqual(["back", "forward", null, null]);
    // ⇧⌥ arrows select by word or paragraph.
    expect(altArrowAction(alt("ArrowLeft", true), true, true)).toBeNull();
    expect(altArrowAction(alt("ArrowLeft", true), true, false)).toBeNull();
    expect(altArrowAction({ ...alt("ArrowLeft"), altKey: false }, true, false)).toBeNull();
  });
});
