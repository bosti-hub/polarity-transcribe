---
title: Recording an online interview
category: record
order: 40
summary: Record a Teams, Zoom or Meet call locally on two separate tracks (microphone and computer sound), without a meeting bot.
keywords: online interview, record, teams, zoom, meet, microphone, system audio, recording test, permission, crash recovery
related: record-new, record-two-mics, privacy-overview, ref-troubleshooting
---

With {ui:record.entry}, you record a Teams, Zoom, Meet or other call directly on your own computer. No bot joins the meeting and nothing leaves your device.

## Steps

1. Click {ui:home.new} (or {ui:library.newInterview} inside a study), pick {ui:library.kindConversation} and click {ui:record.entry}.
2. Enter {ui:record.name} (and choose {ui:record.language} if you are outside a study).
3. Under {ui:record.you}, choose your microphone. Under {ui:record.them}, keep {ui:record.system} turned on and select the device you hear the call on under {ui:record.output}, also when that is your earphones. **Without this switch the other person is not in the recording**: with earphones or headphones on, your microphone hears only you. A headset or earphones you plug in while this screen is open show up in the lists within a few seconds.
4. **Run the recording test.** Put on earphones or headphones and click {ui:record.testRun} under {ui:record.testTitle}. The app records 5 seconds of your microphone, plays a soft 3-second tone through the output device, checks both tracks and immediately discards the test audio. Run the test again if you choose another device.
5. Ask the participant for permission, then click {ui:record.start}. The first time, your operating system asks for microphone and (on macOS) system audio permission.
6. During the call, keep an eye on the level meters for {ui:record.you} and {ui:record.them}. If your microphone stays silent (over 5 seconds) or no computer sound arrives (over 20 seconds), a warning appears. If the call's sound suddenly goes to another device, for instance because you connect earphones halfway through, the app says so too (see below).
7. When finished, click {ui:record.stop} (or {ui:record.discard} to delete it). The app merges both tracks into one stereo recording and opens {ui:setup.title}, ready to trim and transcribe.

::: beginner Why wear headphones and enable Do Not Disturb?
The app puts your microphone on the left track and the computer's sound on the right, so it knows who said what. Headphones stop the other person's voice from leaking into your microphone. {ui:record.system} captures **everything** played on that output, including alerts — turn on Do Not Disturb first.
:::

::: beginner Bluetooth earphones
Bluetooth earphones work, also as a microphone. If you also use their microphone, most of them switch to 'call' mode: the sound becomes mono and phone-like, which can make the transcript a little worse. Better: choose your laptop's microphone (or a separate microphone) here and in Teams or Zoom, and let the earphones only play the sound. Then pick the earphones under {ui:record.output}. If the earphones switch between 'call' mode and normal playback during the recording, for instance because Teams opens or closes their microphone, the app simply keeps recording.

**Connect them before you start.** The app records the whole call from the devices you choose at the start. If you connect earphones halfway through, your computer usually sends the sound to them, and Teams or Zoom often follow. The device the app records then falls silent, and the other person is no longer recorded. The app notices and warns you. Then switch the sound back to the device the app records (in Teams or Zoom, or in your computer's sound menu), or stop and start a new recording.
:::

::: privacy Only copy and informed consent
Unlike imported files, an online interview recording (`recording.m4a`) is the **only copy**. Deleting the interview deletes it permanently, and so does {ui:setup.replace} or {ui:setup.removeFile} in {ui:setup.title} (the app asks first). If your institution requires archiving recordings, export the audio (using {ui:export.withAudio}, or a study export with {ui:studyExport.originals}, which copies this recording as it is). Always ask informed consent first.
:::

::: expert Operating systems, crash recovery and limits
- **macOS:** computer sound requires macOS 14.6 or newer (allow Screen & System Audio Recording and Microphone in System Settings > Privacy & Security). Older versions record only the microphone.
- **Windows:** uses WASAPI loopback; allow desktop apps microphone access in Windows Settings. Windows system-audio capture has limited field testing — always run {ui:record.testRun} first.
- **Crash recovery:** both tracks are written continuously to `recordings`; after an unexpected exit, the app recovers the recording into an interview on next launch.
- **Apps that reroute the sound** (such as eqMac or an equaliser) put a device of their own between Teams and your earphones. Then always do {ui:record.testRun} first.
- **Limits:** there is no pause button during recording. Multiple people on the remote side share one track and are not yet split by voice.
:::
