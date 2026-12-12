---
title: Playback and shortcuts
category: check
order: 20
summary: Listen along as you type using click-to-play, playback speed, looping, auto-rewind and foot-pedal keys.
keywords: playback, play, pause, speed, loop, repeat, rewind, foot pedal, shortcuts, voice clarity
related: check-editor, check-doubts, ref-shortcuts, ref-settings
---

While checking a transcript you can control the audio without taking your hands off the keyboard. The word being spoken highlights and the text scrolls along automatically.

## Steps

1. Click any word (or the timestamp on the left of a turn) to listen from that moment. If you prefer clicking without starting playback, switch off {ui:editor.clickPlays} in the toolbar. While playback is paused, a click still moves the play position to that word, so Play starts there; while it plays, the sound does not jump.
2. Press {Esc} or {Mod+Space} to play or pause. Your keyboard's or headphones' media play/pause key works too.
3. Skip 3 seconds back or forward with {Alt+←} and {Alt+→}. The {ui:editor.back5} and {ui:editor.forward5} buttons on the player bar skip 5 seconds.
4. Change the {ui:editor.speed} with {Alt+↓} and {Alt+↑} (steps of 0.1, from 0.5× to 2×) or using the menu at the bottom. On a Mac these two keys move the cursor while it is in the text, as usual there; they set the speed when the cursor is outside the text, for example after you clicked a button on the player bar.
5. Select a tricky passage and press {Mod+L} (or click {ui:editor.loop}) to hear it on a loop. Press it again or click outside the selection to stop looping.

## Jump back and foot pedal

In {ui:common.settings} under {ui:settings.editorSection}, you can tailor playback to the way you work:

- **{ui:settings.rewind}.** By default, resuming after a pause jumps back 1.5 seconds so you hear the last words again. You can choose {ui:settings.rewindOff}, 1, 1.5, 2, 3 or 5 seconds.
- **Custom keys or a foot pedal.** Under {ui:settings.keyPlayPause}, {ui:settings.keyBack} and {ui:settings.keyForward}, assign a function key, a combination with Ctrl or Alt, or the pedals of a USB foot switch. The built-in shortcuts keep working as well.

::: beginner Helpful for hard-to-hear passages
At the bottom right is {ui:editor.clarity}. It filters out low rumble and boosts the speech range without changing your recording. For recordings where the app ducks speaker bleed or evens out levels (such as online interviews on speakers or with a quiet USB microphone), you see three modes instead: {ui:editor.audioOriginal} (unfiltered), {ui:editor.audioFiltered} (default) and {ui:editor.audioClarity} (filtered plus extra speech boost). When an interview has two microphones or two tracks from an online call, {ui:editor.listen} also lets you switch between {ui:editor.listenBoth}, track 1 and track 2.
:::

::: expert Auto-scrolling and key rules
- Whenever you scroll or click in the text, automatic scrolling pauses for four seconds so the page does not jump away while you edit.
- When you drag the time bar at the bottom or skip five seconds back or forward, the text scrolls along to that point, also while the sound is paused.
- Ordinary typing keys (letters, digits, space without Ctrl/Alt) cannot be bound as playback keys, so typing is never blocked.
- Every editor shortcut is listed together in [[ref-shortcuts]].
:::

::: tip Quick listen with text selected
When a word or phrase is selected in the transcript, the ordinary space bar plays or pauses without replacing your selection.
:::
