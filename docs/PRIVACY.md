# Data handling statement

This document describes how Polarity Transcribe handles data. It is written to be shared with
ethics committees, data stewards and supervisors. It describes the behaviour of the official
release builds of the application; the source code is public and can be inspected to confirm it.

## Summary

- All processing of recordings and transcripts takes place locally on the user's computer.
- The application makes only two kinds of network connection: downloading speech recognition
  models, which the user initiates on first use, and a check for a newer version at startup, which
  the user can turn off. No recordings, transcripts or other user data are transmitted by the
  application.
- Coding with a language model does not change this: the application prepares a pseudonymised
  package that the user copies or saves and gives to a chat service of their own choosing. The
  application never connects to that service.
- The application contains no telemetry, analytics or crash reporting.
- Original recordings are read but never modified or moved. They are copied only when the
  user asks for it: in a study export, or as a copy of a video with subtitles in it.

## What is stored, and where

Each project is stored in the application's local data folder:

| Operating system | Location |
| --- | --- |
| Windows | `%LOCALAPPDATA%\nl.polarity.transcribe` (typically `C:\Users\<name>\AppData\Local\nl.polarity.transcribe`) |
| macOS | `~/Library/Application Support/nl.polarity.transcribe` |

The version from the Microsoft Store uses the same folder: its package tells Windows not to
move the folder into the package's own storage. Studies therefore stay on the computer when the
application is uninstalled (the Windows installer asks whether to delete them; the Store does
not), and the installer version and the Store version see the same studies. To remove
everything, delete this folder as well (Settings > Open folder shows it).

On Windows this is the *Local* (non-roaming) application data folder. It is not synchronised to
other computers by Windows roaming profiles, which some universities use. Note that a user's own
backup or sync software (for example OneDrive folder backup, Time Machine or iCloud) may still
include this folder if configured to do so; this is outside the application's control.

The folder contains:

- **Models.** The downloaded speech recognition model and speaker (voice) model, and the voice
  activity detection model that ships with the application. These contain no user data.
- **Projects.** For each project: project settings (including the file paths of the imported
  recordings, speaker names and trim points), audio derived from the recordings (decoded,
  resampled working copies used for playback, waveform display and transcription), the transcript
  including edits and annotations, and intermediate state that allows an interrupted transcription
  to resume. When an interview is transcribed again, the transcript it replaces stays next to it in
  `transcript.backup.json` until the interview is transcribed once more or deleted (for a typed
  transcript: until it is linked to the recording again); it is not part of an export or a shared
  project.
- **Studies.** One file per study in the `studies` folder: its settings and notes, the participants
  with their code, attributes and notes, the names and terms, the codebook with its log, and the
  study's list of pseudonyms (which real name became which pseudonym). It therefore needs the same
  protection as the transcripts. It is deleted when the study is deleted.
- **A change of codes in progress.** While codes are merged or deleted across a study, the
  study's codebook and the coding data of the interviews involved are kept in
  `pending-coding-edit.json`, so an interrupted change can be undone at the next start. The file is
  deleted when the change is done. If it cannot be undone and the user chooses "Open anyway", it is
  kept as `coding-edit-not-restored-….json`; a deleted interview or study is taken out of it.
- **Recordings in progress.** While an interview is being recorded in the app, its track(s)
  (microphone, and computer sound for online interviews) in the `recordings` folder. They are
  removed as soon as the recording has become an interview; see
  [Recording interviews](#recording-interviews).
- **Application settings**, such as interface language and preferences.
- **Interface state** in the web view's own storage (`localStorage`, on Windows inside the
  `EBWebView` folder in the folder above): small preferences (chosen notation, pseudonym preview,
  last language/model name), per-study and per-interview coding state (research context typed for a
  language model, scope/open-coding toggle, package references and numbering, and third-opinion
  verdicts on coder differences), and the last batch configuration (output folder path and batch
  word list). Per-study and per-interview entries are removed when that study or interview is
  deleted.
