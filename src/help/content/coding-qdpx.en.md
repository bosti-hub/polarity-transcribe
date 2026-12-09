---
title: Exchanging coding work (QDPX)
category: coding
order: 70
summary: Exchange codebooks and coded passages with ATLAS.ti, MAXQDA, NVivo, QualCoder or a fellow coder via REFI-QDA (.qdpx).
keywords: QDPX, REFI-QDA, ATLAS.ti, MAXQDA, NVivo, QualCoder, exchange, import, export, subcodes, codebook
related: coding-two-coders, coding-codebook, export-study, export-formats
---

REFI-QDA (`.qdpx`) is an open exchange format for qualitative research. Use it to take your codebook and coded passages to ATLAS.ti, MAXQDA, NVivo or QualCoder, bring work back from them, or exchange coding work with a second coder.

## Steps

### Exporting

1. Open your study and go to {ui:library.tabCodes}, {ui:library.tabAnalysis} or {ui:library.tabCoders}.
2. Keep {ui:export.anonymize} on (on by default when rules exist) and click {ui:studyCoding.exportWork}.
   This also works before anything is coded: the codebook and the interviews go along, so a fellow coder can start with the same codebook.
3. Save the `.qdpx` file. You can also include `.qdpx` via {ui:studyExport.title} with {ui:studyExport.qdpx} switched on ([[export-study]]).

### Importing

1. In your study, click {ui:qdpxImport.button} (or under {ui:home.new} and {ui:library.bringIn}, choose {ui:qdpxImport.entryShort}).
2. Click {ui:qdpxImport.choose} and pick the `.qdpx` file.
3. If the file contains other coders, keep the separate-coders box ticked to compare them in {ui:library.tabCoders} ([[coding-two-coders]]).
4. Check which interview each document belongs to (the app matches existing interviews by name or text, even after pseudonymisation or a clean reading version). Otherwise pick {ui:qdpxImport.asNew} or {ui:qdpxImport.skip}.
5. Click {ui:qdpxImport.run}.

::: beginner What carries over?
- **Export:** transcribed interviews as plain text, the codebook (names, descriptions, colours, subcodes, code memos), coded passages with memos and coder names, participants with attributes, interview details, tags and annotations such as `[laughs]`.
- **Import:** the codebook (matching names are merged) and coded passages on text documents with their memo and coder name. Annotation codes such as `[laughs]` exported by this app are skipped.
:::

::: expert Subcodes, audio and limits
- **Subcodes:** this app has one level of subcodes. Deeper levels from other programs (`A > B > C`) are placed under main code `A` as `B / C`.
- **No audio link in QDPX:** to keep transcripts linked to audio in MAXQDA, ATLAS.ti or NVivo, export Word files with timestamps instead ([[export-formats]]).
- **Skipped:** non-text sources (PDF, audio, video, images), standalone `.qdc` codebooks and project memos beyond passage descriptions are not imported. Importing outside a study creates a new study with interviews without recordings.
:::
