# Roadmap

Polarity Transcribe is meant for qualitative research: a study with a series of interviews that
have to be transcribed verbatim, checked, anonymised and handed over to analysis software. This
roadmap follows that workflow. It comes from a review against comparable tools (MacWhisper,
noScribe, aTrain, f4x, Amberscript, Happy Scribe) in November 2026.

Guiding principles: everything stays offline, the app adapts to the computer and the recording by
itself, and it prepares data for analysis software rather than becoming one.

## 0. Release-ready

- FFmpeg bundled with the installers: done (7.1.5, audio-only, LGPL, signature-checked source
  pinned by SHA-256; Windows installer tested on a PC without FFmpeg).
- First run of the GitHub release workflow; signed update packages (updater key in GitHub secrets).
- macOS build tested on Apple Silicon: done (November 2026, Apple M5, macOS 26). Tests pass,
  transcription runs on the GPU through Metal (about 11x real time end to end), the DMG with
  the bundled FFmpeg builds and is ad-hoc signed. See the macOS notes in BUILDING.md.

## 1. Studies and interviews (done, November 2026)

- Studies that hold interviews and participants, with study-wide defaults (language, names and
  terms, pause threshold, speaker labels, participant codes, tags, participant attributes).
- Interview details: participant, date, interviewer, tags, notes, review status
  (to check, checked, anonymised, done).
- Speakers named automatically by role (interviewer / participant code).
- Several recordings at once, each its own interview; a transcription queue ("Transcribe all").
- Recordings that are not interviews, such as a lecture or presentation: "New transcription"
  opens an import dialog for audio or video that asks the kind of recording, and one speaker
  skips telling voices apart (done, November 2026).
- Participants table with attributes, exportable as CSV.

Several participants per interview (focus groups) are supported. After a restart the queue is
not resumed by itself, but "Transcribe all" picks up every interview that is not done yet.

## 2. Export for analysis software (QDA) (done, November 2026)

Done: MAXQDA/ATLAS.ti timestamps, NVivo table, study export (files, participants CSV, original
recordings), REFI-QDA `.qdpx` (validated against the official schema and read back with
pyrefiqda), WebVTT, clean reading version, quote list, PDF through the print dialog (December
2026). Still open: testing the
imports in the analysis programs themselves.

- MAXQDA and ATLAS.ti: timestamps in the `#hh:mm:ss-x#` format (f4 style) at the end of each
  paragraph, so imported transcripts stay linked to the audio.
- NVivo: Word table with time span, speaker and content columns.
- An interview's export can include its trimmed and aligned audio (mono MP3, M4A or WAV, same name); the
  times then count from the start of that file (done, November 2026).
- Export a whole study at once: one file per interview, optionally with the audio, plus a
  participants table (CSV) for document or case variables.
- REFI-QDA project exchange (`.qdpx`): one file per study with all interviews, participant
  variables and tags, readable by ATLAS.ti, MAXQDA, NVivo and others. Test whether the link
  between transcript and audio survives the import.
- Further formats: PDF, VTT, a clean reading version without fillers and pause tags, and a
  quote list (see 6).

## 3. Anonymisation for ethics committees (done, November 2026)

Done as described below, with one change: the rules are applied when exporting instead of
changing the transcript, so the transcript stays complete and checkable.

- One pseudonym list per study, used consistently across all interviews.
- Suggestions: capitalised words, names from the names list, places, numbers and dates. Since
  November 2026 a guided check ("Find automatically") that goes through them one by one
  (replace, keep, later). A local name-finding model (GLiNER x-small, 189 MB) was tested for it
  and left out: on a 2h21 Dutch interview it found no real name that the capitalisation rule
  missed, and its labels (person, place, organisation) were often wrong. See DEVLOG.md.
- Visible replacements (`[colleague 1]`) instead of silent substitutions.
- Anonymisation log, exported separately from the transcripts.
- Original and anonymised version side by side; exports choose which.

## 4. Faster correcting (done, November 2026)

- Auto-rewind of one to two seconds when playback stops; configurable hotkeys (foot pedals send
  key presses).
- Split and merge speaker turns; general find and replace (interview or whole study).
- Dutch spell check in the editor.
- "Checked up to here" marker with progress.
- `[onverstaanbaar hh:mm:ss]` from uncertain stretches with one click.
- A short reply inside the other speaker's turn ("ja, klopt") given to the right speaker as an
  inline `[Name: ja, klopt]` ("Said by…" under a selection), and renaming an interview from the
  editor (done, November 2026).
- Recognition that stops early on unclear audio (far fewer words than speech) is retried with
  beam search; what stays sparse is pointed out calmly in the editor (done, November 2026).

## 5. Transcription conventions (partly done, November 2026)

