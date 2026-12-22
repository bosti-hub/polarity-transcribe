---
title: A folder full of recordings (batch)
category: record
order: 70
summary: Convert many recordings to text or subtitle files in one run, without keeping them all in the library.
keywords: batch, folder, bulk, many recordings, lectures, automatic, skip existing, subtitles, srt, vtt, video, subtitles in video, embed
related: record-import, record-watch-folder, transcribe-queue, export-formats
---

{ui:batch.title} turns a whole folder of recordings into text or subtitle files in one go, using the same options for every file. It is built for material like recorded lectures that you do not need to edit in the library.

## Steps

1. Click {ui:batch.entry} in the sidebar on the left (it is also under {ui:home.new}), or drag a folder of recordings onto the start screen.
2. Add files under {ui:batch.sources}: click {ui:batch.pickFolder} or {ui:batch.pickFiles}, or drag a folder or files into the list. Toggle {ui:batch.recursive} to include or skip subfolders. Untick any file you want to omit.
3. Under {ui:batch.settingsTitle}, choose {ui:library.kindLecture} (one speaker, clean reading text) or {ui:library.kindConversation} (verbatim, with {ui:batch.speakers} from 2 to 8), pick {ui:batch.language}, and optionally fill in {ui:batch.glossary}.
4. Under {ui:batch.output}, configure the files to write:
   - **Formats:** pick one or more of `.txt`, `.srt`, `.vtt`, `.docx` and `.md`, and toggle {ui:batch.timestamps} for text formats.
   - **{ui:batch.embed}** (with `.srt` or `.vtt`): every video also gets a copy with the subtitles in it, see below.
   - **{ui:batch.destination}:** choose {ui:batch.destSource} (same folder and stem as each recording) or {ui:batch.destFolder} (one chosen folder, keeping subfolder structure).
   - **{ui:batch.onExists}:** keep {ui:batch.onExistsSkip}, or choose {ui:batch.onExistsOverwrite} or {ui:batch.onExistsNumber}.
5. Want to edit the recordings in the app afterwards as well? Tick {ui:batch.keep} (and pick a study if you use one).
6. Click {ui:batch.start} at the bottom right. You can keep working elsewhere in the app; a status button at the top of the start screen takes you back to the run.

## Subtitles in the video

A separate `.srt` file has to stay with its video. With {ui:batch.embed} the app makes a copy of every video that has the subtitles in it, such as `lecture 1 (subtitled).mp4`. In VLC (free, for Windows and Mac) you switch them on and off in the subtitle menu. QuickTime can do so too for `.mp4` and `.mov`; not every player can. Picture and sound are copied unchanged: that is quick and nothing is lost, but the copy is as large as the video. Your own video stays as it is. The subtitles are not burned into the picture: a website or program that ignores subtitle tracks does not show them.

::: beginner When should I use Batch instead of the normal queue?
Use {ui:batch.title} when you want quick text or subtitle files from many recordings without checking them in the app. For interviews you plan to proofread, pseudonymise or code, drop them onto the start screen or into a study and use [[transcribe-queue|the normal queue]].
:::

::: tip Stopping and picking up later
While a batch runs, you can click {ui:batch.stopAfter} or {ui:batch.stopNow}. With {ui:batch.onExists} set to {ui:batch.onExistsSkip}, running the same folder again automatically skips files that already have their outputs. Failed or stopped files can be retried in one click when the run ends.
:::

::: expert Priority, disk space and details
- **Interviews go first:** normal interviews you queue in the library jump ahead of batch files; the batch continues afterwards. With {ui:batch.keep} on, at most one batch file still goes first.
- **Disk space:** with {ui:batch.keep} off (the default at the start of every batch), each temporary project is deleted as soon as its output files are written, keeping at most two files' decoded audio on disk at once. Keeping interviews uses about 180 MB per hour of recording, and over 300 MB for a stereo recording.
- **Matching file names:** if one run contains two files with the same stem (such as `week1.mp4` and `week1.mkv`), the second output is automatically numbered ` (2)`.
- **Copies with subtitles:** a `.mov` stays `.mov`, `.mp4` and `.m4v` become `.mp4`, and other videos become `.mkv` (VLC opens those, QuickTime does not). The title, maker and place stored in the video file do not go along. When a video of your own has that name, the copy gets a number; only an earlier copy is replaced. When it does not work for a video, the separate subtitle file is still there and the list says why. A next run over the same folder leaves such copies alone. When the sound of a video starts later than the picture, the times allow for that.
- **Crash cleanup:** leftover temporary batch projects from an unexpected exit are removed automatically on the next launch.
- **When a file cannot be written** (a full disk, a folder that is gone or read-only): the transcription is not lost. The recording stays as an interview in the library, where you can export it again. Retrying the failed files when the run ends writes it from that interview: it is not transcribed a second time.
- **Pseudonyms:** when you keep the recordings in a study ({ui:batch.keep} with {ui:batch.keepStudy}), the files get that study's [[privacy-pseudonyms|pseudonyms]], in the header too (title, study, interviewer). The file name stays that of the recording. In a copy with subtitles, faces and voices stay recognisable. The language you chose for the batch also counts in a study with another language; the pause threshold is the study's.
:::

When output names collide, the app assigns numbers before processing. Resume with the same input list and destination. A recording is skipped only if all selected formats (and the copy with subtitles) are present.
