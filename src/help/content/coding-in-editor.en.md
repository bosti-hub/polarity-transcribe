---
title: Coding in the editor
category: coding
order: 20
summary: Select text and apply a code in the editor, with colours, subcodes and passage memos.
keywords: apply a code, label, which code, click, coding, editor, codes panel, select, passage, colour, color, subcode, memo, coder, name
related: coding-what-is, coding-codebook, coding-llm, check-editor
---

You code an interview right in the editor, next to the recording. Coded passages are lightly tinted in the transcript and stay anchored to the audio time, even if you fix a typo later.

## Steps

1. Open an interview and click the {ui:coding.title} panel on the right.
2. Add a code in the box above the list of codes and click the plus button ({ui:coding.add}), if your codebook is still empty.
3. Select a stretch of text in the transcript. The app automatically expands your selection to whole words.
4. Click {ui:coding.pick}, which appears next to your selection, and pick a code (the codes are in codebook order; type to search, or type a new name to make that code at once). You can also click **+** next to the code in the panel. The first time you code, the app asks for {ui:coding.askTitle}. Enter your name and click {ui:coding.askSave}, or choose {ui:coding.askSkip}.
5. Click a code's name to expand it. There you can edit its {ui:coding.name}, {ui:coding.description}, {ui:coding.color}, {ui:coding.memo} and {ui:coding.under}, and see all {ui:coding.passages}.
6. Hover over coloured text to see which code(s) are on it. Click in the text and the code of that passage opens in the panel, the passage is outlined and the whole coded stretch lights up in the text. With several codes on the same text, click again: each click opens the next one.
7. Click a passage in the panel to jump to it and play the recording from that moment.
8. Click the memo icon ({ui:coding.passageMemo}) next to a passage to write a short note on that specific passage, or the cross ({ui:coding.removeCoding}) to remove the coding.

::: beginner One passage, several codes
You can code the same piece of text as many times as you need, with different codes. The background tint in the transcript shows that a code is attached. If the colours feel distracting while reading, switch off {ui:coding.show}, at the top of the panel under {ui:coding.moreTools}. Your codings stay saved.
:::

::: expert Subcodes, studies and several coders
- **Quick subcode:** type `Main code / Subcode` in the new-code box. `Subcode` is placed straight under `Main code`, which is made too when it does not exist yet. Without spaces around the slash (`Work/home`) and no main code of that name, it is one code name.
- **Inside or outside a study:** in a study, all interviews share one codebook. Outside a study, codes belong to that interview only; if you move it into a study later, its codes are automatically added to the study's codebook.
- **Coder name:** your name is stored with every coding and can be changed later in {ui:common.settings} under {ui:settings.coderName}.
- **Several coders in one interview:** once more than one coder has coded an interview, {ui:coding.showOf} appears under {ui:coding.moreTools}, so you can filter by one coder or show {ui:studyCoding.allCoders}.
- **Without a recording:** you code an imported transcript without a recording just as precisely, on the words you select. Only listening along has to wait until you link the recording; your codes then stay ([[export-import-transcript]]).
:::