Done: pause notation at export (own, Dresing & Pehl, Jefferson/GAT), overlap marking with a
microphone per speaker, clean reading version. Still open: non-verbal sounds and splitting a
recording with several conversations.

- Choice per study: true verbatim, Dresing & Pehl, or a clean reading version, all rendered from
  the same transcript.
- Overlapping speech marked automatically when two microphones were used.
- Cleaner speaker turns with a microphone per speaker (done, November 2026, after 0.1.3). Words
  one microphone only heard from the other speaker are removed, down to a single word, a slightly
  different spelling or a garbled stray word. Short reactions ("I can imagine", "wat erg", "ja ja
  ja ja") go inline, and so do listening sounds while the other person is talking. A short answer
  to a question stays a turn of its own. An overlap note is only added while both are really
  talking. Measured in DEVLOG.md.
- Laughter and other non-verbal sounds (small offline sound classifier).
- Split a recording that holds several conversations at the detected change of seats.

## 6. Quotes and search within a study (done, November 2026)

- Highlights and comments in the transcript; a quote list with participant code and timestamp.
- Quote export: numbered, as Word, CSV, text or Markdown, with an audio fragment per quote (MP3,
  M4A or WAV) and optional voice anonymisation: a TV voice (clear and loud, about 80% of words
  still recognised by the speech model) or an irreversible whisper (about 60%), and a beep over
  pseudonymised names, placed by the word timings (done, November 2026). A fault in FFmpeg's
  `vibrato` that made about a third of the voice-anonymised fragments noise or silence is guarded
  against since December 2026 (DEVLOG.md).
- Search across all interviews of a study, with the hit in context and a click to the audio.
- Coding came later (sections 13 and 15): a light version for small studies, including two-coder
  comparison. Full qualitative analysis (networks, word clouds, large teams) still belongs in QDA
  software.

## 7. Credibility (partly done, November 2026)

Done: generated methods paragraph. Still open: validation, citation file and DOI, retention
date.

- Validation on Dutch interview audio: word error rate, filler recall, speaker errors (needs a
  hand-corrected reference).
- Citation file and DOI so the tool can be cited in a methods section.
- Generated methods paragraph and data handling statement per study.
- Retention date per study with a reminder, and a "finish" step that removes audio copies after
  export.

## 8. Batch transcription (done, December 2026)

An advanced side door next to the library, for lectures and other material nobody edits: a
folder of recordings in, one text or subtitle file per recording out.

- One set of options for all files (lecture or conversation, language, glossary); txt, srt, vtt,
  docx and md, several at once; beside each recording or in one folder that keeps the subfolders.
- Every file is a hidden project (`batch: true`) that is deleted as soon as its transcript is
  written, unless "Also keep as interviews" is ticked. Leftovers after a crash go at the next
  start; an existing output is skipped by default, so running the same folder again carries on.
- Interviews queued meanwhile go ahead of batch files; stopping a batch file leaves them queued.
- One file waits decoded in the queue while the one before it is transcribed, so imports overlap
  the work and only two files' audio is on disk at a time.

## 9. More interview languages (done, December 2026)

From a comparison with Amberscript (90+ languages) in December 2026. Whisper large-v3-turbo knows
about 99 languages; the app now offers 30 of them.

- Only languages written from left to right with spaces between words: the transcript is built
  from words, and the editor and exports assume that direction. Chinese, Japanese and Thai (no
  spaces) and Arabic, Persian, Hebrew and Urdu (right to left) need their own work and are left
  out for now.
- Languages where Whisper large-v3 makes clearly more mistakes (a word error rate above about 10%
  on FLEURS) are marked "less reliable" in the list, with a word on what that means.
- The spoken language is checked against all 30, so an interview set to the wrong language
  switches to the one spoken, as Dutch and English already did.
- Filler words, listening words and short reactions for German, French, Spanish and Italian, with
  a verbatim primer; other languages keep only the common fillers ("uhm", "hm").
- For an interview in another language, tags, annotations and default speaker names are in the
  interface language, fixed when the language is chosen (`tagLanguage`), and kept when the app
  switches the language after listening.
- "Find automatically" skips German nouns after an article or determiner.
- Still open: right-to-left languages (Arabic is asked for most), testing on real interview audio
  in each language, and spell check dictionaries beyond what the operating system has.

## 10. Recording (online) interviews (done, December 2026)

From the same comparison: Amberscript sells a meeting recorder (Amber Notes) with a bot that joins
the call. Here the interview is recorded on the researcher's own computer instead — either an
online call on two separate tracks (microphone and computer sound, so interviewer and participant
are told apart by track instead of by voice) or an in-person interview in the same room
(microphone only, separated by voice).

- "Record an (online) interview" in the New transcription dialog: mode switcher (Online call vs.
  In the same room), name, language, microphone (default: Automatic, following OS default changes),
  Bluetooth call-quality warning with one-click switch to the built-in mic, free disk-space
  warning, and a recording test with live bouncing meters.
- Automatic system-audio capture without an output picker on macOS 14.6+ (direct Core Audio Global
  Process Tap, avoiding cpal's duplex-device bug and excluding virtual audio-router relay apps)
  and Windows 10/11 (Multi-Role WASAPI Endpoint Loopback across both `eConsole` and
  `eCommunications`, keeping virtual microphone cables like VB-Cable/OBS isolated from computer
  sound). Core Audio is linked weakly so the app still starts on macOS 13.
- Segment-based recording with automatic hot-swap and failover: each track writes numbered 16-bit
  PCM segments and arrival times to disk, opens a new segment automatically on default-device
  changes, disconnects (falling back to the default device), sample-rate changes (Bluetooth
  A2DP ↔ HFP), microphone stalls, or live manual mic switching, and updates `recording.json`
  atomically. Sleep is blocked while recording (`keepawake`).
- At stop (or crash recovery at next launch), `render` lines up every segment onto one 48 kHz AAC
  file, correcting clock drift and gaps. If the computer-sound track stayed silent, the interview
  automatically falls back to single-channel speaker diarisation instead of splitting an empty
  channel.
- Speaker-bleed lag compensation (`estimate_bleed_lag`) keeps delayed webcam/speaker bleed out of
  the interviewer's transcript turns, and a static, peak-safe linear gain (`online_playback_gains`,
  capped at `-6 dBFS` robust peak / `-1.4 dBFS` max sample, never applied to imported files and
  with no dynamic ducking) lifts quiet USB microphones alongside loud computer audio.
- Still open: macOS Global Process Tap hand testing on real Mac hardware, several people on one
  side of an online call (not yet split by voice), and a pause button.

## 11. Focus groups (done, December 2026)

Amberscript does not limit the number of speakers (although reviews say it puts four or more under
one label). The app told at most three apart on one recording.

- "Group" next to 1, 2 and 3 speakers in the setup, with 4 to 8 people; the editor has eight
  speaker colours.
- Voice clustering takes up to eight speakers. The attribution is only refused when no two of the
  voices differ (one person's voice split up); two participants who sound alike no longer make
  the whole attribution fail.
- The direction of the sound (a stereo recorder) is only used for two or three speakers.
- Counting the speakers automatically was built and dropped: on a real two-person interview it
  counted four, because one person's voice falls into "modes" as different as two people. The
  researcher knows how many people took part. See DEVLOG.md.
- Still open: testing on a real focus group recording (only synthetic voices were available), and
  several people on one side of a recorded online call.

## 12. Smaller improvements (December 2026)

From the same comparison (Amberscript has a custom dictionary in every plan).

- **My word list** in Settings: the researcher's own names and terms, given to every
  transcription after those of the interview and the study. "Add to word list" next to "Said
  by…" for a selected name or term puts it in the study's names and terms (or the personal list
  outside a study).
- **Subtitles** follow common broadcast rules (Netflix-style): at most two lines of 42 characters,
  balanced line breaks preferring punctuation, 1 to 7 seconds per cue, at most about 20
  characters a second (a cue is lengthened into the silence after it, or split), and 80 ms
  between cues. Burning subtitles into a video is left out: the bundled FFmpeg has no video codecs.
- **Print / PDF**: the transcript as a printable page (header, turns, timestamps, numbering,
  pseudonymised and clean versions as for Word) through the system's print dialog, which saves a
  PDF on both systems. No PDF library or embedded fonts, so every interview language prints with
  the system's fonts. Needs the `core:webview:allow-print` permission on macOS. Not yet tried in
  a packaged build. A CSV per turn already existed; RTF is left out (Word opens DOCX).
- **Watch a folder** (instead of Amberscript's Zapier and cloud-drive links): while the app is
  open it looks at a chosen folder every 15 seconds; a new recording whose size has stopped
  changing (a sync may still be writing it) becomes an interview in the chosen study, and goes in
  the transcription queue if asked. What was in the folder when it was chosen stays put; taken
  files are remembered, so a deleted interview does not come back.
- The terms given to the recogniser now fit its prompt: Whisper reads at most 224 prompt tokens
  and silently drops the start of a longer prompt, which is where the terms were. The most
  specific terms (interview, then study, then personal) are kept, up to about 330 characters.

## 13. Coding for small studies, with any language model (done, December 2026)

For master's theses and other small studies (5 to 20 interviews, one coder), so the work from
recording to coded passages can stay in one app. It reverses the old principle "coding belongs in
QDA software" on purpose, with a fixed limit on what comes (see "Deliberately not" below).

- A codebook per study (or per interview outside a study): name, description, colour, memo.
- Coding the selected text; coded passages are anchored in audio time, so they survive edits.
- Per code, its passages in the interview, with a click to the audio.
- Coding with a language model of the researcher's choice, by copy and paste: a pseudonymised
  package (instructions, codebook, numbered fragments; whole or in parts of 15 minutes, since
  some Copilot versions mainly read the start of a long text), and the answer read back as
  proposals. Pseudonymisation is applied always and confirmed before copying. The answer names
  fragments by number, so a model cannot misquote; a lenient reader takes tables, bullets,
  semicolons and ranges, and says which parts have no answer yet. Tested with three models of
  different size (docs/research/2026-12-coding-editor-copilot.md, section 5).
- In the study: every passage per code, a code × interview matrix (with a note that a count is no
  evidence), both as CSV; the REFI-QDA export carries the codebook and the coded passages.
- Deliberately not: networks, word clouds, automatic coding without review, team servers.
  (Two-coder comparison and Cohen's kappa were added in section 15.)

## 14. Transcripts and projects made elsewhere (done, December 2026)

For students who transcribe by hand or correct in Word first, and for coding started in other
software.

- Import a typed or corrected transcript (.docx, .txt, .md): speakers from labels before a colon
  (a label must occur twice, or look like a code such as "R02", so a heading line like
  "Interviewer: name" is not taken for a turn), times when written, the heading as notes.
- Without the recording: an interview to read, edit, pseudonymise and code.
- With the recording: transcribed as usual, then the typed words get the recogniser's times by
  aligning the two texts word by word (unique words as anchors, longest run in order, small tables
  in between; unique word pairs or a band along the diagonal for text that repeats itself). A
  recording can also be linked later; codings, quotes and model packages move to the new times.
  Transcribing again links the current text again (`manual.json`).
- Read a corrected version back into the same interview (editor, More actions): the exported and
  corrected text takes the place of the current one and gets its times by the same alignment.
  The export's heading is skipped (by Word style, else by its "Datum:"/"Duur:" lines), turn
  numbers are dropped, placeholders of a pseudonymised export become the names again, and
  speakers are matched by name, else by who said the words. A cut start or end leaves the text;
  codings stay on their times (those that no longer fall on text are reported). The previous
  text is kept in `before-import.json` (not shared) so the import can be undone.
- Import a REFI-QDA project: codebook into the study, coded passages placed on the matching
  interviews by aligning the project's text with the transcript (robust to pseudonyms and a clean
  reading version), other documents as interviews without a recording.
- Not yet: PDF or picture sources, memos (NoteRef) beyond a passage's description, and a .qdc
  codebook on its own.

## 15. Coding essentials: subcodes, queries, two coders (done, December 2026)

What a small study cannot do without, kept small:

- Subcodes: one level under a main code (deeper levels from other programs go under the main code
  with the levels in between in front of the name). In the prompt for a language model as
  "Main / Sub"; in REFI-QDA nested both ways.
- The study's coding in three tabs: Codes (the codebook, managed for the whole study), Analysis
  and Coders; the coder's name is asked once on first coding and kept in Settings; short
  explanations the first time; "Code with a language model" also from an interview's ⋯ menu.
- Analysis in the study's Analysis tab: a matrix per interview or per participant attribute, codes
  that occur together (code × code), queries (code with or without another code, by participant
  attribute, by word), and an overview of how often and in how many interviews each code occurs.
  Two coders' overlapping passages of the same code count once.
- Two coders: a coder's name with every coding; REFI-QDA carries it both ways (one user per coder),
  so coding work is exchanged as a .qdpx file. Compare per fragment (the same turn pieces as in a
  package for a language model): agreement, Cohen's kappa and positive agreement, per code and
  overall; settle each difference (keep for both, or remove), then merge into one coding.
- A language model as second coder, or as a third opinion on the differences (YES/NO with a
  reason per fragment and code), both by copy and paste and always pseudonymised.
- Not: networks, word clouds, Krippendorff's alpha or more than two coders at once (compare two
  at a time), team servers.

## 16. Manual, tour and the Microsoft Store (December 2026)

- A manual in the app: Markdown topics per language with search (interface labels included),
  a Beginner or Experienced level, contextual "?" links and a six-slide first-start tour
  ([HELP-AUTHORING.md](HELP-AUTHORING.md)).
- Windows through the Microsoft Store: an MSIX package next to the installer, signed by the
  Store, so a Store install shows no SmartScreen warning. In it the app leaves updating to the
  Store. Its data folder is the real one (write virtualisation off), shared with the installer
  build and kept when the app is uninstalled; only one copy of the app runs at a time. Tried
  locally on Windows; not yet submitted (STATUS.md, "Launch of 1.0"). Version 1.0.0 from here on.
- Store listing texts (English and Dutch) and screenshots: [STORE-LISTING.md](STORE-LISTING.md).
- Test builds: the release workflow started by hand keeps the installers and the Store package
  as artifacts and makes no release.
- Coding with a language model, after testing with students' eyes: proposals in the colour
  their code will keep (not grey, which looked like an error); open coding asks for 3 to 7
  main codes (`Main / Sub`, a missing main code is made on accepting) because a flat list of a
  dozen codes is hard to oversee, while regrouping stays the researcher's step; accepted
  proposals stay in a layer per round, like layers in an image editor: a layer can be hidden
  (to compare with the own coding), merged into the own coding on purpose, or deleted at any
  time until then (keeping it removable was the point after the first test, where "keep" made
  the undo disappear); and a log of every package shared and answer read, exported as text for
  the methods section. Code colours follow the hierarchy: ten families evenly spread in OKLCH
  (equal lightness and chroma, so none shouts), main codes get the family furthest from those in
  use, subcodes stay in the family but shift a little in hue as well as lightness (lightness alone
  disappeared in the 12% tint behind coded text). Stored in the same colour number, so older
  projects need no conversion; subcodes from before are recoloured once when opened. Rounds
  "kept" in the first test build go back into their layer once. The package names the method in
  one sentence (inductive for open coding, deductive with a codebook), asks for 3 to 7 main codes
  (five was tight next to a cap of 12 codes) and lets the model mark doubtful fits ("Twijfel:"),
  shown as such and kept in the memo: deciding on edge cases is where the researcher's judgement
  matters most (Peters and Zörgő on coding decisions). The prompt stays short on purpose: smaller
  models lose the answer format when the instructions grow. No mention of a particular university.
- Seeing which code is where (students could see a colour but not which code it was): hovering
  coloured text shows a label with the code(s) there (`Main / Sub`, and whether it is a proposal,
  in the model's layer, or whose); with the Codes panel open, clicking it opens that code in the
  panel, outlines the passage and draws the whole coded stretch stronger in the text. In the Codes
  panel, selecting text offers "Apply a code…" (a picker with the codes used last on top, a filter,
  and a new name made at once) instead of "Said by…", which belongs to editing turns. The
  language model dialog remembers the pseudonymisation confirmation for exactly the same
  pseudonymised text (a fingerprint in local storage; a changed text or rule asks again), and
  shows per part whether it was copied and whether its answer was read in (green), with the next
  part marked. With several codes on the same text, each click opens the next one, and the
  passage opened is drawn with a thicker ring than the others at the cursor. The label is as
  wide as the code names need.
- Smaller fragments for language model coding (see DEVLOG): long turns are cut into one to three
  sentences instead of about 60 words, the package asks to code sparingly, and the same code on
  fragments that follow each other becomes one passage. Before, a model that coded three
  sentences of one block with three codes put all three on the whole block.
- Deleting a language model layer also takes the codes that round made out of the codebook when
  nothing uses them any more: no other layer, no own coding and, in a study, no other interview
  (read when the layer is deleted; if one cannot be read, the codes stay). Codes the researcher
  made always stay. Before, inside a study, they all stayed, which left a cluttered codebook.
- "Delete all codes" in a study's codebook, to start the coding again (for example before
  importing someone else's work): the codebook, every coding and the waiting proposals in all
  its interviews go; transcripts, quotes and the model log stay. Confirmed twice, with "Export
  first" in the first step.
- The codebook as a document to write results with (Codes tab, "Codebook as a document…"): Word
  or Markdown, an overview of the main codes with their subcodes, then per code its description,
  memo and use (passages and interviews, also with the subcodes counted), with no passages, three
  examples from different participants, or all coded passages. Pseudonymised by default.
- The codebook alone as a REFI-QDA codebook (.qdc, Codebook.xsd 1.0, same dialog): codes,
  subcodes, descriptions with the memo, colours. ATLAS.ti reads a .qdpx only as a new project
  (start screen, Import Project); inside an open project it only imports codebooks (.qdc, .xlsx).
- QDPX after a first test in ATLAS.ti: annotations such as [lacht] stay in the text but are no
  longer codes (ATLAS.ti listed "laughs" and "short pause" next to the real codes), and the
  interview's duration is no longer a document variable (ATLAS.ti makes a document group of every
  variable value, so "Duur (min)::28.8"). Participant, date and interviewer stay.
- Merging codes: tick codes in the study's codebook and "Merge…", or "Merge with…" on a code in
  the editor's Codes panel. The researcher picks the code that stays (default the most used) and
  may rename it. Codings and waiting proposals move in every interview of the study; passages of
  the same coder and speaker that then overlap become one; descriptions and memos of the merged
  codes go under the target's with a dated note; subcodes move under the target (or its main
  code). Undo from the toast (toasts with an action stay 10 s). A fill-in round skips parts
  without open fragments.
