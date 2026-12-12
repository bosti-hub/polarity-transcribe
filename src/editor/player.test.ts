import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Player } from "./player";

class FakeAudio {
  src = "";
  crossOrigin: string | null = null;
  preload = "";
  preservesPitch = true;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  currentTime = 0;
  duration = 60;
  paused = true;
  readyState = 0;
  private listeners = new Map<string, Set<() => void>>();

  addEventListener(type: string, fn: () => void, opts?: { once?: boolean }) {
    const wrapped = opts?.once
      ? () => {
          this.listeners.get(type)?.delete(wrapped);
          fn();
        }
      : fn;
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(wrapped);
  }

  emit(type: string) {
    if (type === "loadedmetadata") this.readyState = 1;
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn();
  }

  play() {
    this.paused = false;
    this.emit("play");
    return Promise.resolve();
  }

  pause() {
    this.paused = true;
    this.emit("pause");
  }

  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }

  load() {}
}

class FakeNode {
  gain = { value: 1 };
  frequency = { value: 0 };
  Q = { value: 0 };
  type = "";
  threshold = { value: 0 };
  knee = { value: 0 };
  ratio = { value: 0 };
  attack = { value: 0 };
  release = { value: 0 };
  channelCount = 2;
  channelCountMode = "max";
  connect(dest: FakeNode) {
    return dest;
  }
}

class FakeAudioContext {
  state: AudioContextState = "running";
  destination = new FakeNode();
  closed = false;
  createMediaElementSource() {
    return new FakeNode();
  }
  createChannelSplitter() {
    return new FakeNode();
  }
  createGain() {
    return new FakeNode();
  }
  createBiquadFilter() {
    return new FakeNode();
  }
  createDynamicsCompressor() {
    return new FakeNode();
  }
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  suspend() {
    this.state = "suspended";
    return Promise.resolve();
  }
  close() {
    this.closed = true;
    this.state = "closed";
    return Promise.resolve();
  }
}

describe("Player audio modes", () => {
  const created: FakeAudio[] = [];

  beforeEach(() => {
    created.length = 0;
    vi.stubGlobal(
      "Audio",
      class extends FakeAudio {
        constructor() {
          super();
          created.push(this);
        }
      },
    );
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults to filtered when raw playback exists and switches seamlessly while preserving time, rate and play state", async () => {
    const p = new Player("asset://playback.m4a", true, "asset://playback_raw.m4a");
    expect(p.snapshot.mode).toBe("filtered");
    expect(p.snapshot.clarity).toBe(false);
    expect(p.audio.src).toBe("asset://playback.m4a");

    (p.audio as unknown as FakeAudio).emit("loadedmetadata");
    p.setRate(1.25);
    p.seek(11.4, true);
    await Promise.resolve();
    expect(p.snapshot.playing).toBe(true);

    // Switch to unfiltered original while playing: swaps to rawUrl and keeps position + play state + rate.
    p.setMode("original");
    expect(p.snapshot.mode).toBe("original");
    expect(p.snapshot.clarity).toBe(false);
    expect(p.audio.src).toBe("asset://playback_raw.m4a");
    expect(p.audio.playbackRate).toBe(1.25);

    (p.audio as unknown as FakeAudio).emit("loadedmetadata");
    await Promise.resolve();
    expect(p.audio.currentTime).toBeCloseTo(11.4);
    expect(p.snapshot.playing).toBe(true);

    // Rapid switch back to filtered, then straight to clarity before metadata finishes:
    // position and playing state must not reset to 0 / paused.
    p.setMode("filtered");
    expect(p.audio.src).toBe("asset://playback.m4a");
    p.setMode("clarity");
    expect(p.snapshot.mode).toBe("clarity");
    expect(p.snapshot.clarity).toBe(true);
    expect(p.audio.src).toBe("asset://playback.m4a");

    (p.audio as unknown as FakeAudio).emit("loadedmetadata");
    await Promise.resolve();
    expect(p.audio.currentTime).toBeCloseTo(11.4);
    expect(p.snapshot.playing).toBe(true);

    p.destroy();
  });

  it("stays original/clarity-only when no raw playback file exists", () => {
    const p = new Player("asset://playback.m4a", false, null);
    expect(p.snapshot.mode).toBe("original");
    p.setMode("filtered");
    expect(p.snapshot.mode).toBe("original");
    p.setClarity(true);
    expect(p.snapshot.mode).toBe("clarity");
    expect(p.snapshot.clarity).toBe(true);
    p.setClarity(false);
    expect(p.snapshot.mode).toBe("original");
    expect(p.snapshot.clarity).toBe(false);
    p.destroy();
  });
});
