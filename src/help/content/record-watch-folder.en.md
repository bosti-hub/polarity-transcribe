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
- files still being copied or synced (the app waits until the file's size and time stop changing and, on Windows, no other program is still writing it);
- files it has already imported before (deleting an interview in the app will not cause the same file to be imported again).

A new recording that cannot be read yet (an incomplete file, for instance) is tried again a few times. If it still fails, the app tells you once and leaves the file alone: add the recording to the interview yourself. If you close the app before a new recording has been read in, it carries on the next time.

Folder watching only runs while Polarity Transcribe is open.
:::

::: privacy How the folder is handled
The app checks the folder every 15 seconds and opens new recordings read-only, leaving your original files where they are. Polarity Transcribe itself never uploads anything. If you pick a folder synced by OneDrive, iCloud or Google Drive, that service handles the syncing — check whether your institution permits storing recordings in that cloud folder.
:::

::: expert Technical details
- **Stability check:** a new file is imported only after its size and modification time stay identical across two consecutive checks (15 seconds apart) and, on Windows, no other program still has it open for writing (Explorer and robocopy set the final size before the copy is done).
- **Tries:** a file counts as taken only once it has been read in. A failed import is tried again on a later check, into the same interview, up to 5 times.
- **Language:** new interviews inherit the selected study's language, or otherwise your last chosen interview language.
- **Remembered files:** the app remembers which files it has seen in `watch.json` in its data folder, so this survives a restart. Paths of files still in the folder are never forgotten; of files that have gone, the latest 5,000 are kept. Clicking {ui:watch.stop} or switching folders clears that remembered list.
- **Large folders:** the app reads at most 5,000 files of the folder. In a fuller folder new recordings may go unnoticed: move older ones out.
:::
