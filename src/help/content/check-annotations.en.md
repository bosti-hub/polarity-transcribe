---
title: Annotations
category: check
order: 50
summary: Insert, drag, shortcut and customise non-verbal annotations such as [laughs] or [inaudible].
keywords: annotations, tags, labels, laughs, sighs, silence, inaudible, drag, shortcuts, language
related: check-editor, check-doubts, record-languages, export-formats
---

Bracketed annotations let you record what happens alongside the words, such as `[laughs]`, `[sighs]`, `[emotional]`, `[silence]` or `[inaudible]`.

## Steps

1. Place the cursor in the transcript where the annotation belongs.
2. Insert it in any of three ways:
   - Click an annotation on the left of the toolbar (which shows the first nine) or in the {ui:editor.tags} side panel.
   - Drag an annotation from the toolbar or {ui:editor.tags} directly onto the exact spot in the text.
   - Press {Mod+1} to {Mod+9} (or {F1} to {F6}) for the first nine (or six) annotations in your list.
3. You can also type an annotation directly in square brackets, such as `[taps table]`. The editor styles and stores it as an annotation automatically.

## Customising the list and annotation language

- **Add a custom annotation.** Open the {ui:editor.tags} panel, type a word or short phrase at the bottom (the app adds the brackets for you) and click {ui:editor.addTag} or press {Enter}.
- **Remove or restore.** Click {ui:common.remove} next to an annotation to take it off the list. If you removed any built-in annotations, {ui:editor.restoreTags} appears at the bottom.
- **Annotation language.** By default the annotation buttons follow the app interface language (`[laughs]`, `[sighs]`, `[emotional]`, `[silence]`, `[inaudible]` in English; `[lacht]`, `[zucht]`, `[emotioneel]`, `[stilte]`, `[onverstaanbaar]` in Dutch), regardless of the spoken interview language. Once you customise the list, the app keeps your choices.

::: beginner Why annotations are placed in brackets
In qualitative research, a sigh, laugh or long silence can change what an utterance means. Putting annotations in square brackets keeps them visibly separate from spoken words.
:::

::: expert Special behaviour of [inaudible] and lectures
- Ordinary annotations are inserted *after* any selected text so you never overwrite words by accident. Only `[inaudible]` (or `[onverstaanbaar]`) replaces the selected text and automatically records the time in the recording, for example `[inaudible 12:31]`. It replaces text within one turn only: a selection across a change of speaker is refused, because it would merge the turns.
- A word in brackets that was recognised or imported, or that replaced a word through find and replace (such as `[name 1]`), stays a word with its place in the audio. Brackets you type yourself become an annotation. In an imported transcript so do known annotations such as `[laughs]` and descriptions of more than two words.
- For a lecture or a non-verbatim transcript, built-in annotations start hidden; click {ui:editor.restoreTags} if you want them back.
- Custom annotations and hidden defaults are saved per study (and per interview for standalone interviews outside a study).
:::

::: tip A clean reading version on export
If you later want readable prose for a report or participant without filler words and silences, turn on {ui:export.clean} when exporting.
:::