- Reading a model's answer: the interviewer's fragments in a range are no longer counted as lines
  not read, and one code over an answer with a short interviewer turn in it ("mm-hmm") is one
  passage, not several. Each package part has a reference (PT-3F7A-1) that the model repeats; an
  answer pasted into the wrong interview is recognised by it and not read in.
- One codebook for the study, so the interview coded first does not shape it. In the model dialog,
  a study with codes can be coded "Open, codebook not fixed yet" (open coding; the choice is kept
  per study and the round is marked). "Build codebook…" in the study's codebook makes a package
  with no transcript text: each code (numbered C01…) with its description, its use per interview
  and up to three of the model's reasons, pseudonymised. The model proposes 3-7 main codes with
  neutral names and a description (when to use, when not) and assigns every code to one new code.
  The answer is shown as the new tree with where each code comes from; codes left out that are in
  use stay, unused ones go. Applying keeps the most used code of each group (its id and codings),
  renames it, moves it under its main code and merges the others into it in every interview in
  one pass; old descriptions and memos go to the memo with a dated note (and the model). Undo from
  the toast. `lib/codebookBuild.ts`, tested.
- The answer is read tolerantly: the model's own ids for new codes (N01, N01a, 1.2, or none), a
  separate subcode column, the main code from an id prefix or from indentation, markdown tables
  and tab-separated text copied from a chat, lists, and assignments as `C01 | name`, `C01 → name`,
  `C01-C03 | name`, with the old label in between, with the new code's id, or "none" words. The
  build dialog has three steps (package, answer, check) that advance on copy and paste; the check
  step lists in a few lines whether the answer is complete (codes and themes, existing codes
  placed, descriptions, lines not read, the end marker) and applying an answer without any
  description needs a tick. An answer whose codes are already the codebook is recognised: its
  descriptions can be taken over, filling empty ones and optionally replacing others.
