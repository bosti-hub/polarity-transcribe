---
title: Making and exporting quotes
category: quotes
order: 10
summary: Save interview passages with speaker and timestamp, gather them per study, and export as text or audio clips.
keywords: quotes, excerpts, Mod+U, export, audio clips, disguise voice, TV voice, neutral voice, whisper, bleep
related: check-editor, privacy-pseudonyms, privacy-overview, export-study
---

While reading through a transcript you can save striking passages as quotes. The app keeps the speaker and timestamp attached so you can play them back later and export them for your paper or presentation.

## Steps

1. Select the passage you want to keep in the editor (partial word selections widen to whole words automatically).
2. Press {Mod+U}, click {ui:quotes.add} in the toolbar, or open the {ui:quotes.title} side panel and click {ui:quotes.add} there.
3. In the {ui:quotes.title} panel, optionally add a {ui:quotes.note} or theme to each quote. Click the speaker and timestamp under a quote to play it back.
4. To export, click the export button in the {ui:quotes.title} panel (or open {ui:editor.export} and switch to the quotes tab). To export quotes from an entire study together, open the study's {ui:library.tabQuotes} tab or {ui:studyExport.title}.
5. Pick a text format ({ui:export.docx}, {ui:export.csv}, {ui:export.txt} or {ui:export.md}), adjust {ui:quoteExport.numbered} and audio options, and click {ui:quoteExport.export}.

## Audio fragments and disguising voices

When {ui:quoteExport.audio} is switched on, the app cuts a separate sound file (`MP3`, `M4A (AAC)` or `WAV`) for each quote with the matching number (`Q01`, `Q02`, …) in one new folder alongside the text document.

- **{ui:quoteExport.margin}.** Add 0, 0.5, 1 or 2 seconds before and after each quote.
- **{ui:quoteExport.voice}.** Choose one of the four voices and click {ui:quoteExport.listen} to hear your first quote that way:
  - {ui:quoteExport.voiceOriginal}: the recording as it is.
  - {ui:quoteExport.voiceTv}: the recording itself, made higher or lower, as on television. By far the easiest to follow. With {ui:quoteExport.tvAuto} a low voice goes up and a high one down; you can also choose {ui:quoteExport.tvLow} or {ui:quoteExport.tvHigh} yourself. Someone who makes the effort can undo it.
  - {ui:quoteExport.voiceNeutral}: one made-up voice for everyone. The real pitch and intonation are not in the file and cannot be brought back. Only of use with clear recordings, close to the microphone.
  - {ui:quoteExport.voiceWhisper}: a whisper built from noise. Just as irreversible and the least recognisable, but also only for clear recordings.
- **Pseudonyms.** When pseudonymisation rules exist, {ui:quoteExport.pseudonymiseText} and {ui:quoteExport.bleep} are on by default; the second places a short beep over every name on your list using its word timings. A name you typed yourself over misheard words, or where nothing was recognised, has no timing of its own: the beep then covers the gap up to the words around it.

::: beginner Quotes versus codes
Quotes are meant for quickly collecting illustrative passages for a report or presentation. If you want to systematically assign themes and analyse patterns across interviews, use the {ui:coding.title} panel instead (see [[coding-in-editor]]).
:::

::: expert Details of quote export
- **How the voices work.** The TV voice is the recording itself, shifted. For the neutral voice and the whisper the app takes speech apart into pitch, sound and breath and builds a new voice from that: the pitch is left out, what moves along with the pitch is taken out of the sound, and every speaker gets the same average timbre and another mouth shape. Only with very high voices, such as children's, can a trace of the melody still be guessed. How loud someone speaks does stay audible. When two microphones heard the same conversation, the app lines them up first for every quote; that makes the original voice clearer too. Steady noise gets softer, but other sounds and voices in the background stay audible. Each fragment gets its own random shifts, which are not kept anywhere. When a low and a high voice talk in one fragment, you can still tell them apart.
- When {ui:quoteExport.audio} is enabled, {ui:quoteExport.numbered} is locked on so every sound file matches its number in the document.
- Quotes taken from an imported transcript without a recording produce text only, with no audio clip.
- In a study, quotes are sorted by participant, interview date and time, carrying the code of the participant who said it: the speaker's code when speakers are named by their codes, the interview's one participant otherwise. A quote by the interviewer carries the interviewer's label, and in a group interview whose speakers are not named by code it carries all the interview's codes. Outside a study it carries the speaker name.
:::

::: privacy Always listen to clips before sharing
Even with {ui:quoteExport.voiceNeutral} or {ui:quoteExport.voiceWhisper} and {ui:quoteExport.bleep} switched on, spoken details that are not on your pseudonym list remain audible. "Cannot be undone" is not the same as "cannot be recognised" either: someone who knows the speaker can recognise them by word choice, accent and pace. Software that compares voices and has another recording of the speaker can find a match too, often with the neutral voice and less with the whisper. When you have to protect the speaker as well as possible, choose {ui:quoteExport.voiceWhisper}, or share only the text. Listen to every clip before sharing it, and share audio only where your ethics approval allows it.
:::