- **Voice prints**, only for a study where the optional "Recognise the interviewer by voice" is
  switched on (see [Voice prints](#voice-prints)), in the `voices` folder.

Data is stored unencrypted on disk, protected by the operating system's normal user account
permissions. See [Recommendations](#recommendations).

## Original recordings

The application opens the original recording files read-only. It does not modify, move or rename
them. The derived audio described above is a separate, re-encoded representation stored in the
project folder. The project stores the path of the original file, not a copy of it. The original
files are copied only on request, in two cases: the study export's option "Copy the original
recordings" puts a copy of each exported interview's recording in the folder the user picks, and
"Also put subtitles in the video" makes a copy of a video with a subtitle track in it, next to the
subtitle file (in a batch: next to the video or in the chosen folder; see [Exports](#exports)).

## Recording interviews

The application can record an interview on the user's own computer, either **online** (Teams, Zoom,
Meet and similar: microphone and computer sound on two separate tracks) or **in the same room**
(microphone only). It records only while the user has started a recording and the recording screen
shows that it is running. Nothing joins the call: there is no meeting bot, and nothing is sent
anywhere.

- **What is recorded:** the chosen microphone and, in online mode, the computer's system audio
  (captured automatically from the active output on Windows 10/11 and macOS 14.6+). That includes
  everything the computer plays during the recording, not only the call: notification sounds and
  other applications are included.
- **Permission:** the operating system asks the user once whether the application may use the
  microphone and (on macOS) record system audio. On macOS the computer's sound can only be
  recorded on version 14.6 and newer.
- **Where it is stored:** while recording, each track is written to the `recordings` folder in the
  local data folder, so a recording survives a crash or closing the application. When the
  recording stops (or at the next start, after a crash), the tracks are combined into one file,
  `recording.m4a`, in a new project folder, and the tracks are deleted.
- **Only copy:** unlike an imported recording, this file is the only copy of the recording.
  Deleting the interview deletes it, and replacing or removing the recording in the interview's
  setup loses it too (the application asks first). Users who must keep the recording should export it
  (study export with original recordings, which copies this file, or the interview's audio export)
  to the storage their institution prescribes.
- Recording people requires their informed consent; the application reminds the user of this but
  cannot check it.

## Watched folder

If the user chooses a folder to watch (Settings), the application lists that folder every 15
seconds while it is open and reads the size and modification time of new audio and video files in
it (on Windows it also opens a new file briefly, without reading it, to see whether another
program is still writing it). A new recording is imported as any recording is: read-only, and the
original stays where it is. The paths of the files it has seen in the folder (their names may
identify participants), and of those it is still reading in, are kept in `watch.json` in the local
data folder so a file is not imported twice; they are deleted when the folder is no longer
watched or another folder is chosen. Nothing is
uploaded; a folder synchronised by a cloud service (OneDrive, iCloud, Google Drive) is synchronised
by that service, not by the application.

## Temporary files

Audio decoding is performed by a bundled copy of FFmpeg running as a child process. Decoded audio
is passed to the application through an in-memory pipe. The application does not write audio or
transcripts to the system temporary directory. All files the application writes are inside the
local data folder listed above, plus any export files the user explicitly saves to a location of
their choice.

## Network use

There are two kinds of network activity.

### Model downloads

- **When:** on first use (or when the user chooses a different model), started from within the
  application.
- **From:** `huggingface.co` (Hugging Face) for the speech recognition model and `github.com`
  (GitHub release downloads, which redirect to GitHub's file servers) for the speaker model, over
  HTTPS. Each file is verified against a SHA-256 checksum built into the application.
- **What is sent:** a standard HTTPS request for a public model file. No recordings, transcripts,
  project data, account details or identifiers are sent. As with any web request, the server can
  see the user's IP address and the request time.
- **Afterwards:** the application works fully offline. It can be used on a computer with networking
  disabled once the models are present.
- **Without any network use:** the model files can also be downloaded on another computer and
  imported from a file, so the computer that holds the recordings never needs a connection.

### Update check

- **When:** a few seconds after the application starts, and when the user clicks "Check now" in
  Settings. The automatic check is on by default and can be turned off in Settings ("Check for
  updates automatically"); it then never runs unless the user clicks "Check now".
- **From:** `github.com` (the project's GitHub Releases page), over HTTPS.
- **What is sent:** a request for a small public file (`latest.json`) that names the newest
  version. GitHub can see the user's IP address, the request time and a standard request header
  that includes the application's version and operating system. No recordings, transcripts,
  project data, account details or identifiers are sent, and nothing is stored about the user.
- **Updating:** only when the user clicks "Update now". The new version is downloaded from GitHub
  and installed only if its digital signature matches the project's update key built into the
  application; a tampered or unsigned download is rejected. Projects and settings are kept.
- **Offline:** if there is no connection, the check fails silently and the application works as
  normal.
- **Installed from the Microsoft Store:** the application never checks for updates itself and
  never contacts GitHub for them. Windows' Store updates it, under Microsoft's terms.

There is no telemetry, usage analytics, crash reporting, advertising or account system. The
application does not contact any server operated by the Polarity Transcribe project; both model
downloads and update checks go to the public services named above.

**For a fully offline setup** (for example a computer that must never connect while holding
recordings): import the models from files and turn off "Check for updates automatically" in
Settings before importing any recordings. The application then makes no network connections.

## Pseudonymisation

Pseudonymisation rules (a list per study and rules per interview) are stored in the local data
folder with the projects. They are applied to everything the application exports when the
"Pseudonymise" option is on (the default when rules exist): transcript text, speaker names
and interview titles. What belongs to the whole study (its name, the codebook, tags, participants
and their attributes, the research context) and what the researcher writes about it (interview
notes, notes with quotes, memos with coded passages) is pseudonymised with every interview's
rules and the study's, also of interviews left out of an export, so a code named after someone in
one interview is not shown in another interview's export or package. An interview that leaves its
study, or stays when only the study is deleted, keeps the study's rules as its own. The transcripts
inside the application are not changed; a placeholder the researcher types into the text with Find
& Replace leaves no rule behind, so the audio of quotes is not bleeped there (the export warns
about this). The application's check for names and other identifying details reads the speakers'
names, the title, the interviewer, notes, tags, quotes and their notes, coding memos and the
codebook with its memos as well as the text. The pseudonym key (which real name became which
pseudonym) is exported only on request, as a separate file; it should be stored apart from the
transcripts. Pseudonymisation is text-based: spelling variants must be added as separate rules,
and audio is not altered, except in exported quote fragments: there the names on the list are
bleeped (on by default) and the voice can be disguised (off by default). A name of several words is also replaced when a filler, pause tag,
note or listening sound stands between its words ("Jan [uhm] de Vries"), in transcripts as well
as in quotes, coded passages and packages for a language model. A batch run (a folder of
recordings written straight to files) whose recordings are kept in a study applies that study's
rules to the files it writes, header included; the files are named after the recordings. The
participants table saved from the Participants tab has the interview names and attribute values
pseudonymised the same way as in the study export.

## Importing transcripts and REFI-QDA projects

A transcript made outside the application (Word or text) and a REFI-QDA project (.qdpx) are read
from the location the user picks; the files themselves are not changed, copied or moved. What is
imported is stored with the interview in the local data folder. When a typed transcript is linked
to its recording, the typed text is kept in `manual.json` next to the transcript until it has been
linked, so a transcription never overwrites it. Once linked, the text is removed from that file
(for an interview linked by a version before 1.0: when it is next opened): only a note that the transcript is the researcher's own remains (so transcribing again links the
current text again), and a passage deleted or a name replaced afterwards is not kept in an older
copy. A shared interview takes `manual.json` along only while the text still waits to be linked,
and an import never unpacks a linked one. When a corrected version is read back into an
interview, the text it replaces is kept in `before-import.json` next to it so the import can be
undone; it is not part of a shared project and is deleted with the interview. Nothing is sent
anywhere.

## The example project

The app comes with an example study (one interview, written for the purpose and read by
computer-generated voices; nobody real is in it). It is only added when the user asks for it, with
"Practise" on the first screen or in the sidebar, or by ticking its box on the tour's last slide:
it is then imported from the app's own installation folder into the local data folder, like any
shared study. Nothing is downloaded or sent. It can be deleted like
any other study.

## Coding with a language model

This is off by default: a study (or an interview outside a study) offers it only after the
researcher switches it on.

The coding feature can prepare a package for a chat-based language model (for example Microsoft
Copilot with a university account, ChatGPT or Claude). The application does not contact any
language model service; the user copies the package to the clipboard or saves it as a text file
and passes it on themselves. Before anything can be copied or saved:

- the study's and the interview's pseudonymisation rules are always applied (this cannot be
  switched off for this package), also to speaker names; the codebook and the research context the
  user types belong to the study and get every interview's rules as well;
- the application shows how many possible names or other identifying details its check still
  finds, with a link to the check;
- the user has to confirm that the transcript is pseudonymised and checked; the confirmation is
  asked again when the text, a speaker's name or the codebook changes.

The package holds the instructions, the codebook, the speaker labels and the transcript text cut
into numbered fragments; no audio, interview title, participant attributes or notes. The same
holds for a package that asks a language model for a third opinion on the differences between two
coders: the fragments are pseudonymised with each interview's rules, the codes and the context
with every interview's rules and the study's, and the user confirms before copying.

A package to build one codebook for a study ("Build codebook…") holds no transcript text: only
the instructions, the research context, the codes with their descriptions, how often each
interview uses each code (interviews named by participant code) and up to three of the reasons
given with codings per code. Every interview's rules and the study's are applied to the context,
codes, descriptions and participant codes, and each interview's rules to its reasons; the user sees the package before
copying it. It is not kept in an interview's log but in the study's codebook log (below), with
the answer and the model name the user types, when the user applies the answer; the model name
also goes into the memo of the codes built.

The study keeps a **codebook log**: every change to the codebook (codes added, renamed, moved,
merged or deleted, new descriptions, a codebook built with a model, imports, deleting all codes,
undoing), with date and time, so the user can account for how the codebook came about. It holds
code names and descriptions, the model name the user typed, and for a codebook built with a model
the package and the answer (the pseudonymised codebook described above, no transcript text). It is
stored in the study's file in the local data folder, goes along when the whole study is shared as
a ZIP file (not with a single interview), and only leaves the computer otherwise when the user saves it as a text file; that file is
pseudonymised with every interview's rules and the study's, like the codebook export, unless the
user switches "Pseudonymise" off.

When two coders work together, each coding carries the coder's name (as the user typed it). Coding
work is exchanged as a REFI-QDA file the user exports and sends themselves; by default its text is
pseudonymised. What a chat
service does with the text is governed by that service's terms and the user's institution: a
pseudonymised transcript is still personal data under the GDPR (article 4(5)), so the consent
form and ethics application should mention this processing. The answer that is pasted back is
stored locally with the interview as proposals; nothing is coded until the user accepts it.

Every package that is copied or saved and every answer that is read back is also kept in a log
with the interview (step 3 of the dialog, the most recent 300 entries), together with the model
name the user typed and what was accepted or undone. The packages in the log are the pseudonymised
text as it was shared. The log is part of the interview's coding data: it is deleted with the
interview and goes along when the study or interview is shared as a ZIP file with a collaborator
(such a ZIP already holds the full transcript and the audio). It is not part of the transcript,
REFI-QDA or CSV exports; it only leaves the computer otherwise when the user saves it as a text
file, which names the interview by its pseudonymised title.

## The manual for an AI assistant

The Help screen can save the manual as one Markdown file, for the user to give to an AI assistant
(Claude, ChatGPT, Copilot, Gemini) that guides them through the application. The file holds the
manual's text in the interface language, the application's version, a link to that version's
source code on GitHub and whether it runs on Windows or macOS; no projects, transcripts, names,
settings or folder paths. The application does not send
it anywhere: the user chooses where it is saved and passes it on themselves. The manual's page on
it asks the user to share at most a short pseudonymised piece of transcript with such an assistant,
and only through a service their institution allows.

## Exports

Exports (transcripts as DOCX, TXT, Markdown, JSON, SRT, VTT, CSV or through the print dialog;
the code matrix, coded passages, participants table and quotes; the codebook as a document or
.qdc; a study as REFI-QDA .qdpx; all pseudonymised by default when there are rules) are written only to the location the user selects in a save dialog. A study export can also copy the original recordings, only when the user switches
that option on; those copies hold the real voices and spoken names and are not pseudonymised. The
same holds for the sound of an interview saved next to its transcript ("Include audio", off by
default) and for a copy of a video with subtitles in it (off by default): only the subtitles are
pseudonymised. What the video file says about itself (title, maker, place, date) is left out of the
copy. Quotes can be exported with an audio fragment each (on by default): the names on the
pseudonym list are bleeped by default, but the voice is the original one unless the user chooses a
disguised voice (see below). The working copy (ZIP) for a colleague who also uses the application is
never pseudonymised: it holds the full transcript, the playback audio, the notes, the log of a
language model and the pseudonymisation rules. For a single interview from a study those are all the
rules of the study, with real names from its other interviews. The application warns about this
before it saves the file.

**Disguised voices.** The neutral voice and the whisper are built anew from the speech sounds. The
pitch is not in the file, and what moves along with it is taken out of the sound, so the pitch and
the intonation cannot be restored from it; only with very high voices, such as children's, can a
trace of the melody still be guessed. Steady noise is reduced, but other sounds and voices in the
background stay audible. The TV voice is the recording itself on another pitch: who makes the
effort can undo it. In all three, the words, the pronunciation, the loudness, the tempo and the
pauses stay, by which someone who knows the speaker may recognise them. Speaker recognition software
with another recording of the speaker can match a disguised voice as well: in the maker's own test
with eight computer voices it did so for six with the neutral voice, for three to five with the TV voice
(by its direction) and for three with the whisper. The random settings of a fragment are not stored. Listening to a voice before
exporting happens in memory; no file is written.

Once exported, those files are outside the application's control and are not removed when a
project is deleted.

## Deleting a project

Deleting a project from within the application removes the project's folder (the derived audio,
the transcript and all project data) and clears its per-interview interface state in `localStorage`.
Deleting a study removes the study file, its voice prints (if any), and its per-study interface
state in `localStorage` (plus those of its interviews when the user chooses to delete them too).
The original recordings and any exported files are not affected.

When a change to the codes of a whole study was cut short and could not be rolled back, and the
user chose to open the application anyway, the recovery file `coding-edit-not-restored-….json`
stays in the local data folder. It holds that study's file and the notes, quotes and
pseudonymisation rules of the interviews concerned. Deleting one of those interviews also takes it
out of this file, and deleting the study deletes the file. To remove it sooner, delete it by hand
(Settings > Open folder).

**Limitation:** deletion uses the operating system's normal file deletion. It is not forensic
erasure. On solid-state drives in particular, deleted data may remain physically recoverable with
specialised tools until the drive reuses those storage cells, and overwriting files does not
reliably prevent this. The application does not and cannot guarantee secure erasure.

## Recommendations

For research data that requires protection at rest, use full-disk encryption on the computer that
runs the application:

- **Windows:** BitLocker (or Device Encryption on Windows Home editions).
- **macOS:** FileVault.

With full-disk encryption enabled, both the project data and any residual data from deleted
projects are protected when the computer is switched off or lost. Researchers should also follow
their institution's policy on where recordings, transcripts and exports may be stored, and delete
projects once the transcript has been finalised and exported.

## Third-party components

Speech recognition runs locally using whisper.cpp with OpenAI Whisper model weights. Voice
activity detection uses the Silero VAD model. Telling speakers apart on a single recording uses a
WeSpeaker speaker-embedding model run with ONNX Runtime (its usage telemetry is switched off).
Audio decoding uses FFmpeg, built without any network support. None of these components make
network connections in this application.

Speaker embeddings ("voice prints") are computed in memory to group the speech of one recording by
speaker. Unless the researcher switches on the optional feature below, they are not stored, not
compared across projects and not used to identify anyone.

## Voice prints

A study can have **Recognise the interviewer by voice** switched on. This is a trial feature and it
is off by default. Only then does the application do the following:

- **What it keeps.** For each interview marked as checked, it keeps one voice print of the speaker
  who carries the interviewer's name. A print is 256 numbers that summarise how that voice sounds.
  It is not a recording, and the speech cannot be played back from it, but it does identify the
  voice. No prints of participants are made.
- **What it is used for.** The prints are compared with the speakers of other interviews in the
  same study, to put the interviewer's name on the right speaker. They are not compared across
  studies.
- **Where it is stored.** One file per study in the `voices` folder of the local data folder.
  Prints are never sent anywhere, and are not included when a study or interview is shared as a
  ZIP file. A shared study arrives with the feature switched off.
- **When it is deleted.** When the feature is switched off, when the interview a print came from
  or the study is deleted, or when the researcher deletes it in the study settings.

A voice print used to recognise a person is biometric data. Under the GDPR (Article 9) that is a
special category of personal data. Use the feature only with the explicit consent of the
interviewer, and mention it in the data management plan or ethics application where that is
required.
