// Helpers for the Record screen:
// 1. Detecting when the OS default output moved away from a pinned output mid-recording.
// 2. Classifying the current mic + output combination so the setup screen gives tailored advice
//    (e.g. speakers + camera mic vs. headphones + desktop/laptop mic, and the best non-Bluetooth
//    fallback mic on both laptops and desktops).
// 3. Judging microphone level and speaker-to-mic bleed during the 3-second recording test.

import type { AudioDevice, RecordingTrackStatus } from "./types";

/**
 * The device the sound now goes to, when that is not the device the track records; null while
 * all is well. The sound has gone elsewhere when the system's default output is another device
 * than the recorded one, and either the default changed since the recording started or the
 * recorded device is gone. A device chosen on purpose next to an unchanged default (earbuds
 * while the laptop's speakers stay the default) is not a change.
 */
export function soundMovedTo(track: RecordingTrackStatus, outputs: AudioDevice[]): AudioDevice | null {
  const now = outputs.find((d) => d.isDefault);
  if (!now || !track.deviceId || now.id === track.deviceId) return null;
  const defaultChanged = track.defaultAtStart !== null && now.id !== track.defaultAtStart;
  const recordedGone = !outputs.some((d) => d.id === track.deviceId);
  return defaultChanged || recordedGone ? now : null;
}

const HEADPHONE_NAME =
  /\b(headphone|headphones|headset|earphone|earphones|earbud|earbuds|airpods?|oortje|oortjes|koptelefoon|hoofdtelefoon|buds|jabra|plantronics|poly|sennheiser|wh-?1000|wf-?1000|nothing ear|beats|hyperx|arctis|kraken|cloud\s?(ii|iii|alpha)|qc\s?\d{2}|quietcomfort|sony\s?xm)\b/i;
const SPEAKER_NAME = /\b(speaker|speakers|luidspreker|luidsprekers|monitor|display|hdmi|tv|soundbar|realtek|macbook|imac)\b/i;
const CAMERA_MIC_NAME =
  /\b(webcam|camera|ilce-?\w+|zv-?[e1]\w*|fx30?|eos\s?\w+|lumix|brio|c920|c922|c930|streamcam|facecam|insta360|obsbot|elgato cam|hd pro webcam)\b/i;

/** Whether an output device is very likely personal headphones, earbuds or a headset. */
export function isLikelyHeadphones(device: AudioDevice): boolean {
  if (device.transport === "bluetooth") return !/\b(speaker|soundbar|boom|jbl\s?(flip|charge|pulse|go|xtreme|partybox)|sonos|homepod|bose\s?soundlink)\b/i.test(device.name);
  if (SPEAKER_NAME.test(device.name) && !HEADPHONE_NAME.test(device.name)) return false;
  return HEADPHONE_NAME.test(device.name);
}

/** Whether an output device is very likely open speakers (laptop, desktop or monitor speakers). */
export function isLikelySpeakers(device: AudioDevice): boolean {
  if (device.transport === "virtual" || isLikelyHeadphones(device)) return false;
  return device.transport === "built_in" || SPEAKER_NAME.test(device.name);
}

/** Whether a microphone looks like a webcam or mirrorless/USB camera mic (often high latency and open room pickup). */
export function isLikelyCameraMic(device: AudioDevice): boolean {
  return CAMERA_MIC_NAME.test(device.name);
}

/**
 * Best non-Bluetooth microphone to offer as a one-click alternative when a Bluetooth microphone
 * is chosen: built-in laptop mic first, otherwise a wired/USB microphone (for desktop PCs).
 */
export function preferredNonBluetoothMic(mics: AudioDevice[]): AudioDevice | null {
  const builtIn = mics.find((d) => d.transport === "built_in");
  if (builtIn) return builtIn;
  const usbNonCam = mics.find((d) => d.transport === "usb" && !isLikelyCameraMic(d));
  if (usbNonCam) return usbNonCam;
  return mics.find((d) => d.transport === "usb" || d.transport === "other") ?? null;
}

export type SetupAdvice =
  | { kind: "speakers_camera"; outputName: string; micName: string }
  | { kind: "speakers"; outputName: string }
  | { kind: "headphones_ok"; outputName: string; micName: string }
  | { kind: "generic" };

/** Tailors the online-mode setup tip to the user's currently active output and microphone. */
export function onlineSetupAdvice(mic: AudioDevice | null, defaultOutput: AudioDevice | null): SetupAdvice {
  if (defaultOutput && isLikelySpeakers(defaultOutput)) {
    if (mic && isLikelyCameraMic(mic)) {
      return { kind: "speakers_camera", outputName: defaultOutput.name, micName: mic.name };
    }
    return { kind: "speakers", outputName: defaultOutput.name };
  }
  if (defaultOutput && isLikelyHeadphones(defaultOutput) && mic && mic.transport !== "bluetooth") {
    return { kind: "headphones_ok", outputName: defaultOutput.name, micName: mic.name };
  }
  return { kind: "generic" };
}

/**
 * Judges whether the 3-second test tone leaked strongly from open speakers into the microphone.
 * Uses the median (not max) of mic levels sampled during the tone so a single cough or click does
 * not cause a false alarm, while steady speaker-to-mic bleed (within ~15 dB of the chime, safely
 * above directional USB mics like Fifine at ~0.09 ratio) triggers a warning.
 */
export function detectSpeakerBleed(peakSystem: number, micLevelsDuringTone: number[]): boolean {
  if (peakSystem < 0.01 || micLevelsDuringTone.length < 3) return false;
  const sorted = [...micLevelsDuringTone].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return median >= 0.025 && median / peakSystem >= 0.18;
}
