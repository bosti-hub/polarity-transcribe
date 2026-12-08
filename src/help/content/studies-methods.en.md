---
title: Methods paragraph for your report
category: studies
order: 40
summary: Generate, edit and copy a ready-made methods paragraph describing how your study was transcribed.
keywords: methods paragraph, methods section, report, thesis, paper, article, Whisper, copy
related: studies-setup, check-progress, privacy-overview, export-study
---

For the methods section of your thesis, report or paper, the app can automatically generate a **{ui:methods.title}** from what it knows about your study. You can edit the text directly and copy it with one click.

## Steps

1. Hover over your study in the left sidebar and click {ui:home.more}.
2. Choose {ui:methods.title}.
3. Pick the language at the bottom left: {ui:common.dutch} or {ui:common.english}.
4. Read the text carefully and edit it in the text box wherever needed.
5. Click {ui:methods.copy} and paste the paragraph into your report.

## What the text covers

The paragraph is generated from the study's transcribed interviews and states:

- The number of interviews (`n`) and their total duration.
- That the interviews were transcribed verbatim with Polarity Transcribe (including the version number), open-source software running entirely on the researcher's computer without sending recordings or transcripts to external services.
- Which Whisper speech model(s) were used (via `whisper.cpp`) — and if some or all interviews were imported as existing transcripts, it states that accurately.
- The transcription conventions: filler words kept, silences from the study's pause threshold marked with their duration, and short listener responses shown inline.
- How speakers were attributed: separate microphone per speaker, time difference between two microphones and/or voice characteristics (WeSpeaker embeddings).
- That the transcripts were checked and corrected against the audio. If not all interviews are marked {ui:interview.review_checked} or further, the app notes in brackets how many of the transcripts are marked as checked in the app.
- Whether pseudonymisation rules were used, with a sentence that names and identifying details were replaced by pseudonyms and the key stored separately.

::: beginner Remember to add your analysis
The generated text describes transcription and pseudonymisation — not your coding or analysis. Add how you coded the transcripts, whether you consulted a language model ([[coding-llm]]) and whether a second coder took part ([[coding-two-coders]]).
:::

::: expert Good to know
- **Editing:** you can edit the text straight in the box. Note that switching the language at the bottom left ({ui:common.dutch} / {ui:common.english}) regenerates the paragraph in that language and clears your edits.
- **Non-verbatim interviews:** if you switched off verbatim mode for an interview, adjust that sentence yourself.
- **Ethics committees:** if you also need a full statement on how the app handles data, see [[privacy-overview]].
:::
