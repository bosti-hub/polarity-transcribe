---
title: Glossary
category: reference
order: 20
summary: Plain-language definitions of the terms used in Polarity Transcribe, in alphabetical order.
keywords: glossary, terms, jargon, verbatim, dresing, jefferson, pseudonymise, codebook, kappa, qdpx, diarisation, whisper
related: start-what-is, coding-what-is, privacy-pseudonyms, export-formats
---

Here are the terms you will encounter in Polarity Transcribe and while preparing research interviews.

## Terms from A to Z

| Term | Meaning |
|---|---|
| **Annotation** | A note in square brackets for non-spoken behaviour or remarks, such as `[laughs]`, `[sighs]` or `[inaudible 12:31]`, inserted from the {ui:editor.tags} panel. |
| **Anonymising and pseudonymising** | **Pseudonymising** replaces names and identifying details with placeholders (such as `[name 1]` or `P01`) while a separate key keeps the link. The app pseudonymises via rules in {ui:editor.anonymize} (applied on export). Full **anonymising** means re-identification is no longer possible; pseudonymised data is still personal data under the GDPR. |
| **Batch transcription** | Using {ui:batch.title} to turn a whole folder of recordings into text or subtitle files in one go, without keeping them in the library (unless you choose to). |
| **Code** | A label you attach to a passage during qualitative analysis to group a theme or topic (see [[coding-what-is]]). |
| **Codebook** | The shared list of all codes (with descriptions, colours, subcodes and memos) in a study, managed on the {ui:library.tabCodes} tab. |
| **Cohen's kappa** | A measure of agreement between two coders corrected for chance, shown on the {ui:library.tabCoders} tab. Around `0.6` or higher is commonly taken as sufficient (see [[coding-two-coders]]). |
| **Diarisation (telling speakers apart)** | Automatically determining who speaks when: from separate microphones, from sound direction with two microphones, or by voice on a single recording. |
| **Dresing & Pehl** | A common pause convention on export: `(.)` for about 1 second, `(..)` for 2, `(...)` for 3 and `(5)` for longer pauses in whole seconds. |
| **Filler word** | Hesitations such as `[um]`, `[uh]` or `[hmm]`. Kept in a verbatim transcript and removed in the {ui:export.clean}. |
| **Focus group** | A group discussion with several participants. On {ui:setup.title}, choose {ui:setup.group} and set the number of people (4 to 8, moderator included). |
| **Jefferson / GAT** | A pause convention on export that writes silence length in tenths of a second in parentheses, such as `(3.5)`. |
| **Memo** | A short research note on a code ({ui:coding.memo}), on a coded passage ({ui:coding.passageMemo}) or on an interview ({ui:interview.notes}). |
| **Participant code** | A pseudonymous label for an interviewee, such as `P01`, `P02`. Set the prefix per study in {ui:library.studySettings}. |
| **Pause threshold** | The minimum silence length ({ui:setup.pauseThreshold}) from which the app inserts a pause tag such as `[silence 3.5s]`. Applied during transcription. |
| **Pseudonym key** | A separate CSV file (via {ui:studyExport.keyTitle}) listing which real name became which replacement. Always store it separately from your transcripts. |
| **Reading version** | Export option ({ui:export.clean}) that leaves out filler words (`[um]`), silences and short listener responses for a cleaner text. Annotations such as `[laughs]` stay in. |
| **REFI-QDA (.qdpx)** | An open exchange format (`.qdpx`) for moving studies, transcripts, participant attributes, codes and coded passages between analysis programs such as ATLAS.ti, MAXQDA, NVivo, QualCoder and Polarity Transcribe. |
| **Safety track** | A stereo recording where both channels hold the same audio at different volume levels (rather than one speaker per channel). The app detects this automatically on {ui:setup.title}. |
| **Speech model (Whisper)** | The offline speech recognition model that runs on your computer. In {ui:common.settings} you choose between {ui:models.standard} (Whisper large-v3-turbo), {ui:models.light} (Whisper small) and {ui:models.max} (Whisper large-v3). |
| **Study** | A folder-like grouping of interviews from one research project with shared settings, participants, pseudonyms, tags, quotes and a codebook. |
| **Subcode** | A code placed one level beneath a main code in the codebook. |
| **Turn (paragraph)** | One uninterrupted block of speech by a single speaker. Press {Enter} to split a turn and {Backspace} at the start to merge it with the previous one. |
| **Uncertain word** | A word highlighted in yellow where speech recognition was unsure. Press {F8} to jump to the next one; adjust sensitivity with {ui:settings.doubtThreshold}. |
| **Verbatim** | A word-for-word transcript that keeps hesitations (`[um]`), repetitions and measured silences. Controlled by {ui:setup.verbatim} on {ui:setup.title}. |
| **Voice print** | A list of 256 numbers summarising how the interviewer's voice sounds (not an audio recording). Only created if you turn on experimental voice recognition for a study; biometric personal data. |
| **Word list** | A list of names, places and jargon that helps speech recognition with spelling: per interview ({ui:setup.glossary}), per study and globally in {ui:settings.wordList}. |
