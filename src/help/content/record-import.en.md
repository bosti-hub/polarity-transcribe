---
title: Importing audio and video
category: record
order: 20
summary: Which file formats work, how to import and trim one or more recordings, and what happens to your original file.
keywords: import, audio, video, drag and drop, mp3, m4a, wav, mp4, trim, date, original file
related: record-new, record-two-mics, transcribe-options, privacy-overview
---

You can drag one or more audio or video files straight into the app, or browse for them. From a video file, the app reads only the sound track.

## Steps

1. **Drop your file(s) onto the start screen**, or click {ui:home.new} (or {ui:library.newInterview}) and browse for them.
   - **1 file:** the app opens {ui:setup.title} straight away.
   - **2 files (as a conversation):** the app asks in {ui:library.twoFilesTitle} whether they are the {ui:library.twoFilesSame} (two microphones, see [[record-two-mics]]) or {ui:library.twoFilesSeparate}.
   - **3 or more files** (or 2+ as {ui:library.kindLecture}): each file becomes its own interview and is imported one after another in the background.
2. **Check the name and date.** The file name becomes the interview title (underscores become spaces). By default, the interview date comes from the recording file's modified date; you can change it under {ui:interview.title}.
3. **Trim start and end (optional).** Under {ui:setup.trimTitle}, drag the edges on the waveform, play with {Space} and press {I} ({ui:setup.setIn}) or {O} ({ui:setup.setOut}), or type times into {ui:setup.inPoint} and {ui:setup.outPoint}. Click {ui:setup.resetTrim} to select the whole recording again.
4. Click {ui:setup.toOptions} to review language and options ([[transcribe-options]]).

::: beginner Why trim the start and end?
Recordings often start or end with small talk, rustling or silence. Trimming that away speeds up transcription and keeps speaker separation from getting confused by other voices before the interview begins. Only the highlighted section is transcribed.
:::

::: privacy Your original file is never modified
The app opens your original recording read-only. It never changes, moves or deletes the original file. For playback, the waveform and transcription, the app stores its own decoded working copy in its local storage folder. Deleting an interview in the app leaves your original untouched.
:::

::: expert Formats, warnings and shortcuts
- **Audio:** `m4a`, `m4b`, `mp3`, `mp2`, `wav`, `w64`, `aac`, `ogg`, `oga`, `opus`, `spx`, `flac`, `wma` (including WMA Voice), `aiff`, `aif`, `aifc`, `amr`, `awb`, `3ga`, `caf`, `dss` (Olympus/Philips dictaphones), `gsm`, `mka`, `weba`.
- **Video:** `mp4`, `mov`, `mkv`, `webm`, `m4v`, `3gp`, `3g2`, `wmv`, `avi`, `ts`, `mts`, `m2ts`, `mpg`, `mpeg`, `flv`, `mxf` (sound track only).
- **Proprietary formats:** encrypted or closed formats such as `.ds2` (DSS Pro), legacy Sony `.dvf`/`.msv` and DRM-protected `.m4p` cannot be read directly; convert them to WAV or MP3 in the recorder's own software first.
- **Clipping:** if a recording is distorted in many places, a warning appears on the recording card.
- **Replace or remove:** use the `…` menu on a recording card in {ui:setup.title} to choose {ui:setup.replace} or {ui:setup.removeFile}.
- **Waveform shortcuts:** {Space} (play/pause), {I} (start), {O} (end), {+} and {-} (zoom in/out).
- **Exported timestamps:** even when you trim a recording, exported timestamps match your original file by default.
:::
