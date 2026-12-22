---
title: A tour of the editor
category: check
order: 10
summary: Where everything lives in the transcript editor: text, toolbar, side panels, player bar and automatic saving.
keywords: editor, screen, layout, overview, toolbar, side panel, save, undo, rename
related: check-playback, check-doubts, check-speakers, ref-shortcuts
---

In the editor you check the transcript alongside the recording. Every recognised word is tied to the moment it was spoken, so you can listen along and correct as you read.

## Layout of the screen

1. **Top bar.** On the left is the interview's name. Click the name to change it ({ui:editor.rename}). Below it you see the save status ({ui:editor.autoSaved}). On the right are {ui:help.title}, {ui:common.settings}, the {ui:home.more} menu (including {ui:editor.retranscribe}, {ui:corrected.menu} and {ui:share.export}) and {ui:editor.export}.
2. **Toolbar.** On the left are your first nine annotations, ready to click or drag into the text. On the right are buttons for {ui:editor.clickPlays}, uncertain words, checked up to here, {ui:common.undo}, {ui:common.redo}, {ui:quotes.add} and {ui:editor.find}.
3. **Transcript.** In the centre are the speaker turns, with the speaker's name and start time on the left. Click a word or a timestamp to listen from there.
4. **Side panel.** On the right you switch between seven tabs: {ui:editor.speakers}, {ui:editor.tags}, {ui:editor.anonymize}, {ui:quotes.title}, {ui:coding.title}, {ui:interview.title} and {ui:editor.info}.
5. **Player bar.** At the bottom you control playback: play, back and forward, the time slider, speed, looping and voice clarity. (The waveform for trimming is on the setup screen, not in the editor.)

## Saving and undoing

The app saves automatically. If you see {ui:editor.saveFailed}, the editor stays open. Check free disk space and retry with {Mod+S}. If the app cannot read the file with your codes, quotes and pseudonyms (`extras.json`), that file is kept. Put a good copy back and choose {ui:common.retry}, or choose {ui:unreadable.without}: your transcript then opens with empty codes, quotes and pseudonyms.

Press {Mod+Z} (or {ui:common.undo}) to undo up to 300 steps; press {Mod+Shift+Z} (or {ui:common.redo}) to redo them.

::: beginner Selecting text without overwriting it
When you select a stretch of text to listen to it, save a quote or apply a code, ordinary letter keys do not replace your selection by accident. The space bar plays or pauses instead. Only {Backspace}, Delete, cut or paste change selected text.
:::

::: expert Details in the Info panel
{ui:editor.info} shows the duration, word count, remaining uncertain words and a list of shortcuts. If the app switched languages automatically during transcription, flagged passages with unusually few recognised words, or synchronised two microphones, those notes and quality figures stay available there.
:::

::: tip Working without a recording
When an imported transcript has no recording yet, the player bar is hidden and a banner at the top lets you link the recording later. Your text, quotes and codes stay intact.
:::
