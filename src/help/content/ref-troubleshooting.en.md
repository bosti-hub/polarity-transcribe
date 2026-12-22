---
title: Troubleshooting
category: reference
order: 30
summary: Solutions to common problems with installation, recording, speech models, speed and importing.
keywords: troubleshooting, problem, error, smartscreen, gatekeeper, mac, windows, no sound, microphone, permission, download model, slow, uncertain words, import, system information
related: start-model, record-online, check-doubts, ref-settings
---

Stuck on something? Below are the most common problems and how to fix them. When yours is not among them, an AI assistant with this manual can help you think it through ([[assistant-guide]]).

## Installation warning (Windows and Mac)

- **Windows (SmartScreen):** the installer from GitHub is not signed with a paid certificate, so Windows warns the first time. When *Windows protected your PC* appears, click **More info** and then **Run anyway**. You do not need administrator rights.
- **Mac:** from version 1.0 the app is signed and checked by Apple (notarised): drag it to **Applications** and open it as usual. With an older version, macOS may say the app cannot be checked or is damaged. Then open **System Settings > Privacy & Security**, scroll down and click **Open Anyway**; on macOS 13 or 14 you can also right-click the app > **Open**.
- **After the update to 1.0 on a Mac**, macOS asks once more for permission to use the microphone and system audio, because the app's signature changed.

## No sound or silent track when recording online

Run {ui:record.testRun} on the recording screen before every interview (see [[record-online]]).

- **Microphone stays silent:** check that the right microphone is selected and not muted, and grant permission. On a Mac: **System Settings > Privacy & Security > Microphone**. On Windows: **Settings > Privacy & security > Microphone** (allow desktop apps).
- **No computer sound:** check that system volume is up and that the other person is audible on your active speakers or headphones (on Windows 10/11 and macOS 14.6+ the app captures the computer's active sound output automatically; there is no device to choose). On a Mac you need **macOS 14.6 or newer** and permission under **System Settings > Privacy & Security > Screen & System Audio Recording**. Always wear headphones or earphones so your microphone does not pick up the other person.

## Speech model missing or download failed

Open {ui:common.settings} > {ui:settings.transcription} > {ui:models.title}.

- Resume an interrupted or failed download with {ui:models.resume} or {ui:common.retry}.
- Speaker separation not working on a single recording? Check whether the 27 MB voice model is missing and click {ui:models.extrasDownload}.
- **No internet or blocked by a firewall?** Download the two model files on another computer (`ggml-large-v3-turbo-q8_0.bin` from Hugging Face and `wespeaker_en_voxceleb_resnet34_LM.onnx` from GitHub), copy them over (for example on a USB stick) and import each file with {ui:models.importFile} (see [[start-model]]).

## Transcription is slow or will not start

- **Old processor or Intel Mac:** on Windows, speech recognition requires a 64-bit processor with AVX2 (roughly 2013 or newer); otherwise the start screen shows a warning and transcribing is not possible on that computer. Intel Macs are not supported (Apple Silicon M1 or newer is required).
- **Slow on a laptop:** without a dedicated graphics card, transcribing can take roughly the length of the recording. The computer stays awake, and you can interrupt and resume later.
- **Speeding up:** in {ui:common.settings} > {ui:settings.transcription}, check whether {ui:settings.useGpu} is enabled (or turn it off if a graphics card causes crashes). You can also enable {ui:settings.fastMode} (about 30% faster, slightly less accurate) or switch to the {ui:models.light} model (about three times faster, with noticeably more mistakes in Dutch).

## Yellow uncertain words everywhere or many errors

- **Recording quality:** background noise, echo, distance from the microphone or clipping cause most errors. The app warns you during setup if a recording is heavily clipped.
- **Check the language:** the app checks the spoken language automatically at the start; the {ui:editor.info} panel shows whether it switched languages.
- **Names and jargon:** add recurring names and terms to {ui:setup.glossary} or {ui:settings.wordList} before transcribing.
- **Sensitivity:** in {ui:common.settings} > {ui:settings.transcription}, adjust {ui:settings.doubtThreshold} to highlight fewer or more words (see [[check-doubts]]).

## Saving fails or the app does not open

- **{ui:unsaved.title}:** usually the disk is full. Free up space and click {ui:common.retry}. If that does not work, keep a copy in another place, such as a USB stick, with {ui:unsaved.export}. {ui:unsaved.discard} only loses your last changes.
- **Message about your codes at startup:** a change to your codes was interrupted last time and the app cannot roll it back. Your recordings and transcripts have not changed. Free up space and choose **Try again**. With **Open anyway** some interviews may have the old codes and others the new ones; the app keeps the recovery file in the data folder.
- **An interview cannot be read:** when the file with an interview's codes is damaged, that interview is missing from {ui:library.tabCodes}, {ui:library.tabAnalysis} and {ui:library.tabCoders}, with a notice above. Open the interview and choose {ui:unreadable.without}: you start there with empty codes, quotes and pseudonyms, and the app keeps the damaged file. Until then the app makes no pseudonymised export of the coding work, because names could stay in it.
- **A recording has not been processed yet:** usually the disk is full. The recording is kept. Free up space, close the app and open it again: it then tries once more and puts the recording with your interviews.

## Import fails

- **Recording:** make sure the file is not damaged and contains an audio track (a video with no sound fails).
- **Own transcript:** only `.docx`, `.txt` and `.md` are supported. Put each speaker followed by a colon at the start of a turn (`I: ...`, `R02: ...`).
- **ZIP file:** only ZIP files created with {ui:share.export} in Polarity Transcribe can be imported. If it was made by a newer app version, update the app first.
- **REFI-QDA (`.qdpx`):** only text documents are imported; PDF, audio, video and image sources are skipped.

## Asking for help with system information

Still stuck? Open {ui:common.settings} > {ui:settings.about} > {ui:settings.systemInfo}. Click {ui:common.copy} and paste the text into your question or via {ui:settings.reportProblem}.

::: privacy What is inside system information?
It only describes your computer and the app (versions, processor, memory, graphics chip, models, FFmpeg, recent transcription figures and error messages). Recordings, transcripts, interview names and folder paths are not included, and nothing is sent by the app.
:::

::: expert Removing macOS quarantine via Terminal
If opening a version before 1.0 via **System Settings > Privacy & Security** does not work on macOS, you can remove the quarantine attribute in Terminal:

```text
xattr -dr com.apple.quarantine "/Applications/Polarity Transcribe.app"
```
:::
