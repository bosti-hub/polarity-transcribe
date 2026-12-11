import { describe, expect, it } from "vitest";
import {
  detectSpeakerBleed,
  isLikelyCameraMic,
  isLikelyHeadphones,
  isLikelySpeakers,
  onlineSetupAdvice,
  preferredNonBluetoothMic,
  soundMovedTo,
} from "./recordingDevice";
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

describe("online setup advice and live speaker bleed check", () => {
  const realtek: AudioDevice = { id: "rtk", name: "Speakers (Realtek(R) Audio)", isDefault: true, transport: "built_in" };
  const sonyCam: AudioDevice = { id: "cam", name: "Microphone (ILCE-7CM2)", isDefault: true, transport: "usb" };
  const fifine: AudioDevice = { id: "fif", name: "Microphone (fifine Microphone)", isDefault: false, transport: "usb" };
  const builtInMic: AudioDevice = { id: "mac", name: "MacBook Air Microphone", isDefault: false, transport: "built_in" };
  const btMic: AudioDevice = { id: "bt", name: "Nothing Ear (3a)", isDefault: true, transport: "bluetooth" };
  const usbHeadset: AudioDevice = { id: "hs", name: "Jabra Evolve2 65 Headset", isDefault: true, transport: "usb" };
  const cable: AudioDevice = { id: "vb", name: "CABLE Input (VB-Audio Virtual Cable)", isDefault: true, transport: "virtual" };

  it("classifies speakers, headphones and camera mics accurately", () => {
    expect(isLikelySpeakers(realtek)).toBe(true);
    expect(isLikelySpeakers(speakers)).toBe(true);
    expect(isLikelySpeakers(airpods)).toBe(false);
    expect(isLikelySpeakers(cable)).toBe(false);
    expect(isLikelyHeadphones(airpods)).toBe(true);
    expect(isLikelyHeadphones(usbHeadset)).toBe(true);
    expect(isLikelyHeadphones(realtek)).toBe(false);
    expect(isLikelyCameraMic(sonyCam)).toBe(true);
    expect(isLikelyCameraMic(fifine)).toBe(false);
  });

  it("gives speakers + camera advice on a desktop with Realtek speakers and Sony A7C2", () => {
    expect(onlineSetupAdvice(sonyCam, realtek)).toEqual({
      kind: "speakers_camera",
      outputName: realtek.name,
      micName: sonyCam.name,
    });
    expect(onlineSetupAdvice(fifine, realtek)).toEqual({
      kind: "speakers",
      outputName: realtek.name,
    });
    expect(onlineSetupAdvice(fifine, def(airpods))).toEqual({
      kind: "headphones_ok",
      outputName: airpods.name,
      micName: fifine.name,
    });
    expect(onlineSetupAdvice(btMic, def(airpods))).toEqual({ kind: "generic" });
  });

  it("picks built-in mic on a laptop and USB non-camera mic on a desktop as Bluetooth fallback", () => {
    expect(preferredNonBluetoothMic([btMic, fifine, builtInMic])?.id).toBe("mac");
    expect(preferredNonBluetoothMic([btMic, sonyCam, fifine])?.id).toBe("fif");
    expect(preferredNonBluetoothMic([btMic])).toBeNull();
  });

  it("detects steady speaker bleed during the test tone without tripping on a single spike", () => {
    // Sony A7C2 + desk speakers: steady ~0.07 mic level during 0.15 chime.
    expect(detectSpeakerBleed(0.15, [0.06, 0.08, 0.07, 0.07, 0.09, 0.06])).toBe(true);
    // Directional Fifine USB mic + desk speakers (measured live: median 0.014, ratio 0.094): safe.
    expect(detectSpeakerBleed(0.15, [0.011, 0.013, 0.014, 0.014, 0.016, 0.018])).toBe(false);
    // Headphones: ~0.002 mic level during 0.15 chime.
    expect(detectSpeakerBleed(0.15, [0.002, 0.004, 0.003, 0.002, 0.003])).toBe(false);
    // One accidental cough / desk bump during headphones test: median stays low -> no false alarm.
    expect(detectSpeakerBleed(0.15, [0.001, 0.002, 0.25, 0.002, 0.001, 0.002])).toBe(false);
  });
});