- A codebook log per study (`Study.codebookLog`, at most 2,000 events): `update_study` compares
  the old and new codebook and logs codes added, removed, renamed, moved and described (typing a
  description is one event per 30 minutes); merging, building (with the package and the model's
  answer), taking descriptions, a .qdpx import, deleting all codes and Undo log one explicit event.
  "Log" on the codebook shows it per day and saves it as Markdown. `crates/core/src/study.rs`,
  `lib/codebookLog.ts`, `screens/StudyCodebookLog.tsx`.
- The study's codebook as master and detail: a compact tree (one line per code, usage, a mark for
  a missing description; search and "without description" / "unused" filters) and the selected
  code on the right. Ticking codes gives "Move to" a main code (or to main code) and "Merge…"
  together; no drag and drop, which the web view does not deliver reliably on Windows. The toolbar
  is a summary, "Build codebook…", "Log" and a "More" menu (exports, .qdpx import, delete all).
- Coding the whole interview with the codebook asks for codes of more themes on one fragment (at
  most three; "Not for …" in a description does not rule out a code of another theme), a new line
  as soon as another subject comes in, and a last pass through every code. Open coding and filling
  in keep at most two codes and whole ranges.
- New codes while coding with the codebook: allowed, but rarer and never unseen. The instructions
  say the codebook is fixed: a new code only when a substantial part of the interview fits no
  code, at most 1/2/3 per part (focused/normal/broad, was 3/5/8), and between an existing code and
  a new one the existing one with "Doubt:". Each code now has the time it came into the study's
  codebook (`createdAt`, set by the backend; for older codes the last "added" entry in the
  codebook log with its full name). Step 4 of the codebook card lists, per interview, codes that
  came in after it was coded with the codebook and that another interview uses: merge with an
  existing code, checked, or leave it (both logged, with Undo).
