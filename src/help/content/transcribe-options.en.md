---
title: Options before you start
category: transcribe
order: 10
summary: Every option on the setup screen: number of speakers, trimming, language, verbatim or clean text, pause threshold and interview details.
keywords: setup, options, settings, speakers, group, verbatim, pause threshold, silences, trim
related: record-import, transcribe-terms, transcribe-queue, record-focus-group
---

Before transcription begins, the setup screen walks you through two short steps: {ui:setup.stepAudio} and {ui:setup.options}. You can click the title at the top to rename the interview inline.

## Steps

1. **Step 1 — {ui:setup.stepAudio}:**
   - Check your recording(s). Optionally add a second microphone with {ui:setup.addSecond} ([[record-two-mics]]). For a stereo file, verify {ui:setup.stereoTitle} ({ui:setup.stereoAsOne} or {ui:setup.stereoAsTwo}).
   - For a single recording, pick {ui:setup.speakers}: `1` for a lecture or presentation, `2` or `3` for a conversation, or {ui:setup.group} for a focus group of 4 to 8 people ([[record-focus-group]]).
   - Optionally trim start and end on the waveform under {ui:setup.trimTitle} ([[record-import]]). The footer shows an estimated time on your computer.
   - Click {ui:setup.toOptions}.
2. **Step 2 — {ui:setup.options}:**
   - Check {ui:setup.language} ([[record-languages]]).
   - Leave {ui:setup.verbatim} on ({ui:setup.verbatimOn}) for research interviews with `[um]` and silences, or turn it off ({ui:setup.verbatimOff}) for a clean reading text without fillers or silence tags.
   - Under {ui:setup.pauseThreshold} (shown when {ui:setup.verbatim} is on), set the minimum silence length to mark with a tag like `[silence 3.5s]`. The default is 3 seconds (range 1 to 30 seconds in 0.5 s steps).
   - Add names, places and jargon under {ui:setup.glossary} ([[transcribe-terms]]).
   - Fill in study, participant, date, interviewer, tags or notes under {ui:interview.title} if helpful ([[studies-interview-details]]).
3. Click {ui:setup.start} (or {ui:setup.backToAudio} to return to step 1).

::: beginner Which options matter most?
Most defaults already fit a research interview. Before starting, mainly check three things:
1. is {ui:setup.speakers} right (especially `1` for a lecture or {ui:setup.group} for a focus group)?
2. is {ui:setup.language} set to the spoken language?
3. have you trimmed off small talk at the start and end under {ui:setup.trimTitle}?

Keep {ui:setup.verbatim} switched on for interviews. If you also want a clean reading version later, you can tick {ui:export.clean} when exporting without transcribing again.
:::

::: warning Changing these afterwards means transcribing again
{ui:setup.verbatim}, {ui:setup.pauseThreshold}, trimming and {ui:setup.speakers} are applied while transcribing. Changing them later requires opening the `…` menu in the editor and choosing {ui:editor.retranscribe}, which replaces the current transcript and any edits you made.
:::

::: expert Study defaults and re-transcribing
- Interviews inside a study inherit its default language, pause threshold and word list from {ui:library.studySettings}; edits on this screen apply to this interview only.
- If no speech model is installed yet, {ui:setup.start} stays disabled until you download one in {ui:common.settings} ([[start-model]]).
- If the interview carries your own imported transcript ([[export-import-transcript]]), {ui:setup.start} does not overwrite your text — it re-links your existing words to the recording's timings.
:::
