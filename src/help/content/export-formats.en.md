---
title: Which format for which program?
category: export
order: 10
summary: Choose the right export format for a single interview: Word, PDF, analysis software, subtitles or raw data.
keywords: export, word, docx, pdf, print, maxqda, atlas.ti, nvivo, refi-qda, qdpx, srt, vtt, subtitles, csv, json, reading version, dresing, jefferson
related: export-study, privacy-pseudonyms, quotes-make-export, coding-qdpx
---

From the editor you export one interview to Word, analysis software, subtitles or raw data. The transcript in the app stays untouched.

## Steps

1. Click {ui:editor.export} at the top right of the editor.
2. Keep the tab on {ui:export.tabTranscript} (or choose {ui:quotes.title} for quotes, see [[quotes-make-export]]).
3. Pick a format and set any options ({ui:export.timestamps}, {ui:export.numbering}, {ui:export.notation}, {ui:export.clean}, {ui:export.anonymize} and {ui:export.withAudio}).
4. Click {ui:export.saveAs} (or {ui:export.print} for {ui:export.pdf}) and choose a folder.

## Overview of formats

| Format | Best for |
|---|---|
| {ui:export.docx} | Reading, sharing and printing; with named styles, header details and numbering ({ui:export.numberingParagraph} or {ui:export.numberingLine}). |
| {ui:export.txt} / {ui:export.md} | Plain text or Markdown with header details, timestamps and paragraph numbering. |
| {ui:export.pdf} | Opens your computer's print dialog, where you choose Save as PDF or Microsoft Print to PDF. |
| {ui:export.maxqda} | Word with f4 timestamps (`#00:12:31-4#`) after each paragraph, which MAXQDA and ATLAS.ti read to link text to audio. |
| {ui:export.nvivo} | Word table with timespan, speaker and content columns, matching NVivo's transcript import. |
| {ui:export.csv} | One turn per row (number, start, end, speaker, text) for Excel or SPSS. Times are written as h:mm:ss (`0:25:10`), so Excel reads them as times. |
| {ui:export.zip} | A working copy to go on with in Polarity Transcribe, not pseudonymised ([[export-share-zip]]). |
| {ui:export.srt} / {ui:export.vtt} | Subtitles (up to 2 lines of 42 characters, 1 to 7 seconds, about 20 characters/s). If the recording was a video, {ui:batch.embed} can also put them into a copy of that video ([[record-batch]]). |
| {ui:export.json} | Raw transcript data with all word timings. |

::: beginner Which options should I choose?
- Turn on {ui:export.clean} for a readable text without filler words (`[um]`), silences and short listener responses. Annotations like `[laughs]` stay in. In subtitles a silence still ends a subtitle, so no text appears before it is spoken.
- If you use pseudonyms ([[privacy-pseudonyms]]), leave {ui:export.anonymize} on.
- A REFI-QDA project (`.qdpx`) is exported for a whole study via [[export-study]].
:::

::: expert Timings, pauses and including audio
- Under {ui:export.notation} you pick {ui:export.notationPolarity}, {ui:export.notationDresing} or {ui:export.notationJefferson} (not used for {ui:export.clean}, subtitles or JSON).
- With {ui:export.withAudio}, the app writes the trimmed and aligned audio (`MP3`, `M4A` or `WAV`) next to the transcript. Timestamps then start at `0:00`; without audio they match the original recording.
- Importing into MAXQDA, ATLAS.ti and NVivo has not yet been tested by hand in those programs themselves; the files follow their documented formats.
:::

::: privacy Audio is not pseudonymised
If you enable {ui:export.withAudio} together with {ui:export.anonymize}, the exported audio file still contains the real voices and spoken names.
:::
