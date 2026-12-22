---
title: Recording an (online) interview
category: record
order: 40
summary: Record an online call (Teams, Zoom, Meet) on two separate tracks, or an interview in the same room through your microphone — locally and without a meeting bot.
keywords: online interview, offline interview, record, teams, zoom, meet, microphone, system audio, recording test, permission, bluetooth, crash recovery
related: record-new, record-two-mics, privacy-overview, ref-troubleshooting
---

With {ui:record.entry}, you record an interview directly on your own computer — an online call via Teams, Zoom or Meet on two separate tracks, or an in-person conversation in the same room through your microphone. No bot joins the meeting and nothing leaves your device.

## Steps

1. Click {ui:home.new} (or {ui:library.newInterview} inside a study), pick {ui:library.kindConversation} and click {ui:record.entry}.
2. Enter {ui:record.name} (and choose {ui:record.language} if you are outside a study).
3. Under {ui:record.modeLabel}, choose {ui:record.modeOnline} (two tracks: microphone and computer sound) or {ui:record.modeRoom} (microphone only).
4. Choose your microphone (set to **Automatic** by default, so the recording follows automatically if you plug in or unplug a headset). On macOS 14.6+ and Windows, computer sound from your active output (including Bluetooth hands-free) is captured automatically.
5. **Run the recording test.** Click {ui:record.testRun} under {ui:record.testTitle}. The app checks your microphone for 5 seconds (and in online mode then plays a soft 3-second tone to verify computer sound and check whether your speakers bleed into your microphone) and immediately discards the test audio.
6. Ask the participant for permission, then click {ui:record.start}. The first time, your operating system asks for microphone and (on macOS) system audio permission.
7. During the interview, keep an eye on the level meters. You can change microphones mid-recording via {ui:record.switchMic} without stopping. The app keeps your computer awake while recording.
8. When finished, click {ui:record.stop} (or {ui:record.discard} to delete it). The app opens {ui:setup.title}, ready to trim and transcribe.

::: beginner Why wear headphones and enable Do Not Disturb for online calls?
In {ui:record.modeOnline}, the app puts your microphone on the left track and the computer's sound on the right, so it knows who said what. Headphones stop the other person's voice from leaking into your microphone. Computer sound captures **all** other apps, including alerts — turn on Do Not Disturb first. In {ui:record.modeRoom} you do not need headphones; the app tells speakers apart by voice afterwards.
:::

::: beginner Bluetooth earphones
Bluetooth earphones work. If you also use their microphone, most of them switch to 'call' mode: the sound becomes mono and phone-like (8–16 kHz). The app warns about this and offers a one-click switch to your built-in laptop microphone. For the best quality, choose your laptop's microphone (here and in Teams or Zoom) and use the earphones for listening only.
:::

::: privacy Only copy and informed consent
Unlike imported files, a recording made in the app (`recording.m4a`) is the **only copy**. Deleting the interview deletes it permanently, and so does {ui:setup.replace} or {ui:setup.removeFile} in {ui:setup.title} (the app asks first). If your institution requires archiving recordings, export the audio (using {ui:export.withAudio}, or a study export with {ui:studyExport.originals}, which copies this recording as it is). Always ask informed consent first.
:::

::: expert Operating systems, automatic recovery and limits
- **macOS:** computer sound requires macOS 14.6 or newer (allow Screen & System Audio Recording and Microphone in System Settings > Privacy & Security). The app uses a global Core Audio process tap that captures all other apps and restarts cleanly if you switch between speakers and earphones. On older macOS versions, {ui:record.modeRoom} still works.
- **Windows:** the app captures both your default playback and default communications output via WASAPI endpoint loopback (including Bluetooth hands-free and automatic reconnect on output switches), while ignoring virtual microphone cables such as OBS/VB-Cable. Allow desktop apps microphone access in Windows Settings.
- **Device switches and crash recovery:** each track is written continuously in segments to `recordings`. If you plug in earphones mid-call, Bluetooth drops out or the sample rate changes, the app opens a new segment automatically (or falls back to the default microphone) and stitches everything together seamlessly on stop. After an unexpected exit, the app recovers the recording at next launch. If computer sound stayed completely silent, the app falls back to voice diarisation on your microphone.
- **Disk space and limits:** a two-track recording uses roughly 0.7 GB per hour of raw audio until finished; the app warns below 2 GB free. There is no pause button during recording. Multiple people on the remote side of an online call share one track and are not yet split by voice.
- **Full disk:** below 500 MB of free space the app warns you while recording. If the disk fills up, the recording goes on: about ten minutes of sound wait in memory and are written as soon as there is room. So free up space before you stop. If the recording cannot be processed after stopping, it is kept and the app tries again at the next start.
:::
