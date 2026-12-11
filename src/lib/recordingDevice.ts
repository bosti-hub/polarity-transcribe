// While recording: has the computer's sound gone to another device than the one the app
// records? That happens when a headset is connected (or taken off) halfway through an
// interview: the system makes it the default, Teams and Zoom usually follow, and the device the
// app records falls silent. The app cannot follow (a track records one device), so it says so.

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
