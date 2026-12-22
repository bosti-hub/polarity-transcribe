---
title: Exporting a whole study
category: export
order: 20
summary: Export all transcribed interviews of a study at once, with a participants table, a REFI-QDA project and optionally the recordings.
keywords: export study, folder, qdpx, refi-qda, participants, csv, recordings, pseudonym key, maxqda, atlas.ti, nvivo
related: export-formats, coding-qdpx, privacy-pseudonyms, studies-setup
---

With {ui:studyExport.title} you write every transcribed interview of a study into one folder at once, ready for analysis or archiving.

## Steps

1. Select the study in the sidebar and click {ui:studyExport.title} in the top bar, or open {ui:home.more} next to the study and choose {ui:studyExport.title}.
2. Keep the tab on {ui:export.tabTranscript} (or choose {ui:quotes.title} to export all quotes of the study, see [[quotes-make-export]]). To keep the study or pass it on to go on working in Polarity Transcribe (a working copy), choose {ui:export.zip} under {ui:export.groupAnalysis} and {ui:export.zipSave} ([[export-share-zip]]).
3. Choose a format (default {ui:export.maxqda}; see [[export-formats]]) and adjust the layout options.
4. Choose which extra files to include: {ui:studyExport.qdpx}, {ui:studyExport.csv}, {ui:studyExport.originals} and {ui:studyExport.onlyChecked}.
5. Click {ui:studyExport.choose}. The app creates a subfolder named after the study inside the folder you pick.

## What goes into the folder

- **One transcript per interview**, with the participant code at the start of the file name when assigned. With {ui:studyExport.onlyChecked}, interviews marked {ui:interview.review_todo} are skipped.
- **{ui:studyExport.qdpx}** (optional): one file with all interviews as text, participants and attributes as cases, tags as groups, and the codebook with coded passages (see [[coding-qdpx]]).
- **{ui:studyExport.csv}** (optional): participants and attributes for Excel or analysis software.
- **{ui:studyExport.audioFolder} folder** (optional): copies of the original recordings (for an interview recorded in the app, its recording; for an interview with two files, only the first); timestamps in the export match these files.

::: beginner Which options should I pick?
For MAXQDA, ATLAS.ti or NVivo you can keep the defaults: you get individual timestamped Word files, the `.qdpx` project and the participants table. Turn on {ui:studyExport.onlyChecked} to include only interviews you have already checked.
:::

::: expert Pseudonyms and the pseudonym key
- With {ui:export.anonymize}, both study and interview rules apply to transcripts, titles, notes, tags, participant attributes and the codebook.
- The **pseudonym key** is never placed inside the export folder. Save it separately via {ui:home.more} next to the study > {ui:studyExport.keyTitle}.
- Subtitles (SRT/VTT) and {ui:export.pdf} are only available per individual interview.
:::

::: privacy Copied recordings are not pseudonymised
If you turn on {ui:studyExport.originals}, those audio files still contain the real voices and spoken names even when {ui:export.anonymize} is on.
:::