- The interview list shows how far each interview's coding is, next to the researcher's own
  status: coded openly, codebook to finish, coded with codebook, or just coded (by hand or filled
  in; when that is finished only the researcher knows). The app derives it from the rounds, the
  model log and the codings; it is not a fifth status. A codebook round whose layer was undone no
  longer counts as complete, so step 5 can no longer offer to take the open layer away after it.
- The ZIP for Polarity Transcribe is also a choice in both export dialogs (study and interview):
  the fourth card under Analysis software, with what it holds and that it is not pseudonymised;
  students look for "a copy of my work" under Export. (First a tab of its own, easy to overlook.) Deleting a study with its interviews asks a second time, with
  a button to save that ZIP first. Dialog footers wrap instead of pushing a button out of the box.
- Coding again with the codebook replaces the open coding, as a researcher coding by hand would
  code everything again once the codebook is fixed. Each model round's layer is whole in itself:
  an answer line is only "read before" when the same round or the researcher's own coding has it,
  no longer when another model round's layer does (that left the newer layer with holes, and
  undoing the older one would have left passages uncoded). A round over the whole interview with
  the codebook is marked `complete`. Step 5 of the codebook card, once such a round is finished
  (all parts answered, no proposal waiting, something accepted), offers per interview to take away
  the layers of the model rounds before it: with the counts first, the researcher's own and
  changed codings untouched, the codebook untouched, logged in the interview's model log, and Undo
  in the toast. Rounds made before the flag existed are never taken for complete ones. The stored
  shapes are now tied together: `src/lib/fixtures/stored.json` has every field, the Rust tests
  round-trip it, and `stored.test.ts` does not compile when a stored TypeScript type has a field
  the file lacks.
