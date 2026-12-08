---
title: Watching a folder
category: record
order: 80
summary: Automatically turn new recordings in a chosen folder into interviews — and optionally queue them for transcription straight away.
keywords: watch folder, watched folder, automatic import, onedrive, icloud, google drive, phone
related: record-import, record-batch, transcribe-queue, privacy-overview
---

If your recordings land in one fixed folder (for example synced from your phone via OneDrive, iCloud or Google Drive, or copied off a voice recorder), the app can monitor that folder while it is open.

## Steps

1. Open {ui:common.settings} and scroll to {ui:watch.title}.
2. Click {ui:watch.choose} and pick the folder to monitor.
3. Under {ui:watch.study}, pick where new interviews go: {ui:watch.library} or one of your studies.
4. Switch on {ui:watch.transcribe} if you want new recordings queued for transcription as soon as they are imported (requires an installed speech model). Leave it off if you want to trim recordings and check options first.
5. Click {ui:watch.change} to pick a different folder, or {ui:watch.stop} to turn folder watching off.

::: beginner What is picked up — and what is skipped?
Only **new** audio and video files placed directly inside the chosen folder after you select it become interviews. The app deliberately does **not** pick up:
- files that were already in the folder when you chose it;
- files inside subfolders;
- files that are not audio or video;
- files still being copied or synced (the app waits until the file size stops changing);
- files it has already imported before (deleting an interview in the app will not cause the same file to be imported again).

Folder watching only runs while Polarity Transcribe is open.
:::

::: privacy How the folder is handled
The app checks the folder every 15 seconds and opens new recordings read-only, leaving your original files where they are. Polarity Transcribe itself never uploads anything. If you pick a folder synced by OneDrive, iCloud or Google Drive, that service handles the syncing — check whether your institution permits storing recordings in that cloud folder.
:::

::: expert Technical details
- **Size stability check:** a new file is imported only after its size stays identical across two consecutive checks (15 seconds apart), preventing half-synced files from failing.
- **Language:** new interviews inherit the selected study's language, or otherwise your last chosen interview language.
- **Remembered files:** the app remembers up to 5,000 previously seen paths per folder. Clicking {ui:watch.stop} or switching folders clears that remembered list.
:::
