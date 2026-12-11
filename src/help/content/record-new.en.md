---
title: New transcription: what to choose
category: record
order: 10
summary: A guide to the New transcription dialog: conversation or lecture, with or without a study, recording online or bringing in outside work.
keywords: new transcription, new interview, conversation, lecture, presentation, study, bring in, dialog
related: record-import, record-online, studies-setup, export-import-transcript
---

Click {ui:home.new} (or {ui:library.newInterview} when a study is open) to bring new material into the app. One dialog gives you every starting point.

## Steps

1. **Choose a study on the left first (if you use one).** Open a study in the sidebar if this interview belongs to a research project; its language, word list, pause threshold and participant codes are applied automatically. Under {ui:library.all}, the transcription starts without a study.
2. **Pick {ui:library.importKind}.**
   - {ui:library.kindConversation}: for interviews, conversations and focus groups. The app tells speakers apart and starts in verbatim mode (keeping fillers and pauses).
   - {ui:library.kindLecture}: for a single speaker. The app sets speakers to 1 and turns {ui:setup.verbatim} off, producing a clean reading text without fillers or silence tags.
3. **Drop or browse for your recording(s)** in the main box. The app remembers your last choice between the two kinds.
4. **Or pick another route below:**
   - {ui:record.entry} (shown for {ui:library.kindConversation}): record an online call (Teams, Zoom, Meet) or an in-person interview locally ([[record-online]]).
   - {ui:batch.entry}: convert a whole folder of recordings straight to text or subtitle files ([[record-batch]]).
   - Under {ui:library.bringIn}: import a typed transcript via {ui:transcriptImport.entry} ([[export-import-transcript]]), a coding project via {ui:qdpxImport.entryShort} ([[coding-qdpx]]) or a shared archive via {ui:share.import} ([[export-share-zip]]).

::: beginner Conversation or lecture — what is the difference?
For an **interview**, you usually want to know who said what, including hesitations (`[um]`) and pauses. For a **lecture or presentation**, only one person speaks and filler words get in the way of reading. Picking one simply sets those starting defaults; you can still change them on the setup screen.

Not sure whether you need a study yet? You can move any standalone interview into a study later via {ui:home.more} > {ui:library.moveTo}.
:::

::: expert Drag-and-drop shortcuts
- Dropping audio or video files straight onto the start screen (without opening the dialog) treats them as {ui:library.kindConversation}.
- If the {ui:home.new} dialog is open with {ui:library.kindLecture} selected, dropped files immediately get the lecture defaults (one speaker, clean text), and multiple files become separate transcriptions straight away.
- Dropping a `.zip` file shared from Polarity Transcribe onto the start screen automatically runs {ui:share.import}.
:::
