import { describe, expect, it } from "vitest";
import { soundMovedTo } from "./recordingDevice";
import type { AudioDevice, RecordingTrackStatus } from "./types";

const speakers: AudioDevice = { id: "spk", name: "MacBook Pro Speakers", isDefault: false, transport: "built_in" };
const airpods: AudioDevice = { id: "air", name: "AirPods", isDefault: false, transport: "bluetooth" };
const monitor: AudioDevice = { id: "mon", name: "Monitor", isDefault: false, transport: "other" };
const def = (d: AudioDevice) => ({ ...d, isDefault: true });
const track = (deviceId: string, defaultAtStart: string | null): RecordingTrackStatus => ({
  track: "system",
  level: 0,
  seconds: 0,
  problem: null,
  deviceId,
  device: deviceId,
  defaultAtStart,
  transport: "built_in",
  rate: 48000,
  lastSwitch: null,
});

describe("sound moved to another device while recording", () => {
  it("is quiet while the recorded device is still the default", () => {
    expect(soundMovedTo(track("spk", "spk"), [def(speakers), airpods])).toBeNull();
  });

  it("sees a headset that became the default halfway through", () => {
    expect(soundMovedTo(track("spk", "spk"), [speakers, def(airpods)])?.name).toBe("AirPods");
  });

  it("leaves a device chosen on purpose next to an unchanged default alone", () => {
    expect(soundMovedTo(track("air", "spk"), [def(speakers), airpods])).toBeNull();
  });

  it("sees the chosen device go away, the sound falling back to the default", () => {
    expect(soundMovedTo(track("air", "spk"), [def(speakers)])?.name).toBe("MacBook Pro Speakers");
  });

  it("sees the default change to a third device", () => {
    expect(soundMovedTo(track("air", "spk"), [speakers, airpods, def(monitor)])?.name).toBe("Monitor");
  });

  it("is quiet when the default comes back to the recorded device", () => {
    expect(soundMovedTo(track("air", "spk"), [speakers, def(airpods)])).toBeNull();
  });

  it("says nothing without a default or without knowing the recorded device", () => {
    expect(soundMovedTo(track("spk", "spk"), [speakers, airpods])).toBeNull();
    expect(soundMovedTo(track("", "spk"), [def(airpods)])).toBeNull();
  });
});