- The code matrix in Word marks each code with a dot in its colour drawn as a small picture
  (`dotPng`), not a ■ character, which showed as an "n" where the reader's fonts lacked it.
  Undoing a model round no longer removes a code it made once that code has a description or a
  memo: after a codebook build the open round still "made" most codebook codes.
- Answers bound to their package. A package for building the codebook and one for a third
  opinion carry a reference (`CB-7F3A2C`, `TO-…`) made from what they number, and the numbering
  of the last packages is remembered (`lib/packageRef.ts`). An answer is read with the numbering
  of its own package; one to an unknown package, one naming numbers its package did not have,
  one whose numbers contradict the names (an existing code sent away from the same code in the new
  codebook), an untagged one after the codebook changed, and one applied before, are not carried
  out. A third opinion whose line names another code than its difference is skipped. A model's
  answer for an interview without a reference needs a tick that it belongs to that interview. A
  model's code name only means an existing code when it is that name (a remark in brackets
  aside), no longer a code it merely starts like. A .qdpx passage is only placed when at least
  half of its words are found, close together. Rounds now keep their fill-in fragments, scope,
  extra instruction and "fresh" mark through a save (they were dropped by the backend), with a
  test that every field the interface writes into a study or an interview's extras comes back.
- A step card on the codebook of a study with two or more interviews: code openly, build, check
  the descriptions, code each interview again with the codebook. It reads the state from the data
  (interviews with codes, the last build in the log or a legacy memo note, codes without a
  description, model rounds after the build) and has a button for the next step (an interview's
  model dialog opens with the right choice made). It can be folded or hidden per study.
