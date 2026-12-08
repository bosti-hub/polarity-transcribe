---
title: Searching a study
category: studies
order: 30
summary: Search all transcripts of a study at once and jump straight to that exact moment in the editor.
keywords: search, study, results, context, whole words, transcript, jump, moment
related: check-find-replace, coding-analysis, studies-setup
---

With the {ui:library.tabSearch} tab you search every transcribed interview in a study at once. You see each match in context and open the interview at that exact moment with one click.

## Steps

1. Click your study in the sidebar and open the {ui:library.tabSearch} tab.
2. Type at least two characters into the search box. Search is case-insensitive.
3. Optionally tick {ui:editor.wholeWord} if you only want whole-word matches (so `care` does not match `careful`).
4. Browse the matches: each result shows the participant code, interview name, speaker, timestamp and the matched word with surrounding text.
5. Click a result. The editor opens that interview and jumps straight to the match and that moment in the recording.

::: beginner Difference from searching in the editor and in Analysis
- **{ui:library.tabSearch} (study):** searches the text of all transcribed interviews in the study at once, without replacing anything.
- **Find and replace in the editor ({Mod+F}):** finds and replaces text within the currently open interview ([[check-find-replace]]).
- **{ui:studyCoding.query} in {ui:library.tabAnalysis}:** searches by combinations of codes, participant attributes and words inside coded passages or memos ([[coding-analysis]]).
:::

::: expert Details and limits
- **Transcribed interviews only:** interviews still in setup or transcribing are not searched. Below the box you see how many transcribed interviews are included.
- **Up to 500 results:** for a very common word, the list stops at 500 hits (`500+`). Narrow your search term or enable {ui:editor.wholeWord}.
- **Original text:** search looks through the stored transcript text itself (not the pseudonyms substituted in preview or export).
:::
