---
title: Importing or linking your own transcript
category: export
order: 40
summary: Bring in a transcript you typed yourself (.docx, .txt, .md) or a REFI-QDA project (.qdpx), and optionally link it to its recording.
keywords: import transcript, corrected version, read back, word, docx, txt, md, sync, synchronise, link recording, qdpx, refi-qda, maxqda, atlas.ti, nvivo
related: coding-qdpx, coding-two-coders, record-new, export-formats
---

Already typed an interview yourself, edited it in Word or coded it elsewhere? Bring it into the app to keep editing, pseudonymising or coding — with or without the recording.

## Steps: importing a transcript

1. Click {ui:home.new} (or {ui:library.newInterview}) and choose {ui:transcriptImport.entry} under {ui:library.bringIn}.
2. Click {ui:transcriptImport.choose} and pick a `.docx`, `.txt` or `.md` file. The app immediately shows the detected turns and speakers.
3. Check the name and language, then choose {ui:transcriptImport.withoutAudio} or {ui:transcriptImport.withAudio} (and pick the recording via {ui:transcriptImport.chooseAudio}).
4. Click {ui:transcriptImport.run} (or {ui:transcriptImport.runSync} to continue to setup).

## Linking a recording later

You can link a recording to a text-only transcript later. Open it in the editor, click {ui:transcriptImport.linkAudio} in the top banner, pick the recording and start transcription. Your text, speakers, codes, quotes and progress marker stay intact; only the word timings come from the recording.

## Reading back a version corrected in Word

Exported an interview from the app and corrected it in Word? Read that version back into the same interview, for example before you start coding.

1. Open the interview in the editor, click {ui:home.more} at the top right and choose {ui:corrected.menu}.
2. Pick the corrected file (`.docx`, `.txt` or `.md`). The app shows how many turns it read and how many of the words it found in the current text.
3. Click {ui:corrected.run}.

From then on the corrected text leads: its words get the recording's times, so listening along keeps working. The export's heading (title, date, speakers) is skipped, and so are turn numbers and timestamps, also in an export without speaker names. If you cut off the start or end, that part leaves the text; the recording stays whole. Speakers are matched by name, and otherwise by who said those words. A line that starts with the name of one of the interview's speakers and a colon is that speaker's turn, also when they speak only once or have a long name. Lines before the first turn are not read in; the app shows which ones. If you exported with pseudonyms, placeholders such as `[name 1]` become the real names again in your own copy. A placeholder that stands for more than one name or detail (such as `[date]` for every date) is looked up at the same place in the current text; if that does not say for certain which one it was, the placeholder stays and the app lists it, so you can replace it yourself.

The previous text is kept. Click {ui:corrected.undo} in the message, or later {ui:corrected.undoMenu} in the same menu. Codings and quotes stay on their times; codings on a part you cut are reported.

## Importing a REFI-QDA project (.qdpx)

1. Choose {ui:qdpxImport.entryShort} under {ui:library.bringIn} (or click {ui:qdpxImport.button} in a study, at the top of {ui:library.tabCoders} or in {ui:library.tabCodes} under {ui:codebook.more}).
2. Click {ui:qdpxImport.choose} and pick a `.qdpx` file from ATLAS.ti, MAXQDA, NVivo, QualCoder or this app.
3. Check how each text document matches an existing interview, or choose {ui:qdpxImport.asNew} or {ui:qdpxImport.skip}. If other coders are present, choose whether to keep them separate (see [[coding-two-coders]]) and click {ui:qdpxImport.run}.

::: beginner How should my transcript be formatted?
Put the speaker and a colon at the start of each turn (`I: ...`, `R02: ...`). Timestamps (`Interviewer [00:01:23]: ...` or `Interviewer: [00:01:23] ...`), f4/MAXQDA times (`#00:01:23-4#`), bold Markdown labels and Word tables with time, speaker and text are also recognised. Lines before the first turn go to {ui:interview.notes}. In Word files with tracked changes, deleted text is ignored and moved text counts once, at its new place.
:::

::: expert Syncing and .qdpx import limits
- **Syncing:** the app transcribes the recording normally (taking the usual time) and then matches your words to the recording's timings. Unmatched words get times between their neighbours; long missing stretches (30 s and 40+ words) are reported but never inserted. Re-transcribing later re-aligns your current text. Until it is linked, the app keeps your typed text apart so the transcription cannot overwrite it; after that it is only in the transcript, also when you share the interview. A passage you delete later or a name you replace is not left behind anywhere.
- **REFI-QDA (`.qdpx`):** only text documents are imported (PDF, audio, video and images are skipped). Codes with the same name are merged; exported annotation codes like `[laughs]` are skipped. Importing `.qdpx` back has been tested with this app's own files, not yet by hand with NVivo, ATLAS.ti or MAXQDA (see [[coding-qdpx]]).
:::