- A build number in Settings (number of commits, short hash, build time) and in the name of a local
  test installer (`scripts/build-win-local.ps1`), so test builds of the same version can be told
  apart. Deleting all codes of a study is noted (in red) in the language model log of every
  interview it touched. The language model dialog opens at the package again once the answers
  of the copied parts are read in (it stayed at "Read the answer").
- How broadly a language model codes, per study: Focused, Normal (default) or Broad, instead of
  "code sparingly"; ranges of fragments for an idea that runs on; more new code names per part.
  "Only what is still open" fills in a coded interview (the rest goes as context with its codes),
  and an optional extra instruction per round. Level, fill-in and instruction are in the log.
- The code matrix as Excel (.xlsx, written as a small Office Open XML package without a library:
  header row and code column frozen, code names in their colour, cells shaded as on screen), Word
  (a shaded table, landscape when wide) and Markdown, next to CSV ("Export matrix" menu).
- Language model packages in parts: from part 2 on, the instructions name the new codes the model
  proposed in the other parts that still wait for a decision, so it keeps its names also in a new
  conversation (accepted ones are in the codebook). Reading in part 3 after parts 1 and 2 no
  longer says "no answer yet to part 1, 2, 4": parts read in before are counted. "See what you
  share" shows the part last copied (or picked), not always part 1.
- The transcript follows the playhead when it is moved with the player bar (the time bar, ±5 s),
  also while paused; before, the text only followed while playing.
- macOS signing and notarisation workflow and secrets are in place (final hardware verification on
  Apple Silicon still pending before 1.0); a signed Windows installer for GitHub downloads
  (SignPath) is planned after 1.0.
- The manual for an AI assistant: Help saves the whole manual as one Markdown file (about 170 kB,
  in the interface language, with the app's version and a link to that version's source on
  top, and a few facts for the assistant rather than rules), made from the same topic files, so Claude, ChatGPT, Copilot or Gemini can guide a user
  through the app without guessing at buttons. Its own section in the manual explains where to
  put it (a project, a Gem, an attachment) and to code in another chat. The manual's model page
  now names the limit of coding with a language model: whole fragments, not a few words of one.

## 17. Demo project (December 2026)

- A finished example study comes with every installation, so a new user sees a neat
  transcribed and coded interview: one participant (P01, a nurse), a 3.5 minute interview with
  computer-generated voices, a codebook of 5 main codes and 8 subcodes, 17 codings, 3 quotes, memos
  and pseudonyms. English only for now. How it was made, what it cost and the licence of the
  voices: DEVLOG.md.
