---
title: Names, terms and your word list
category: transcribe
order: 20
summary: Help the speech recogniser spell proper names, places and jargon — per interview, per study and in My word list.
keywords: names, terms, word list, glossary, jargon, spelling, abbreviations, add to word list, prompt limit
related: transcribe-options, studies-setup, check-editor, privacy-pseudonyms
---

Speech recognition makes most of its mistakes on proper names, organisations, abbreviations and specialist jargon. Listing those words beforehand noticeably improves spelling.

## Steps

You can add terms at three levels, separated by commas, semicolons or new lines:

1. **Per interview:** fill in {ui:setup.glossary} in step 2 ({ui:setup.options}) of {ui:setup.title}. Use this for names and terms specific to one conversation.
2. **Per study:** open {ui:library.studySettings} and fill in {ui:setup.glossary}. That list is passed automatically to every interview in the study.
3. **For every transcription:** open {ui:common.settings} > {ui:settings.transcription} and fill in {ui:settings.wordList} — for example your university, supervisor or recurring field jargon.
4. **Add straight from the editor:** fixed a misspelled name or term in a transcript? Select it and click {ui:editor.addTerm} next to {ui:editor.saidBy}. The app adds it straight to the study's names and terms (or to {ui:settings.wordList} outside a study), so later interviews spell it better.

::: beginner Which words are worth adding?
Focus on **proper names, acronyms and specialist jargon** that the recogniser would otherwise misspell — such as `ATLAS.ti`, `case manager` or an organisation's name. Do not add everyday words. Keeping your lists short and focused makes sure every important term fits.
:::

::: tip Capture tricky words while proofreading
When you spot a recurring term or place name spelled wrongly in your first interview, fix it once, select it and click {ui:editor.addTerm}. The remaining interviews in your study will then recognise it better automatically.
:::

::: expert Priority order and the prompt limit
- **Prompt budget:** Whisper reads at most 224 prompt tokens per chunk and silently drops the start of a longer prompt. To keep your terms from being dropped, the app budgets roughly **330 characters** for terms (leaving room for the verbatim primer and the previous chunk's tail).
- **Most specific first:** the app fills that budget in order: first the interview's own terms, then the study's, and finally {ui:settings.wordList}. A term that no longer fits is skipped, while a shorter term after it may still fit.
- **Editor selection:** {ui:editor.addTerm} appears for selections of up to 4 words (at most 40 characters) containing a capital letter, a digit, or at least 6 characters. While the {ui:coding.title} panel is open, a selection only offers {ui:coding.pick}. Open another panel, such as {ui:editor.speakers}, to see {ui:editor.addTerm}.
- **Pseudonymising and batch:** terms from the names list are also flagged during {ui:check.title} ([[privacy-pseudonyms]]). In {ui:batch.title}, you can supply a separate {ui:batch.glossary} for the whole batch.
:::
