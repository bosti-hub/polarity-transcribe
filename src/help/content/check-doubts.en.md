---
title: Checking uncertain words
category: check
order: 30
summary: Jump through yellow-highlighted uncertain words, confirm or fix them, and mark inaudible stretches.
keywords: uncertain words, doubts, yellow, F8, confirm, inaudible, unintelligible, sensitivity, confidence
related: check-playback, check-annotations, check-progress, ref-settings
---

Words the speech recogniser was not sure about are highlighted in yellow. That shows you at a glance where mistakes are most likely.

## Steps

1. Press {F8} or click {ui:editor.nextDoubt} in the toolbar (press {Shift+F8} or click {ui:editor.prevDoubt} to go back). The editor selects the word and starts playing just over a second before it, so you hear it in context.
2. Is the word right? Press {Mod+Enter} or click {ui:editor.confirmWord}. The yellow highlight disappears and the editor jumps straight to the next uncertain word.
3. Is the word wrong? Edit it (or press {Backspace} and type the right word). Editing a word removes its yellow highlight automatically; undoing the edit with {Mod+Z} brings it back.
4. To read without yellow highlights for a moment, toggle {ui:editor.showDoubts} in the toolbar.

## Sensitivity and inaudible passages

- **Adjusting sensitivity.** If too many or too few words are marked yellow, open {ui:common.settings} and move the {ui:settings.doubtThreshold} slider under {ui:settings.transcription} towards {ui:settings.doubtLow} or {ui:settings.doubtHigh}. The editor updates immediately.
- **Inaudible passages.** If a stretch remains impossible to make out even when slowed down or looped, select the wrong words within one turn and insert `[inaudible]` (from the toolbar or the {ui:editor.tags} panel). The app replaces your selection and adds the time in the recording automatically, for example `[inaudible 12:31]`.

::: beginner Are all mistakes highlighted in yellow?
No. Yellow highlights help you find the weakest spots quickly, but speech recognition can also be confident about a wrong word, especially names or jargon. For research, always proofread the whole interview against the recording.
:::

::: expert Details and sparse-speech notices
- The {ui:settings.doubtThreshold} threshold defaults to 0.5 and ranges from 0.2 to 0.8 in steps of 0.05.
- If uncertain words remain when you export, the export dialog warns you how many are left; you can still export if you wish.
- When the app recognises remarkably few words for the amount of speech in a stretch, it shows clickable timestamps in a banner at the top (and keeps them in {ui:editor.info}) so you can listen to those spots quickly.
:::

::: tip Add corrected names to your word list
When you select a name or term you just corrected, an {ui:editor.addTerm} button appears below the selection (not while the {ui:coding.title} panel is open). Clicking it helps the app spell that word right in later interviews.
:::