- Made as the app's own study export, so `share::import` loads it and it follows no app version.
  Offered on the tour's last slide with a ticked box (so it is added unless the user unticks it,
  and never silently into a researcher's real library); the tour can be reopened to add it again
  after deleting it.
- Later: a Dutch version (same script translated; the audio costs about the same again), and a
  second participant as a text-only interview (no audio, no cost) so the Analysis tab has something
  to compare.

## 18. Review before 1.0 (11 December 2026)

- Pseudonymisation also across a filler, pause, note or listening sound inside a name, and for
  code names in every file, the participants CSV, the model log and batch runs in a study.
- One name per place in the codebook everywhere (rename, move, merge, delete); deleting a code
  removes its codings in the whole study, with Undo. QDPX/QDC carry each code's id as its GUID,
  so a pseudonymised or renamed code is found again in the next exchange.
- Model answers: mixed packages, pasted-back example lines and long or backward ranges never
  give codes on the wrong text.
- Two coders: settling and merging read fresh data, never move a colleague's coding into a model
  layer, and agreement counts only coded speakers.
- The study export copies the original of a recording made in the app; ZIP import is all or
  nothing; a lock per interview; deleting a participant or study touches only that study.
- Editor: colon names, glued text, bracketed words, [inaudible] within one turn, punctuation after
  a pause, Undo of a correction, AZERTY and Mac keys, Said by keeps what was in the selection.
- CSV times as h:mm:ss; plural forms in the interface texts; subtitle cues of a fraction of a
  second gone.
- The researcher's own text is linked when the transcription finishes, not when the editor
  opens; manual.json then keeps only a marker and stays out of a shared ZIP.
- Reading a corrected version back: moved text in Word, numbers and times of unlabelled lines,
  speakers who speak once or have long names, a first turn of "Interviewer", and a placeholder
  shared by two terms (put back only where sure, else reported).
- Privacy: the check also reads speakers' names, title, notes, memos and the codebook; the
  study's codebook, context and tags get every interview's rules in packages and the .qdpx; a
  name typed by hand is bleeped where it was said; the codebook log file is pseudonymised;
  quotes carry their speaker's code.
- Codes: "A / B" typed in a code field makes or finds the subcode; labels are unique.
- Watched folder: a recording counts as seen once it is read in, a file still being copied is
  left, failed imports are retried, the seen list is never cut short. A shared interview's
  pseudonym taken here by someone else is renumbered.
- Queue: a job start never overwrites a change saved at that moment, a crashed job ends as
  failed, an interview waiting in the queue is shown as waiting, and "Run the rest again" does
  not transcribe a kept file twice.

## 19. Coding by hand first (22 December 2026)

- A language model is a choice per study, off by default, so the app shows itself as a tool for
  coding by hand: easier to accept for a supervisor, and many methods (reflexive thematic analysis
  first) do not want AI in the coding. Switching it on says what it means and to ask the supervisor.
- The codebook card has steps for coding by hand; the steps with a language model show only when it
  is on.
- The methods paragraph also describes the coding, and says whether a language model was used and
  how many of its proposals were accepted and rejected.

## Later or not at all

- Offline summaries and quote translation with a local language model: looked into in December
  2026 (DEVLOG.md). Feasible as an opt-in download (a 4B model, about 3 GB) with llama.cpp as a
  separate program next to the app; quote translation first. Every quoted phrase in a summary
  must be checked against the transcript.
- Coding, further steps after sections 13–15: importing a standalone codebook (.qdc), memos on
  an interview, and exporting coded passages to Word. (Importing .qdpx back, subcodes, passage
  memos and two-coder comparison were built in sections 14 and 15.) A direct link with the Copilot
  API is not planned: it needs a paid licence per user and the university's IT department
  (docs/research/2026-12-coding-editor-copilot.md).
- Translation to English, encryption per study. (Sharing a study or
  interview as one ZIP file came in 0.1.2.)
- A second recogniser as a cross-check (Cohere Transcribe next to Whisper), tested in November
  2026: about 600 differences per hour of interview, most of them rewording. The useful ones
  (about 5 to 10 better words per hour) sit where a spell checker already finds a non-word.
  Not worth a 1.6 GB download and a second engine for now. See DEVLOG.md.
- Qwen3-ASR 1.7B as the recogniser, looked into in November 2026 (not run): it recognises Dutch,
  but its timestamp model has no Dutch, and in an independent read-speech test it did worse on
  Dutch than Whisper turbo. See DEVLOG.md.
- Switching to voice recognition for the stretches of a two-microphone recording where the
  microphones stop separating the voices (for example after the clip-on microphones were taken
  off), measured in November 2026. Not built: trimming the recording does the same. See DEVLOG.md.
- Not planned: cloud sync, accounts, meeting bots, dictation.
