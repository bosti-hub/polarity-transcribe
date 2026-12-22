# Polarity Transcribe

Polarity Transcribe is a free, open-source desktop app for light qualitative research: it takes an
interview from recording to coded analysis on your own computer. It is made for students and
researchers who interview people in Dutch, English or one of 28 other languages.

[Download](../../releases/latest) · [Short video](https://youtu.be/hTztozwMaT4) ·
[Installing](#installing) · [Quick start](#quick-start) · [Privacy](#privacy) ·
[Citing](#citing) · [Something not working?](#something-not-working)

![The editor: the transcript next to the recording, with coded passages](docs/store/screenshots/en-01-editor.png)

| Code passages with your own codebook | See every coded passage of a study per code |
| --- | --- |
| ![Coding with a codebook in the editor](docs/store/screenshots/en-03-codes.png) | ![The Analysis tab of a study](docs/store/screenshots/en-02-analysis.png) |
| **Record an online interview on two tracks** | **Export quotes, also in a disguised voice** |
| ![The recording screen](docs/store/screenshots/en-05-record.png) | ![Exporting quotes](docs/store/screenshots/en-04-quotes.png) |
| **Turn a whole folder into text or subtitles** | **Practise first, without a recording of your own** |
| ![Batch transcription](docs/store/screenshots/en-07-batch.png) | ![The first screen](docs/store/screenshots/en-06-welcome.png) |

- **Transcribe.** Record an interview or import one, and get a verbatim transcript that you check,
  correct and pseudonymise next to the audio. This works completely offline.
- **Code and analyse.** Build a codebook per study, code passages, compare two coders, and look at
  the results per code, interview or participant attribute. Export to Word or Excel, or continue in
  ATLAS.ti, MAXQDA or NVivo.
- **Use a language model (AI), only if you want to.** It is off until you switch it on for a study, and
  the app never connects to one. You copy a
  pseudonymised package to a model of your own choice and paste the answer back; every code it
  suggests is a proposal that you accept or reject. Everything else works without it.

> **Nederlands.** Polarity Transcribe is een gratis, open-source programma voor Windows en macOS
> voor licht kwalitatief onderzoek: van opname tot gecodeerde analyse, op je eigen computer.
>
> - **Transcriberen.** Neem een interview op of importeer het, in het Nederlands, Engels of een van
>   28 andere talen. Je krijgt een letterlijk (verbatim) transcript dat je naast de audio nakijkt,
>   verbetert en pseudonimiseert. Dit werkt volledig offline.
> - **Coderen en analyseren.** Maak per studie een codeboek, codeer fragmenten, vergelijk twee
>   codeurs en bekijk de resultaten per code, interview of kenmerk van de deelnemers. Exporteer naar
>   Word of Excel, of werk verder in ATLAS.ti, MAXQDA of NVivo.
> - **Een taalmodel (AI) gebruiken, alleen als jij dat wilt.** Het staat uit tot je het voor een studie
>   aanzet. De app maakt er zelf nooit verbinding
>   mee. Je kopieert een gepseudonimiseerd pakket naar een model naar keuze en plakt het antwoord
>   terug; elke code is een voorstel dat je aanvaardt of afwijst. Al het andere werkt ook zonder.
>
> De app verstuurt nooit opnames of transcripten. Internet wordt alleen gebruikt om eenmalig de
> spraakherkenningsmodellen te downloaden en om bij het opstarten op updates te controleren (uit te
> zetten in Instellingen). De interface is beschikbaar in het Nederlands en het Engels.
>
> **Installeren.** Download de installer van de [Releases-pagina](../../releases):
>
> - **Mac (Apple Silicon):** vanaf versie 1.0 is de Mac-app ondertekend en door Apple gecontroleerd
>   (genotariseerd). Sleep hem naar Programma's en open hem gewoon.
> - **Windows:** de installer van GitHub is niet ondertekend met een betaald certificaat, dus
>   Windows waarschuwt de eerste keer. Bij "Windows heeft uw pc beschermd" klik je op **Meer
>   informatie** en dan op **Toch uitvoeren**. Je hebt geen beheerdersrechten nodig. Meer opties
>   staan hieronder bij [Installing](#installing).
>
> **Eerst even proberen?** Kies bij de eerste start **Oefenen**: je krijgt een Engelstalig
> voorbeeldinterview met transcript, codes en citaten. Daar heb je geen eigen opname en geen
> spraakmodel voor nodig. In de app zit ook een uitgebreide handleiding (het vraagteken rechtsboven),
> in het Nederlands en het Engels, ook voor wie nog nooit heeft getranscribeerd of gecodeerd.
>
> **Verwijzen naar de app.** Bos, F. (2026). *Polarity Transcribe* (versie 1.0.1) [Computersoftware].
> https://github.com/bosti-hub/polarity-transcribe. Vul de versie in die je gebruikte
> (Instellingen > Over). De app maakt per studie ook een methodeparagraaf die je kunt aanpassen.
>
> **Hulp nodig?** In de app: **Instellingen > Over > Systeeminformatie**. Kopieer die tekst en
> stuur hem mee met je vraag; er staan geen opnames, transcripten of namen in.

> **Status.** Version 1.0 is the first final release. It has been tested end to end on Windows 11
> and Apple Silicon macOS (Metal). Some newer features, such as recording the computer's sound on
> Windows and real focus-group recordings, have seen less use than the rest: please report what
> goes wrong (Settings > About > System information tells what to include).

## Try it first

Choose **Practise** on the first screen (or later in the sidebar): it opens an example interview in
English with transcript, codes and quotes. You need no recording of your own and no speech model
for that. The app also has a full manual (the question mark at the top right), in Dutch and English,
with extra explanation for people who have never transcribed or coded before.

## Privacy

Interview recordings are personal data, often sensitive. The app is built so that nothing leaves
your computer unless you take it out yourself:

- All processing (decoding, speech recognition, editing, coding, analysis, export) happens on your
  device.
- The only network use is the one-time download of the speech recognition models, which you
  start yourself, and a check for a newer version at startup, which you can turn off in Settings.
  No audio, text or other user data is ever sent anywhere by the app.
- Coding with a language model is optional and stays in your hands: the app makes a pseudonymised
  package, you check it and copy it to a service you choose, and you paste the answer back. The app
  does not connect to that service. What happens to the text there depends on the service, so use
  one your institution allows.
- No telemetry, analytics or crash reporting. Updates are only installed when you click
  "Update now", and only if they carry the project's digital signature.
- Projects are stored in the local, non-roaming application data folder, so they do not sync to a
  university roaming profile.
- Deleting a project removes all audio and data the app derived from your recordings. Your
  original recording files are never modified, and only copied when you ask for it (in a study
  export, or as a video with subtitles in it).

For a precise statement you can give to an ethics committee or supervisor, see
[docs/PRIVACY.md](docs/PRIVACY.md).

## Features

**Studies and interviews**
- Group the interviews of a research project in a study, with shared settings: interview
  language, names and terms, pause threshold, interviewer and tags.
- Participants with pseudonymous codes (R01, R02, …), created automatically for each new
  interview, and your own attributes (age group, role, site, …), exportable as CSV for analysis
  software.
- Per interview: participant(s) (several for a focus group), date (taken from the recording
  file), interviewer, tags, notes and progress (to check, checked, anonymised, done), with
  filters in the study.
- Search all transcripts of a study at once; every hit opens the transcript at that moment.
- Save quotes while you read (Ctrl+U, ⌘U on a Mac) and get one list per study, with participant code and time,
  as Word, CSV, plain text or Markdown. If you like with an audio fragment per quote, with the names
  on your list bleeped and in a disguised voice: a TV voice, or a neutral voice or whisper from
  which the real pitch and intonation cannot be brought back.
- A generated methods paragraph (Dutch or English) that describes how the study was transcribed and
  coded, including whether a language model was used.
- Drop several recordings at once: each becomes its own interview. "Transcribe all" queues them,
  so a whole study can run overnight.
- In a study the speakers are named automatically: whoever asks the questions becomes the
  interviewer, the other speaker gets the participant code.
- A single recording works without a study too.
- **Watch a folder** (Settings): recordings that arrive in a folder, for example from your phone
  through OneDrive, iCloud or Google Drive, become interviews by themselves while the app is
  open, in the study you choose, and are transcribed straight away if you like.
- Share a study or an interview with a fellow student as one ZIP file: transcript, the app's playback
  audio, quotes, coding, participants and pseudonymisation rules, named after it with the date and
  time. It is a working copy with the real names in it, so only share it in a way your institution
  allows. The original recording is not in it: keep that yourself.
  **Import ZIP** adds it on the other computer; what is already there arrives as a copy next to it.

**Importing audio and video**
- **Batch transcription** (in the sidebar): turn a whole folder of recordings, for example lectures,
  into text (.txt, .docx, .md) or subtitles (.srt, .vtt) in one go, with one set of options. The
  subtitles can also go into a copy of each video. Files are written next to the recordings or in
  one folder, and recordings done before are skipped. Nothing is kept in the library unless you ask
  for it.
- Import audio or video (mp3, m4a, wav, flac, ogg, mp4, mov, mkv, webm and more; from a video
  the app takes the sound). **New transcription** asks what kind of recording it is: a
  conversation or interview, or a lecture or presentation. A lecture has one speaker, so the app
  does not try to tell voices apart (also available in the setup as 1 speaker), and it gets a clean
  reading text without fillers, pause tags or the built-in annotations.
- Import one or two audio files (for example one per speaker), or a single split-stereo file with
  one speaker per channel.
- Automatic detection of whether a stereo file is split-stereo (one speaker per channel) or a
  plain recording with a safety track, with a manual override.
- Waveform view for trimming the recording with in and out points.
- Automatic synchronisation of two separate recordings, including compensation for clock drift
  between the two devices.
- Microphone-bleed handling, so speech picked up by both microphones is not transcribed twice,
  down to a single word.

**Transcripts made elsewhere**
- **Import an existing transcript** (in **New transcription**): a transcript you typed yourself or
  corrected in Word (.docx, .txt or .md). Speakers are recognised from a label before a colon at
  the start of each turn ("I: …", "R02: …", "Interviewer [00:01:23]: …", f4/MAXQDA times such as
  `#00:01:23-4#`, or a table with time, speaker and text); lines above the first turn go to the
  interview's notes. Annotations in brackets, fillers, pauses and short reactions written as
  `[R02: yes]` become what they are in the app's own transcripts.
- **Without the recording**: read, edit, pseudonymise and code it straight away.
- **With the recording (sync)**: the app transcribes the recording as usual and then gives your own
  words the recording's times, so clicking a word plays it again. Your text and speakers stay; only
  the times come from the recording. Words the recogniser heard differently get a time in between
  their neighbours. A transcript imported without its recording can be linked later
  (**Link recording…** in the editor); codes and quotes move along. Measured on a typed one-hour
  interview: 94% of the typed words were found in the recording, and the rest landed within 0.7
  seconds for 90% of them. Transcribing such an interview again links your current text again
  instead of replacing it.
- **Import a REFI-QDA project (.qdpx)** from ATLAS.ti, MAXQDA, NVivo, QualCoder or this app: the
  codebook goes into the study (codes with the same name are merged; subcodes become "Parent /
  Child"), and the coded passages go back onto the interviews they belong to, found by name or by
  their text, also when the export was pseudonymised or a clean reading version. Other text
  documents can become interviews without a recording. Annotation codes such as `[laughs]` that
  this app exported are not taken back as codes. A codebook on its own (.qdc), for example from your
  supervisor, can be imported too.

**Recording interviews**
- **Record an (online) interview** (in **New transcription**) supports both **online interviews** (Teams,
  Zoom or Meet: your microphone on one track and the computer's sound on another, so the app knows
  who said what instead of guessing from voices) and **in-room interviews** (microphone only). No
  meeting bot joins the call and nothing leaves the computer.
- Run a short recording test beforehand, watch live level meters while recording, and switch
  microphones mid-call without stopping.
- When you stop, the recording becomes a new interview, ready to trim and transcribe. A recording
  cut short by a crash is recovered at the next start.
- For online interviews, use earphones or headphones so your microphone does not pick up the other
  person. Always ask for consent before you record.
- macOS 14.6 or newer is needed to record the computer's sound; on older versions the app records
  only the microphone and tells the speakers apart by voice.

**Who said what**

The app chooses the most reliable method the recording allows, and tells you which one it used:

- *Each speaker close to their own microphone:* each speaker is transcribed from their own
  microphone.
- *Two microphones that both hear everyone* (for example two phones on the same table): speakers
  are told apart by which microphone the sound reaches first.
- *One recording:* speakers are told apart by the sound of their voice: two or three, or a focus
  group of up to eight (choose **Group** and the number of people, the moderator included).

**Transcription**
- The spoken language is checked at the start of every transcription. If the interview was set to
  another language by mistake, the app switches and tells you in the editor.
- Names and terms help the recogniser spell them: per interview, per study, and in **My word list**
  (Settings) for every transcription. Select a name or term in the editor and click **Add to word
  list** to put it in the study's list (or your own), so later interviews get it right.
- Verbatim output that keeps filler words such as `[uhm]` and `[hmm]`. Switch **Verbatim
  transcript** off in the setup for a clean reading text (the default for a lecture).
- Measured pause tags, for example `[stilte 3.5s]` in Dutch or `[silence 3.5s]` in English.
- Short backchannels and reactions shown inline, for example `[Interviewer: hm-hm]` or
  `[Interviewer: i can imagine]`. A short answer to a question stays a turn of its own.
- With a microphone per speaker, speech that overlaps the other speaker is marked
  `[door elkaar]` / `[overlapping]`.
- Resume after an interruption, and the computer is kept awake while a transcription runs.

**Editing**
- Rename speakers.
- Click a word to play the audio from that point; the text follows playback.
- Loop mode with adjustable playback speed and a voice-clarity filter for hard-to-hear passages.
- Playback jumps back a moment when you resume after a pause (adjustable), and play/pause,
  rewind and fast forward can be put on any key, including the pedals of a foot switch.
- Words the recogniser is unsure about are highlighted, with a jump-to-next button.
- Toolbar for behavioural annotations, with keyboard shortcuts and your own custom tags. Click to
  insert at the cursor, or drag an annotation to a place in the text.
  `[onverstaanbaar]` replaces the selected words and records the time, for example
  `[onverstaanbaar 12:31]`.
- Split a turn with Enter, merge it with the previous one with Backspace.
- Give a short reply inside the other speaker's turn to the right person ("Said by…" under a
  selection): one sentence becomes `[R01: yes, right]` in the same paragraph, more sentences
  become a paragraph of their own.
- Find and replace (Ctrl+F), optionally whole words only.
- "Checked up to here" marker with a percentage, so you know where you stopped.
- Optional spell check.
- Prefer to correct in Word? Export the transcript, correct it there and read it back into the same
  interview (**Import corrected version…** in the editor's menu). The text gets the recording's times
  again, and you can undo it.
- Autosave.

**Pseudonymisation**
- One pseudonym list per study, used for all its interviews, plus rules for a single interview.
- **Find automatically** goes through the transcript term by term: names (capitalised words in
  the middle of a sentence), terms from the names list, dates, years, long numbers, postcodes,
  e-mail addresses and phone numbers. For each one you see it in the text (and can listen to it),
  then replace it with a numbered pseudonym (`[naam 3]`), keep it, or leave it for later. Kept
  terms are not asked about again in the study.
- Applied when exporting: the transcript in the app stays complete, the files you export are
  pseudonymised (text, speaker names, titles, notes) as long as **Pseudonymise** is on. Not
  pseudonymised: the ZIP working copy for a colleague, and sound and video (copied recordings,
  exported audio, a video with subtitles).
- A separate pseudonym key (CSV) to store apart from the transcripts.

**Coding (for small studies)**
- A codebook per study (name, description, colour, memo), with subcodes under a main code. Select
  text and click + next to a code; coded passages are tinted in the transcript and stay anchored
  to the audio when you edit the text.
- **Code with a language model** of your choice (off by default, per study), without the app connecting to it: it makes a
  package (instructions, codebook and the transcript in numbered fragments, whole or in parts of
  15 minutes) to paste or attach in a chat your institution allows, such as your university's Copilot.
  The package is always pseudonymised, and you confirm the transcript is checked before you can
  copy it. Paste the answer back: the model names fragments by number, never by quoting, so the
  app looks the text up itself. Every code comes back as a proposal you accept or reject; with an
  empty codebook the model proposes codes (open coding).
- In the study, **Codes** manages the codebook (names, descriptions, colours, subcodes, memos,
  with how often each code is used), **Coders** compares and merges two coders' work, and
  **Analysis** shows every passage per code across the interviews (click to
  open it at that moment); a matrix of codes per interview or per participant attribute (such as
  function or age group); which codes occur together on the same passages; queries (passages with
  a code, together with or without another, for participants with an attribute, containing a
  word); and an overview of how often and in how many interviews each code occurs. Passages,
  matrix and query results also as CSV. The REFI-QDA export takes the codebook (with subcodes) and
  the coded passages along to ATLAS.ti, MAXQDA or NVivo.
- **Two coders**: each fills in their name, codes on their own computer and exports their coding
  work (.qdpx); the other imports it, keeping the coders apart. The **Coders** tab shows the agreement
  per code and overall (agreement, Cohen's kappa and positive agreement, per fragment of the
  transcript), lists the differences with the passage, and lets you keep or remove each one; then
  merge the two codings into one. A language model can be the second coder (read its answer as a
  coder instead of as proposals), or give a third opinion on the differences (whether the code
  fits, with a reason), again through a pseudonymised package you paste yourself.
- Deliberately small: no networks, word clouds, team servers or automatic coding without review;
  for that, continue in QDA software.

**Export**
- Word, plain text and Markdown, with optional timestamps, numbering per turn or per line, and a
  clean reading version without filler words, silences and listening sounds.
- Pause notation of your choice: `[stilte 3.5s]`, Dresing & Pehl `(.) (..) (...) (5)` or
  Jefferson/GAT `(3.5)`.
- For analysis software: MAXQDA and ATLAS.ti (Word with `#00:12:31-4#` timestamps) and NVivo
  (Word table with time spans), so the transcript stays linked to the recording after import.
  Times follow the original recording file, also when you transcribed only part of it. Or
  include the audio (MP3, M4A or WAV, trimmed and with two recordings aligned) next to the
  transcript; the times then match that file.
- A whole study at once: one file per interview, the participants table, copies of the original
  recordings and a REFI-QDA project (`.qdpx`) that opens the study in ATLAS.ti, MAXQDA, NVivo and
  other programs (interviews, participants with attributes, tags as groups, and the codebook with
  its coded passages), plus standalone codebook export (`.qdc`, Word or Markdown) and a code matrix
  as Excel (`.xlsx`), Word, Markdown or CSV.
- Print or save as PDF (**Print / PDF** opens the system's print dialog, where you choose "Save as
  PDF" or "Microsoft Print to PDF"), with the same header, timestamps and numbering as Word.
- Subtitles (SRT, WebVTT) that follow common broadcast rules: at most two lines of 42 characters,
  balanced line breaks, between about one and seven seconds per subtitle, and no more than about
  20 characters a second to read; for a video also inside a copy of it, as a track you switch on
  and off. And the raw data (JSON).

**Languages**
- Interviews in Dutch and English, and in 28 other languages written from left to right with
  spaces between words: German, French, Spanish, Italian, Portuguese, Polish, Turkish, Romanian,
  Ukrainian, Russian, Czech, Swedish, Danish, Norwegian, Finnish, Catalan and Indonesian, and, with
  clearly more to correct, Bulgarian, Greek, Hungarian, Slovak, Croatian, Slovenian, Lithuanian,
  Latvian, Estonian, Vietnamese and Hindi. Dutch and English are the most tested: for them the app
  also writes out filler words, puts listening sounds inline and knows the short reactions; German,
  French, Spanish and Italian have filler words and common reactions too.
- For an interview in another language, the app's own words (`[stilte 3.5s]`, `[onverstaanbaar]`,
  "Spreker 1") are in the interface language.
- The interface is in Dutch and English.

## Installing

Download the installer for your system from the [Releases page](../../releases) of this
repository.

From version 1.0 the Mac app is signed and notarised by Apple, so it opens like any other app. The
Windows installer is not code-signed, so Windows warns the first time you run it; the steps below
explain how to continue. If you prefer, you can build the app yourself from the source code (see
[Building from source](#building-from-source)).

### Windows 10 / 11 (64-bit)

1. Download `Polarity-Transcribe-<version>-Windows-setup.exe`.
2. Run it. Windows SmartScreen may show "Windows protected your PC". Click **More info**, then
   **Run anyway**.
3. The installer installs for your user account only and does not need administrator rights.

### macOS (Apple Silicon: M1 or newer)

1. Download `Polarity-Transcribe-<version>-Mac.dmg`, open it and drag the app to
   **Applications**.
2. Open it from **Applications**. Version 1.0 and newer open without a warning. Versions before
   1.0 were not signed: the first time, macOS may say the app "cannot be opened because Apple
   cannot check it for malicious software" or that it is "damaged". To open such a version anyway,
   use one of these:
   - Try to open it once, then go to **System Settings > Privacy & Security**, scroll down and click
     **Open Anyway** (on macOS 15 and newer this is the only way without Terminal); or
   - On macOS 13 or 14: in Finder, right-click (or Control-click) the app and choose **Open**, then
     **Open** again; or
   - In Terminal, run:
     ```sh
     xattr -dr com.apple.quarantine "/Applications/Polarity Transcribe.app"
     ```
3. After the first successful launch, macOS remembers your choice.

### First run: model download

The speech recognition model is not included in the installer, which keeps the download small.
Before the first transcription the app downloads it once (Whisper large-v3-turbo, about 0.9 GB) from Hugging Face,
together with a small model for telling voices apart (27 MB, from GitHub). The download can be
paused and resumed, and the files are checked against known checksums. After that, the app works
completely offline.

**No internet on the computer you transcribe on?** Download these two files on another computer,
copy them over (for example on a USB stick) and use **Import model file…** in the app, once for
each file:

- <https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q8_0.bin>
- <https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx>

### Updates

When a new version is published, the app shows "Version x is available" on its start screen.
Click **Update now**: it downloads, checks and installs the new version and restarts. Your
projects and settings are kept. You can turn the automatic check off in Settings.

## Quick start

1. **Import.** Click **New transcription**, choose what kind of recording it is and drop your
   recording: one file, two files (one per speaker), or one split-stereo file. Check the detected
   channel layout and change it if needed.
2. **Trim.** Set in and out points on the waveform to skip small talk or silence before and after
   the interview.
3. **Transcribe.** Start the transcription. You can keep working on other things; the app
   prevents the computer from sleeping and can resume if it is interrupted.
4. **Edit.** Read through the transcript while listening. Click any word to hear it, use loop mode
   and slower playback for difficult passages, and jump through highlighted uncertain words.
   Rename speakers, add annotations and anonymise names.
5. **Code (optional).** Put your interviews in a study, make a codebook and code passages by hand,
   or let a language model of your choice propose codes. See the results under **Analysis**.
6. **Export.** Export transcripts to Word, text, Markdown, subtitles or JSON, and a study with its
   codebook and coding to ATLAS.ti, MAXQDA or NVivo (REFI-QDA).

## Recording tips for the best accuracy

The quality of the recording matters more than anything else.

- **Use two microphones if you can:** two phones (one in front of each speaker, both recording), or
  a dual wireless clip-on microphone set that records each speaker on a separate channel. The app
  synchronises the two recordings and knows who is speaking much more reliably than with one
  microphone.
- **Keep each speaker close to their own microphone** (roughly 20 to 50 cm for a phone, or a
  clip-on microphone on the collar).
- **Choose a quiet room.** Avoid cafes, open windows, air conditioning, clattering cups and
  reverberant halls.
- **Tell the app the names and jargon** that occur in the interview (the "Names and terms" field
  before you start). This noticeably improves how they are spelled.
- Put phones in flight mode while recording, and do a short test recording first.

## System requirements

- **Windows:** Windows 10 or 11, 64-bit (x64), with a processor that supports AVX2 (roughly any
  Intel or AMD processor from 2013 onward). 8 GB RAM.
- **macOS:** macOS 13.3 Ventura or newer on Apple Silicon (M1 or newer). Intel Macs are not
  supported. 8 GB RAM.
- About 2 GB of free disk space for the app and model, plus room for your projects.

## How fast is it?

Speech recognition is demanding work, and speed depends heavily on your computer. The app picks
the fastest option by itself: a dedicated graphics card if there is one, otherwise the graphics
built into the processor, otherwise the processor. Measured with the default model on a desktop
with an AMD Ryzen 7 7700 and an NVIDIA RTX 5060 Ti:

| Runs on | Speed | A 60-minute interview takes about |
| --- | --- | --- |
| Processor, 4 threads | 1.8 times real time | 35 minutes |
| Processor, 8 threads | 3 times real time | 20 minutes |
| Graphics card (Vulkan) | 55 times real time | 1 to 2 minutes |

- A typical student laptop without a graphics card is slower than the processor rows above,
  sometimes considerably: count on roughly the length of the recording, and let it run while you
  do something else. The app shows an estimate before you start, keeps the computer awake, and
  continues where it was if it gets interrupted.
- Graphics built into a laptop processor, such as AMD Radeon 680M/780M or Intel Arc, are reported
  to be three to four times faster than the processor; older ones (Intel UHD) are not. The app
  knows the common chips. For a chip it cannot place (for example Intel Iris Xe, or an
  entry-level graphics card), the first transcription compares it with the processor on a few
  seconds of your recording (this takes up to a minute, once per app version) and then keeps
  using whichever was faster. Settings shows which graphics chip is used, if any.
- **Fast mode** (in Settings) trades a little accuracy for roughly 30% more speed.
- The **Light** model is about three times faster but makes clearly more mistakes in Dutch.
- Apple Silicon Macs use the graphics chip. On an Apple M5 the whole job ran at about 11 times real
  time: 5 to 6 minutes for a 60-minute interview. Older M chips take longer.

## Known limitations

- With a single microphone, telling speakers apart is less reliable than with two microphones.
  Very short turns ("ja", "nee") are the most likely to be given to the wrong speaker. In a focus
  group, people with similar voices can end up as one speaker; check the speaker names while you
  read and correct them where needed.
- Transcribe one conversation at a time (use the start and end markers). If a long recording
  holds several conversations, the app follows the change of seats, but "Speaker 2" is then a
  different person in each, and up to a few minutes around a change can be attributed wrongly.
- With two recordings, the transcript follows the first: a part that only the first covers is
  attributed to speaker 1, and a part that only the second covers is not transcribed. Add the
  longest one first.
- The audio you hear while editing is a compact working copy (16 kHz), not the original recording.
- The pause threshold is applied while transcribing; changing it afterwards means transcribing
  again.
- One transcription runs at a time.
- Recording an online interview records all audio the computer plays (system audio), notification
  sounds included. Several people on the other side of the call share one track: they are not told
  apart yet.
- Linking a typed transcript to its recording needs a transcription of the recording first (as
  long as a normal one). Where the typed text and the recording differ a lot, times are estimates.
  A REFI-QDA import reads text documents only (no PDF, audio or picture coding), and memos other
  than a passage's description are not taken along.
- A language model's coding suggestions depend on the model: in a test a small model coded about
  half as many passages as a large one, and two good models agreed on only about two thirds of
  the codes. Treat them as a second opinion, not a result.
- Filler words are captured well but not perfectly; some will be missed or misheard.
- Automatic transcription makes mistakes, especially with names, jargon, accents, overlapping
  speech and poor recordings. **Always proofread the transcript against the audio** before you use
  it in your research.

## Something not working?

Open **Settings > About > System information**. It shows a description of your computer and the
app (versions, processor, memory, graphics chips and how fast they turned out, models, FFmpeg,
the figures of your most recent transcriptions and any error messages). Interview names, file
names and folders are replaced, and recordings and transcripts are not in it. Nothing is sent:
click **Copy** and paste it into your question or into a
[problem report](../../issues).

## Citing

Bos, F. (2026). *Polarity Transcribe* (Version 1.0.1) [Computer software].
https://github.com/bosti-hub/polarity-transcribe

Use the version you worked with (Settings > About). GitHub's **Cite this repository** gives the same
in BibTeX. For each study the app can also write a methods paragraph that you can copy and edit.

## Building from source

See [docs/BUILDING.md](docs/BUILDING.md). Experiments that were tried and not adopted, with what
was measured, are in [docs/DEVLOG.md](docs/DEVLOG.md).

## License

Polarity Transcribe is released under the [MIT License](LICENSE).

The installers include a build of FFmpeg, which is licensed under the LGPL version 2.1 or later.
The source of that build is the unmodified official FFmpeg release named in
[scripts/build-ffmpeg.sh](scripts/build-ffmpeg.sh), configured by that script.

## Acknowledgements

Polarity Transcribe builds on the work of many others, including:

- [whisper.cpp](https://github.com/ggml-org/whisper.cpp) for fast on-device speech recognition
- [OpenAI Whisper](https://github.com/openai/whisper) for the speech recognition models
- [Silero VAD](https://github.com/snakers4/silero-vad) for voice activity detection
- [WeSpeaker](https://github.com/wenet-e2e/wespeaker) (speaker embedding model) and
  [ONNX Runtime](https://onnxruntime.ai) for telling voices apart
- [FFmpeg](https://ffmpeg.org) for audio decoding
- [Tauri](https://tauri.app) for the desktop application framework
- [TipTap](https://tiptap.dev) for the transcript editor
