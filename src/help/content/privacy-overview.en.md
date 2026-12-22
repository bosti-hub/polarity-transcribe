---
title: What leaves your computer – and what does not
category: privacy
order: 20
summary: Exactly which network connections the app makes, where data is stored on disk and how to delete it safely.
keywords: privacy, GDPR, offline, internet, network, storage, folder, delete, BitLocker, FileVault, encryption, ethics
related: privacy-pseudonyms, coding-llm, transcribe-voices, ref-settings
---

All processing of recordings and transcripts happens locally on your computer. The app has no accounts, no telemetry, no usage analytics and no crash reporting.

## Network activity of the app

The app makes only two kinds of connection, never carrying your data:

1. **Downloading models.** Only when you start it: the speech model from `huggingface.co` and the speaker model from `github.com` over HTTPS, verified by SHA-256 checksum. Afterwards the app works offline. With {ui:models.importFile} you can also import models without internet access.
2. **Update check.** At startup (and via {ui:settings.checkNow}), the app fetches `latest.json` from `github.com` over HTTPS (GitHub sees your IP address, time, app version and OS). Turn off {ui:settings.checkUpdates} in {ui:common.settings} for zero network use. Updates install only after clicking {ui:update.now} and passing signature verification. The Store version does not check itself: there the Microsoft Store updates the app.

## When data does leave your computer

Only when you export, share or copy something yourself:

- **Exports and {ui:share.export}.** Exported files (Word, CSV, QDPX, audio, ZIP) go where you save them and are outside the app's control afterwards.
- **{ui:coding.withModel}.** The app never connects to a chat service; you copy or save a pseudonymised package yourself and paste it into an approved service. Pseudonymised text is still personal data (GDPR Article 4(5)).
- **Watched folder.** The app only reads locally; syncing via OneDrive, iCloud or Google Drive is done by that service.

## Where everything is stored

Projects, playback audio copies, settings and models live in the local data folder ({ui:common.settings} > {ui:settings.privacy} > {ui:settings.openFolder}):

- **Windows:** `%LOCALAPPDATA%\nl.polarity.transcribe` (local, not synced by roaming profiles).
- **macOS:** `~/Library/Application Support/nl.polarity.transcribe`.

Imported recordings are opened read-only and never modified; they are copied only when you ask for it ({ui:studyExport.originals} in a study export, or {ui:batch.embed} with subtitles). Only a recording made in the app, online or in the same room, lives as the sole copy (`recording.m4a`) in its project folder. Nothing is written to the system temporary directory.

When you transcribe an interview again, or read in a corrected version, the app keeps the text from before in the project folder. That copy never goes into an export or ZIP, and is gone when you delete the interview.

## Deleting data and disk encryption

Deleting a project removes its folder (transcript and derived audio) while leaving imported originals and exports untouched (a recording made in the app is deleted). This uses standard OS deletion, not forensic erasure on an SSD.

::: beginner Disk encryption and backups
The app does not encrypt files itself. Enable full-disk encryption (**BitLocker** on Windows, **FileVault** on macOS) and check whether personal backup or sync tools (OneDrive, iCloud, Time Machine) back up the local data folder.
:::

::: expert Third-party components, voice prints and ethics review
- `whisper.cpp`, Silero VAD, WeSpeaker (ONNX Runtime with telemetry off) and FFmpeg (built without network support) run entirely locally.
- The optional {ui:study.voice.title} feature stores local voice prints in `voices` (excluded from ZIP, deleted when turned off or when the interview or study is deleted). Voice prints are biometric data (GDPR Article 9): use only with the interviewer's explicit consent.
- A full statement for ethics committees is available in `PRIVACY.md` with the source code.
:::

::: privacy Running completely offline
Import model files via {ui:models.importFile} and turn off {ui:settings.checkUpdates} before importing any recordings. The app will then make no network connections at all.
:::
