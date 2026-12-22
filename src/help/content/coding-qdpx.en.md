---
title: Exchanging coding work (QDPX)
category: coding
order: 70
summary: Exchange codebooks and coded passages with ATLAS.ti, MAXQDA, NVivo, QualCoder or a fellow coder via REFI-QDA (.qdpx).
keywords: QDPX, QDC, REFI-QDA, ATLAS.ti, MAXQDA, NVivo, QualCoder, exchange, import, export, subcodes, codebook, import project, import codebook
related: coding-two-coders, coding-codebook, export-study, export-formats
---

REFI-QDA (`.qdpx`) is an open exchange format for qualitative research. Use it to take your codebook and coded passages to ATLAS.ti, MAXQDA, NVivo or QualCoder, bring work back from them, or exchange coding work with a second coder.

## Steps

### Exporting

1. Open your study and go to {ui:library.tabCodes}, {ui:library.tabAnalysis} or {ui:library.tabCoders}.
2. Click {ui:studyCoding.exportWork} (in {ui:library.tabCodes} under {ui:codebook.more}). In {ui:library.tabAnalysis} and {ui:library.tabCoders}, keep {ui:export.anonymize} on (on by default when rules exist); from {ui:library.tabCodes} the file is then always pseudonymised.
   This also works before anything is coded: the codebook and the interviews go along, so a fellow coder can start with the same codebook.
3. Save the `.qdpx` file. You can also include `.qdpx` via {ui:studyExport.title} with {ui:studyExport.qdpx} switched on ([[export-study]]).
4. Only need the codebook? In {ui:library.tabCodes}, choose {ui:codebookExport.button} under {ui:codebook.more} and then {ui:codebookExport.qdc}. That file holds the codes, subcodes, descriptions and memos, without interviews.

### Opening it in ATLAS.ti, MAXQDA or NVivo

- **A `.qdpx`** becomes a **new project** there. In ATLAS.ti, choose **Import Project** on the start screen (or, with a project open, **File → New → Import Project**). Inside an open project, ATLAS.ti's Import & Export only offers codebooks.
- **A `.qdc`** goes into a project that is already open, in ATLAS.ti through **Import & Export → Import Codebook**. That way you can go on coding with your codebook in ATLAS.ti.
- In MAXQDA and NVivo both are under importing; the exact place differs per version.
- ATLAS.ti has no document variables: it turns participant, date and interviewer into **document groups** such as `Participant::P01`. You can use them to filter in ATLAS.ti, for example all interviews by one interviewer.

### Importing

1. In your study, click {ui:qdpxImport.button} (at the top of {ui:library.tabAnalysis} or {ui:library.tabCoders}, or in {ui:library.tabCodes} under {ui:codebook.more}), or under {ui:home.new} and {ui:library.bringIn}, choose {ui:qdpxImport.entryShort}.
2. Click {ui:qdpxImport.choose} and pick the `.qdpx` file. With a `.qdc` you bring in only a codebook, for example from your supervisor or a fellow student: the codes go into your study and you are done.
3. If the file contains other coders, keep the separate-coders box ticked to compare them in {ui:library.tabCoders} ([[coding-two-coders]]).
4. Check which interview each document belongs to (the app matches existing interviews by name or text, even after pseudonymisation or a clean reading version). Otherwise pick {ui:qdpxImport.asNew} or {ui:qdpxImport.skip}.
5. Click {ui:qdpxImport.run}. Passages are skipped if fewer than half the words match or matches are too far apart. Even a single selected word needs a match. Review the skipped count and check placement in edited texts.

::: beginner What carries over?
- **Export:** transcribed interviews as plain text, the codebook (names, descriptions, colours, subcodes, code memos), coded passages with memos and coder names, participants with attributes, interview details (participant, date, interviewer, notes), tags and the study's notes. Annotations such as `[laughs]` are in the text, but do not become codes.
- **Import:** the codebook and coded passages on text documents with their memo and coder name. A code this app exported is recognised by its own id, also when its name was pseudonymised or changed since; other codes by name (matching names are merged). A new code keeps the id from the file, so the next exchange recognises it too. Annotation codes such as `[laughs]` from an export by an older version of this app are skipped.
:::

::: expert Subcodes, audio and limits
- **Subcodes:** this app has one level of subcodes. Deeper levels from other programs (`A > B > C`) are placed under main code `A` as `B / C`.
- **No audio link in QDPX:** to keep transcripts linked to audio in MAXQDA, ATLAS.ti or NVivo, export Word files with timestamps instead ([[export-formats]]).
- **Skipped:** non-text sources (PDF, audio, video, images) and project memos beyond passage descriptions are not imported. Importing outside a study creates a new study with interviews without recordings (with a `.qdc`, only the codebook).
:::
