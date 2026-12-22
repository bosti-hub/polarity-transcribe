---
title: Creating pseudonyms
category: privacy
order: 10
summary: Replace names and identifying details on export using study-wide rules, a guided check and a separate pseudonym key.
keywords: pseudonyms, pseudonymise, anonymise, names, find automatically, key, privacy, GDPR
related: privacy-overview, quotes-make-export, export-formats, coding-llm
---

In the {ui:editor.anonymize} side panel you create replacement rules for names and other identifying details. The original transcript stays intact in the app for proofreading; rules are applied when you export.

## Steps

1. Open the {ui:editor.anonymize} panel on the right.
2. Optionally select a name in the text first (up to five words), then click {ui:editor.addRule} under {ui:editor.anonStudy} (for all interviews in the study) or under {ui:editor.anonInterview}.
3. Enter the original in {ui:editor.find} and its pseudonym in {ui:editor.replaceWith}, such as `[colleague 1]` or `[hospital]`.
4. Jump through matches with {ui:editor.prevMatch} and {ui:editor.nextMatch}. If someone comes up in more than one interview, move the rule to the study with {ui:editor.anonToStudy}: an interview rule does not replace the name in the text of the other interviews. In the codebook and in your own notes and memos, exports apply every rule of the study.
5. Keep {ui:editor.anonShowInText} on to see pseudonyms inline. Hover over one to see the original, or click it to edit the text.

## Finding details automatically

Click {ui:check.start} under {ui:check.title}. The app steps through possible identifying details one by one: capitalised words mid-sentence, terms from your names list, dates, years, long numbers, postcodes, email addresses and phone numbers. For each item you can {ui:check.listen} and choose {ui:check.replace} (with a suggestion such as `[name 1]`), {ui:check.keep} (not asked again) or {ui:check.later}. In a study, {ui:check.studyWide} sets whether your choice applies to all interviews.

The search also looks beyond the text, at what an export or a language model package shows: the speakers' names, the title, the interviewer, notes and tags, quote notes, code memos, and the names and descriptions in the codebook. Such a find comes first, with where it is ("also in: title"). A speaker named "Petra de Vries" is therefore found even when the name is never said. A rule applies in all those places; a speaker named by a role ("Interviewer", "Speaker 2") is not reported.

## Saving the pseudonym key

Inside a study, open the {ui:home.more} menu next to the study in the sidebar and choose {ui:studyExport.keyTitle}. This saves a CSV with original, replacement, scope and count.

::: beginner Why does the original stay in the app?
While listening back, you still hear the real names. Keeping the original intact makes proofreading easy. When exporting (with {ui:export.anonymize} on—the default) or making a language-model package, the app replaces all terms across text, speaker names, titles and notes.
:::

::: expert How matching works
- Matching is case-insensitive and whole-word (including multi-word names, also with a filler, pause or note between the words: "Jan [uhm] de Vries"). The longest rule wins and replacements are never matched again.
- Spelling variants (such as "Jan" and "Jan's") need separate rules.
- {ui:check.title} uses text rules and cannot catch everything: always read through the transcript yourself.
:::

::: privacy Audio and the key
Audio recordings are not pseudonymised (only in [[quotes-make-export]] can you bleep pseudonyms and disguise voices). Always store the exported pseudonym key separately from the transcripts.
:::
