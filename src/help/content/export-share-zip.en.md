---
title: Sharing as a ZIP
category: export
order: 30
summary: Hand over an interview or a whole study to a fellow student or colleague using Polarity Transcribe, including playback audio.
keywords: share, zip, archive, collaborate, colleague, fellow student, move, another computer, import
related: export-study, coding-two-coders, privacy-overview
---

With {ui:share.export} you pack a transcribed interview or a whole study into one ZIP file to send to someone else who uses Polarity Transcribe, or to move your work to another computer.

## Steps: sharing

1. **Whole study:** choose {ui:studyExport.title} and, under {ui:export.groupAnalysis}, {ui:export.zip}, or hover over the study in the sidebar, open {ui:home.more} and choose {ui:share.export}.
2. **One interview:** choose {ui:editor.export} in the editor and, under {ui:export.groupAnalysis}, {ui:export.zip}, or open {ui:home.more} next to the interview on the start screen (or at the top right of the editor) and choose {ui:share.export}.
3. Review the warning and confirm before choosing a location. The working copy may contain real names and the model log. Save original recordings separately.

## Steps: importing

1. Click {ui:share.import} at the bottom left of the start screen (or drop the ZIP onto the start screen, or pick {ui:share.import} under {ui:library.bringIn} in {ui:home.new}).
2. Select the ZIP file; the study or interview appears in your library.

::: beginner What is inside the ZIP file?
The ZIP holds the transcript, edits, annotations, quotes, codings, interview details, pseudonymisation rules and the compact playback audio so the recipient can listen along. A whole study also includes its settings, codebook and all participants; a single interview takes only its linked participant, but does take the study's codebook, settings, names list, notes and all replacement rules, with the real names from other interviews in them. Interviews not yet transcribed are left out. For a transcript you typed yourself and linked to its recording, only the transcript as it is now goes along, not the copy of your typed text the app kept until the link.
:::

::: expert Copies, merging and transcribing again
- **Already on that computer?** A whole study or an interview that already exists there arrives as a copy next to it, with the import date and time added to its name. Nothing is overwritten.
- **One interview from an existing study:** it joins that study and adds any missing participants, pseudonym rules, tags, terms, attributes and codes. A numbered pseudonym that already stands for someone else in your study (say `[name 3]`) gets the next free number, also in the interview's own rules, so two people never share one; `[date]` and other pseudonyms without a number stay shared. When the participant code (say `P02`) already belongs to someone else in your study, the participant gets the next free code, also as the speaker's name in the transcript.
- **Transcribing again:** original recordings and large audio caches stay behind. The recipient sees {ui:editor.retranscribeNoRecordings} in the editor.
- Local folder paths are stripped and voice prints are never included (voice recognition is off on import). Only exchanging coding work? Use a `.qdpx` file instead (see [[coding-two-coders]]).
:::

::: privacy A shared ZIP is not pseudonymised
The ZIP contains the unpseudonymised transcript, the pseudonymisation rules and the playback audio. Only share it through a channel your institution allows (see [[privacy-overview]]).
:::
