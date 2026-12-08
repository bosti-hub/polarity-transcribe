---
title: Find and replace
category: check
order: 60
summary: Search and replace text inside a transcript, match whole words, and turn on spell check.
keywords: find, replace, search, Ctrl+F, Cmd+F, whole words, spell check, spelling
related: check-editor, privacy-pseudonyms, studies-search, ref-settings
---

Find and replace lets you fix a recurring spelling mistake or misheard term across the open transcript in one go.

## Steps

1. Press {Mod+F} or {Mod+H}, or click {ui:editor.find} on the right of the toolbar.
2. Type what you are looking for. The bar immediately shows how many matches exist.
3. Move to the next or previous match with {Enter} and {Shift+Enter} (or click {ui:editor.nextHit} and {ui:editor.prevHit}).
4. Tick {ui:editor.wholeWord} if you want to avoid matching a short word inside longer words.
5. Type the replacement in {ui:editor.replaceWith} and click {ui:editor.replaceOne} (or press {Enter} in that field) to change one match, or click {ui:editor.applyAll} to replace every match in this interview at once.
6. Press {Esc} to close the search bar.

## Spell check and searching a study

- **Spell check.** In {ui:common.settings} under {ui:settings.editorSection}, you can switch on {ui:settings.spellcheck} (off by default). Unknown words are underlined using your operating system's dictionary for the interview language; right-click a word for suggestions.
- **Searching a whole study.** The editor's search bar finds and replaces only in the open interview. To search across every interview in a study, use the study's {ui:library.tabSearch} tab (see [[studies-search]]). That view finds matches and opens them at the right moment, but does not bulk-replace across interviews.

::: beginner Do not use find and replace for pseudonymisation
Use find and replace to fix errors in the wording, not to replace real names with pseudonyms. For names, use the {ui:editor.anonymize} panel instead (see [[privacy-pseudonyms]]): that keeps the original intact while you check against the audio, and also pseudonymises speaker names, titles and notes on export.
:::

::: expert Timing and undo details
- Replacing a word preserves the audio link of the replaced text, so clicking the word still plays the right moment.
- Search is case-insensitive.
- {ui:editor.applyAll} counts as a single undo step: press {Mod+Z} or click {ui:common.undo} in the confirmation banner to revert all replacements at once.
:::

::: tip Leave blank to delete
If you leave {ui:editor.replaceWith} empty, {ui:editor.replaceOne} or {ui:editor.applyAll} deletes the matched text.
:::
