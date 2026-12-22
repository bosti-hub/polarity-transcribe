---
title: Settings, updates and deleting
category: reference
order: 40
summary: Every section of Settings, how updates work, where your data lives and how to delete interviews or studies.
keywords: settings, language, theme, dark mode, updates, data folder, storage folder, delete, remove recording, delete study, bitlocker, filevault
related: privacy-overview, start-model, ref-shortcuts, ref-troubleshooting
---

Click the gear icon ({ui:common.settings}) to configure the app. Every change applies immediately; there is no Save button.

## Overview of Settings

- **{ui:settings.general}:** {ui:settings.uiLanguage} (Dutch or English, separate from interview language) and {ui:settings.theme} ({ui:settings.themeSystem}, {ui:settings.themeLight}, {ui:settings.themeDark}).
- **{ui:settings.editorSection}:** {ui:settings.rewind} (off or 1–5 s), custom keys or foot pedals for {ui:settings.keyPlayPause}, {ui:settings.keyBack} and {ui:settings.keyForward} ([[ref-shortcuts]]), and {ui:settings.spellcheck}.
- **{ui:settings.transcription}:** {ui:models.title} (download, switch, import offline, remove), {ui:settings.wordList}, {ui:settings.fastMode}, {ui:settings.useGpu}, {ui:settings.threads} and {ui:settings.doubtThreshold}.
- **{ui:coding.title}:** {ui:settings.coderName} for comparing work with a fellow coder.
- **{ui:watch.title}:** watch a folder for new recordings, plus {ui:watch.study} and {ui:watch.transcribe} ([[record-watch-folder]]).
- **{ui:settings.privacy}:** {ui:settings.dataFolder} with {ui:settings.openFolder}, plus {ui:settings.checkUpdates} and {ui:settings.checkNow}.
- **{ui:help.title}:** {ui:settings.openHelp}, {ui:settings.helpLevel} ({ui:help.levelBeginner} or {ui:help.levelExpert}), and {ui:tutorial.openLong}.
- **{ui:settings.about}:** version, MIT licence, {ui:settings.sourceCode}, {ui:settings.reportProblem} and {ui:settings.systemInfo}.

## Updates

At startup the app checks GitHub for a newer release. When a banner appears on the start screen, click {ui:update.now} (not while a transcription, recording, batch run or import is running). Updates are signature-checked before installing; projects and settings are kept. Turn off {ui:settings.checkUpdates} for a fully offline setup.

Installed from the **Microsoft Store**? Then the Store keeps the app up to date and the app does not look for updates itself.

## Where your data is stored

Projects, derived audio copies, models and settings live locally in the {ui:settings.dataFolder}:

- **Windows:** `%LOCALAPPDATA%\nl.polarity.transcribe` (local, not synced to a roaming profile). The Store version uses the same folder: your studies stay when you uninstall the app or switch between the GitHub and the Store version. Only when you tick the box to delete the application data while uninstalling the GitHub version is everything removed, including recordings that are nowhere else. To remove everything, delete this folder too ({ui:settings.openFolder}).
- **Mac:** `~/Library/Application Support/nl.polarity.transcribe`.

Imported recordings are never moved or altered. Only for a recording made in the app, online or in the same room, is the file in the project folder the sole copy; export it first if you need to keep it.

## Deleting interviews, recordings and studies

1. **Interview:** open {ui:home.more} next to the interview > {ui:common.delete} > {ui:home.deleteConfirm}. The transcript and derived audio copies are removed; original imported recordings and exports stay untouched (a recording made in the app is deleted with it).
2. **Recording before transcribing:** on {ui:setup.title}, click {ui:setup.removeFile} (the original stays on disk; for a recording made in the app the app asks first, because that recording is the only copy).
3. **Study:** open {ui:home.more} next to the study (or {ui:library.studySettings}) > {ui:study.delete}. Choose {ui:library.deleteStudyOnly} (keeps interviews under {ui:library.all}, with their codes) or {ui:library.deleteStudyAll}. The app asks about the latter once more, with a way to save a ZIP first.

::: privacy Disk encryption
Normal deletion is not forensic erasure on an SSD. Use full-disk encryption (BitLocker or FileVault) and delete projects once you are done (see [[privacy-overview]]).
:::
