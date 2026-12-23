# Where things stand

A short note to pick up the work in a new session. Last updated 23 December 2026. The details are
in [ROADMAP.md](ROADMAP.md) (what is built, by section) and [DEVLOG.md](DEVLOG.md) (what was tried,
measured and decided).

## Version

The version in `package.json` and `Cargo.toml` is **1.0.1**, on main and not published yet (see
"1.0.1" below). **1.0.0 was released on GitHub on 12 December 2026** (tag `v1.0.0`; first build 181, ffc55ed, and the same evening
its files were replaced by build 185, 138a494, with three fixes, see DEVLOG); the Microsoft Store version
is still to be submitted. See "Launch of 1.0" below for what is left. Pushing a `v*` tag starts the
release build (`.github/workflows/release.yml`); every other push starts CI
(`.github/workflows/ci.yml`) unless the last commit's title contains `[skip ci]`.
Started by hand (Actions → Release → Run workflow) the release workflow is a **test build**:
the Windows installer, the Mac DMG and the Store package are kept as the run's artifacts and no
release is made, so installed apps are not offered anything.

**Build numbers.** The version stays the same between releases; a build is told apart by its build
number, the number of commits (`git rev-list --count HEAD`), with the short commit hash and the
build time. Settings, the macOS About panel and System information all show it ("build 98
(abc1234)"; a `*` after the hash means it was built with uncommitted changes), and the release
workflow checks out full git history (`fetch-depth: 0`) so CI builds carry the true number. Local
Windows test builds: `scripts/build-win-local.ps1` copies the installer to `target/testbuild-local`
as "Polarity Transcribe 1.0.0 build N.exe" ("build N-dev" with uncommitted changes). Name the build
number when handing over a build.

## Launch of 1.0 (released on GitHub 12 December 2026)

Still to do: step 5 (the Store; the first submission is 1.0.1: take the artifact
`microsoft-store-msix` of the v1.0.1 release run, kept 30 days), step 13 (the update from 0.1.3 on Windows and Mac) and step 14
(backups). The researcher chose to release before every hand test in step 3 and in "Not yet tested
by hand" was done; those stay open.

**1.0.1 (on main, not published yet).** One release for everything since 1.0.0. The numbers 1.0.2
and 1.0.3 were only used in commits and local builds, never published; on 22 December 2026 they
became part of 1.0.1. A computer with a local 1.0.2 or 1.0.3 build is not offered 1.0.1 by the
updater: install it by hand there.

- *Coding by hand first.* A language model is off in every new study and offered only after the
  researcher switches it on (`Study.languageModel`, in the study settings, the Codes tab and the
  Codes panel). Studies from before the choice keep it where a model was used
  (`settle_model_use`). The codebook card has its own steps for coding by hand.
- *The methods paragraph* also covers the codebook, the coders, their agreement (opt-in) and
  what a language model did (`src/lib/codingFacts.ts`).
- *Saving.* Editor saves are retried; when saving keeps failing, leaving the editor or closing the
  app offers to export, retry or leave without saving. Damaged extras are never overwritten.
- *Study-wide code changes* use the existing JSON format. A temporary pending-coding-edit.json
  holds the original study and affected extras until the last write succeeds. If the app stops
  earlier, startup restores those files before opening the library. When that fails the app says
  why, with Try again, Open anyway (the file is kept under another name) and Quit
  (`src-tauri/src/startup.rs`). Undo checks the current codebook and coding data first.
- *First launch* offers practice, audio transcription and text coding. Only transcription needs a
  speech model. The tour opens after practice or going to the library, not when someone chose to
  transcribe or code. On small screens the study tabs wrap. Waiting proposals of a language model
  are in view in the Codes panel.
- Batch output detection, QDPX placement, ZIP warnings and agreement guidance. Windows builds
  require Vulkan and retain CPU fallback; use Metal with CPU fallback on macOS.

- *Disguised voices* for quotes are made in the app: TV (the recording itself, shifted up or down),
  neutral (new, a made-up pitch) and whisper, with a button to listen first
  (`crates/core/src/disguise.rs`). Two microphones are lined up before a quote is cut
  (`crates/core/src/clean.rs`). The researcher judged the TV voice and the original good enough on their
  own benchmark quote (23 December); neutral and whisper need a clear recording, and say so. FFmpeg's
  voice filters are gone from its build.
- *Subtitles inside a copy of the video* (`crates/core/src/subtitles.rs`), for a batch and for one
  interview. *Batch* is in the sidebar, takes a dropped folder and asks how many people speak.
- *A codebook on its own* (.qdc) can be imported. The setup warns when the second of two recordings
  is longer than the first, because only what the first covers is transcribed.
- The manual, README, privacy statement and Store text were compared with the code page by page
  (23 December); the screenshots are new (`node scripts/screenshots.mjs`).
- A test round on 22 and 23 December fixed several dozen problems, most of them older than 1.0.1
  (DEVLOG, "a test round before 1.0.1"; the commits "QA: ...").

Not yet tried by hand in 1.0.1:

- on Windows: everything new, first of all a normal start (the window is now made after the data is
  open), the startup message, transcribing again, and the update from 1.0.0;
- recording, with a real microphone, on both systems. On Windows also a call on a headset while
  something else plays on the speakers: the mixing of two outputs is new (`Mixer`) and was only
  simulated;
- a coded .qdpx opened in MAXQDA and NVivo, and real projects from them read back in (only files
  imitating theirs were tested). QualCoder adds a character per line for MAXQDA, so check there that
  the codes are on the right words;
- downloading a model and updating through a proxy;
- a video with subtitles in the player of Windows, QuickTime and VLC.

The tag `v1.0.0` was moved on GitHub when the files were replaced. A clone that fetched it before
still has the old one (ffc55ed instead of 138a494): `git fetch --tags --force` first, and push only
the new tag (`git push origin v1.0.1`), not `--tags`.

Every public fix gets a new patch version and matching tag. Never replace published installers,
update files or signatures. The release workflow runs CI on the same revision before building,
checks the tag against Cargo and npm, and refuses to reuse a published version. Leave drafts
unpublished until both builds and notarisation have completed and the assets have been verified.

The first final release goes out three ways at once: the GitHub installer (Windows, unsigned),
the Microsoft Store (Windows, signed by the Store) and a signed and notarised Mac DMG. Nothing is
tagged before the steps marked **before tagging** are done.

**Windows and the Store (on the Windows PC)**

1. ~~Where the Store build keeps its data~~ **done 9 December 2026.** Windows would have kept
   a Store app's `%LOCALAPPDATA%` writes in the package's own folder and deleted them on
   uninstall, recordings included. The manifest now turns write virtualisation off
   (`desktop6:FileSystemWriteVirtualization` disabled, restricted capability
   `unvirtualizedResources`, `MinVersion` 10.0.19041.0), so both builds use the real
   `%LOCALAPPDATA%\nl.polarity.transcribe`; the folder mapping in `package.rs` is gone. The
   capability's justification for Partner Center is in STORE-LISTING.md.
2. ~~One window at a time~~ **done 9 December 2026** (`tauri-plugin-single-instance`): a second
   start, also of the other build, brings the open window forward.
3. **The hand tests** (before tagging): "Not yet tested by hand" and "Testing on Windows" below,
   with the installer and the Store package of the same build, and the Bluetooth earphones
   (recording test with the laptop microphone, and with the earphones' own microphone).
4. ~~Screenshots~~ **done again 23 December 2026**: seven per language in `docs/store/screenshots`,
   captions in [STORE-LISTING.md](STORE-LISTING.md).
5. **Submit to the Store** (after the tag's build): upload the release's MSIX (artifact
   `microsoft-store-msix`), paste the listing, and choose "available but not discoverable" if
   the first days should be quiet. Certification takes hours to a few days. Then put the Store
   link (https://apps.microsoft.com/detail/9NLP1J76H5GW) in the README and the release text.
6. Later, not for 1.0: apply to the SignPath Foundation (free code signing for open source) for the
   GitHub installer. New releases may still trigger SmartScreen. Windows on ARM PCs get the x64 package under emulation;
   not tested.

**Mac (on the Mac, best in a separate session there)**

The Apple Developer account (individual) is active. The release workflow is ready for it since
9 December 2026: with the secrets below it signs the app with the Developer ID certificate and
has Apple notarise it; without them it builds as before (ad hoc).

7. ~~Certificate and secrets~~ **done 9 December 2026** with `scripts/mac-signing.sh` (BUILDING.md,
   "Signing the Mac app"): the Developer ID Application certificate (team CRCN49BW42) is in the
   Mac's login keychain, with Apple's G2 intermediate, which a Mac without Xcode lacks; GitHub has
   `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD` and `APPLE_TEAM_ID`. The .p12 and the
   API key's .p8 are in `~/.polarity-signing` (to keep in a password manager).
8. ~~Notarisation credentials~~ **done 9 December 2026**: an App Store Connect API key; GitHub has
   `APPLE_API_KEY`, `APPLE_API_ISSUER` and `APPLE_API_KEY_P8`, and the Mac a notarytool profile
   `polarity-notary`.
9. ~~A local check~~ **done 9 December 2026**: a local build signed with the Developer ID was
   accepted by the notary service without issues (the first submission took about 40 minutes),
   stapled, and `spctl` says "source=Notarized Developer ID". The first test run on GitHub
   (48348436987) signed and notarised the app (accepted in 25 seconds), but not the DMG around
   it; the workflow now notarises and staples the DMG too (checked locally on that run's DMG).
10. **A test build** (only with the researcher's go-ahead: Actions → Release → Run workflow).
    On the Mac: open the DMG from the run's artifacts; macOS must open the app without any
    warning. Check with `spctl -a -vvv "/Applications/Polarity Transcribe.app"` (expects
    "source=Notarized Developer ID") and `xcrun stapler validate` on the app. Then the Mac
    tests: microphone and system-audio permission when recording (hardened runtime), a Metal
    transcription, FFmpeg import, Print / PDF, the example study.
11. ~~Words~~ **done 9 December 2026**: the README's install section and the troubleshooting
    page (`ref-troubleshooting`, nl and en) say the Mac app is signed from 1.0 (the workaround
    stays for older versions), and that macOS asks once more for the microphone after the update.

**The release itself**

12. **Done 12 December 2026.** The app and the DMG were checked after download (Developer ID,
    notarised, stapled), and the update signatures in `latest.json` against the public key in
    `tauri.conf.json`. As planned: Tag `v1.0.0` (the release workflow makes a draft), read the draft's text (it says the Mac
    app is signed and notarised: true only after steps 7–10), add what is new since 0.1.3, and
    publish.
13. After publishing: a computer with 0.1.3 (Windows and Mac) must offer 1.0.0 and install it.
    Test on a computer or user account without 1.0 studies, or copy the data folder first: 0.1.3
    does not know the codebook and drops it from a study it saves. A test build that already
    calls itself 1.0.0 is not offered the update.
    On the Mac the signature changes from ad hoc to Developer ID, so macOS asks once more for the
    microphone and system audio; expected, worth a line in the release text.
14. Backups, if not done yet: the updater key (`~/.tauri`, without it installed apps can never
    be updated again), the Developer ID .p12, and the recovery details of the Partner Center
    and Apple accounts.

## Built since 0.1.3 (ROADMAP sections 8 to 15)

- Batch transcription, 30 interview languages, recording (online or in-person) interviews with
  segment-based automatic failover, global system audio and live mic switching, focus groups up to
  8 speakers, subtitles to broadcast rules, Print / PDF, a personal word list, a watched folder.
- Coding: a codebook per study with subcodes, coding in the editor, the study's Codes
  (codebook), Analysis (passages, matrix per interview or attribute, codes together, queries,
  overview) and Coders tabs, CSV and
  REFI-QDA (.qdpx) export and import.
- Coding with any language model by copy and paste (always pseudonymised, confirmed first):
  proposals, a second coder, or a third opinion on differences. Since 9 December 2026: open
  coding can ask for main codes (`Main / Sub`, missing main codes are made on accepting),
  proposals show in the colour their code will keep, accepted proposals stay in a layer per
  round that can be hidden, merged or deleted, subcodes take a shade of their main code's
  colour, and a log (step 3, exportable) keeps every package shared and answer read, with the
  model the researcher names.
- Two coders: names on codings, exchange via .qdpx, compare per fragment (agreement, Cohen's
  kappa, positive agreement), settle differences, merge.
- Transcripts made elsewhere (.docx, .txt, .md): imported without audio, or linked to the
  recording ("sync"): the typed words get the recogniser's times; the text is never added to.
  A corrected version (exported, corrected in Word) can be read back into the same interview
  and undone.
- A hardening pass on 8 December 2026 (21 commits, see DEVLOG): privacy across exports and
  shares, voice prints, atomic writes and the job queue, recording races, the editor, and the
  coding and import code.
- A modular bilingual manual (`src/help/content/*.{nl,en}.md`, 46 topics with search,
  Beginner/Experienced level switch, student starter path, generated shortcuts and contextual
  `?` / "More help" links) and a six-slide first-start tour covering everything the app can do.
  See [HELP-AUTHORING.md](HELP-AUTHORING.md). Help can save the whole manual as one Markdown file
  for an AI assistant.

## Not yet tested by hand (still open after the release of 1.0.0)

- Added 11 December 2026: the fixes of the review round (DEVLOG, "review and test round before
  1.0") have unit or Rust tests, and in the built app (build 120) deleting a code with its
  passages, Undo, and a refused name were tried. Not yet in the built app: the editor fixes
  (type next to a filler, a speaker name with a colon, Said by over a pause), Replace or Remove
  of a recording made in the app (it now asks first), the study export copying such a recording,
  and a damaged ZIP import leaving nothing behind.
- Added later on 11 December 2026: the second round (DEVLOG, same section) was tried in the local
  release build of 11 December 15:13 (Windows, driven over WebView2's debug port), all five pass:
  typed text linked when the job finishes, without opening the editor (the researcher's words,
  aligned to the recording; manual.json keeps only `{"pending":false}`); the check lists a
  speaker renamed to "Petra Jansen" first, as "Not in the text · also in: a speaker's name"; a
  name typed over "Cedar Ward" (said 13.52-14.14 s) with no time of its own is beeped over
  13.37-14.46 s in a WAV quote fragment (compared with the same export without beep); the watched
  folder took nothing during a 43 s copy that set the final size first and kept the file open,
  then took it once, whole (53.44 s), 27 s after it closed; a colleague's ZIP with Jan as
  [naam 1] in the study and Kees as [naam 2] in the interview, imported into the study here
  with Petra as [naam 1], gave Jan [naam 2] and Kees [naam 3]. Still unit and Rust tests only:
  re-transcribing an interview while a batch runs (the progress screen should say it is
  waiting), "Run the rest again" after an output file could not be written, and a model-built
  codebook with a code named like an existing one.
- Added 12 December 2026 (afternoon, builds 175–176): expanded supported import formats to 40
  audio/video extensions (`3ga`, `w64`, `dss`, `spx`, `wmv`, `avi`, `mts`/`m2ts`/`ts`, `mxf`, etc.)
  and corresponding pure-LGPL FFmpeg demuxers/decoders (`dss_sp`, `wmav1`, `wmavoice`,
  `adpcm_ima_qt`, `speex`, `gsm`/`gsm_ms`, `avi`, `mpegts`, `mpegps`, `flv`, `mxf` — Windows FFmpeg
  sidecar rebuilt at `3.9 MiB`, CI cache invalidates automatically on `scripts/build-ffmpeg.sh`).
  Multi-track video (`-map 0:a:0`) and 4+ ch poly-WAV noted in DEVLOG for later. Also fixed
  `sentenceCount` (`src/editor/plugins.ts`) so periods in titles/abbreviations (`Dr.`, `Prof.`,
  `o.a.`, `bijv.`, initials) do not split a single sentence into a separate speaker turn when using
  "Said by…" (caught on `"Hello, Dr. Rogers."` in the Carl Rogers *Gloria* demo).
- Local demo material & build notes (12 December 2026): a local A–Z demo outline based on the two
  Carl Rogers interviews sits in `docs/tutorial/demo-outline-rogers.md` (gitignored); `demo/carlrogers/`
  is excluded in `.git/info/exclude`. Both Carl Rogers films (1965 *Gloria* and 1977 *Hurt and
  Anger*) are **not** public domain (95-year US copyright, actively licensed via Alexander Street)
  and must not replace the bundled ElevenLabs demo study. Latest local Windows Vulkan installer
  built: `Polarity Transcribe 1.0.0 build 176.exe` (`6a4c8bf`, `27.9 MB`, with the rebuilt `3.9 MiB`
  FFmpeg sidecar).
- Added 12 December 2026 (afternoon): fixed silent Setup audio preview for stream-copied quiet
  `.mp4`/`.m4a` files (`a.crossOrigin = "anonymous"` in `TrimPanel.tsx`), and switched Setup
  timeline playback follow to edge-crossing paging + 3 s manual scroll/zoom grace so panning/zooming
  during playback no longer snaps back (`timelineModel.ts`, `timelineModel.test.ts`).
- Added 12 December 2026: removed dynamic playback bleed-ducking (`playback_raw.m4a`, 3-mode editor
  switch, `_original` audio export) after overmodulation was caught on an imported offline two-mic
  interview (`P01`); replaced with a static, peak-safe linear gain strictly for in-app online
  recordings (`online_playback_gains`, capped at `-6 dBFS` robust peak / `-1.4 dBFS` max sample,
  imported files untouched). Also fixed two multi-part LLM coding bugs (open-coding pseudonymisation
  confirmation no longer resets after accepting part 1, and part 2 of a study's first open-coded
  interview stays in the same coding layer).
- Added 11 December 2026 (late evening): resilient (online) recording overhaul and macOS About
  build number (see DEVLOG, superseding the earlier evening warn-only/resample step). Verified on
  Windows 11 build 26300 with unit tests + all four live hardware tests over Multi-Role WASAPI
  Endpoint Loopback (`the_chime_is_heard_on_the_computers_sound_track`,
  `switching_microphone_writes_a_second_segment`,
  `switching_microphone_while_system_tap_is_silent_does_not_stall`, and
  `virtual_cable_output_is_not_captured_on_system_track`: `CABLE Input` `0.000000`, `eConsole`
  `0.1500`, `eCommunications` `0.1500`). Still to try by hand:
  - on macOS: (1) the recording test with Bluetooth earphones as mic + output, (2) recording with
    the laptop mic and earphones while joining a Teams/Zoom call that opens the earphones' mic
    (Global Process Tap rebuilds on A2DP ↔ HFP rate change), (3) connecting/disconnecting
    Bluetooth mid-call (automatic segment switch & failover), (4) USB duplex headset and eqMac
    virtual output, (5) in-room mode, and (6) the build number in About Polarity Transcribe;
  - on Windows: live mid-call Bluetooth headset connect/disconnect and desktop mic/speaker test in
    the built app (with OBS/VB-Cable running too).

- In the built app on macOS: recording an (online) interview (see above), the build number in the
  About panel, importing `participant 2.docx` with its recording (sync), Print / PDF, copying to
  the clipboard.
- A .qdpx from NVivo, ATLAS.ti or MAXQDA imported back (only round trips with this app tested).
- This app's .qdpx opened in ATLAS.ti (start screen, Import Project) and its .qdc read into an open
  ATLAS.ti project (Import & Export, Import Codebook). The .qdpx opened fine in ATLAS.ti on 9
  December 2026 (two interviews, codes with subcodes, the code distribution chart); annotation
  codes and the duration groups it showed are gone since. The .qdc is checked against the
  official Codebook.xsd rules in a unit test only.
- Merging codes in a real study (several interviews, a model layer, two coders), and Undo.
- Building the codebook with a real model: done once on "Methoden Coderen" with Claude (names
  neutral, 40 codes to 24, applying held; the descriptions were lost, fixed, see DEVLOG). Still
  open: other models (GPT, Gemini, a local one) and their answer formats, and taking the
  descriptions from that answer in the built app.
- Added 10 December 2026, late: the codebook round's rules for more themes per fragment, shorter
  ranges and a last pass per code. Tried the same evening on P01 of the clean test study in build
  109 (a new round, step 5 replaced the old one; see DEVLOG), then P02 the same way: both
  interviews are now coded with the same rules.
- Added 10 December 2026, late evening, unit tests and the mock backend only: the manual for an AI
  assistant (Help, "Save the manual for your AI assistant…", and its own section). To try: save it
  in the built app, give it to Claude (a project), ChatGPT, Copilot and Gemini, and ask a few
  questions from the manual and one that is not in it (does it say so instead of making up a
  button?).
- Added 10 December 2026, night, unit tests, the mock backend and a check on a copy of the clean
  test study (P01 gets exactly the three codes that came in with P02): codes that came in later on
  the codebook card, and the stricter instructions on new codes. Not yet run in the built app;
  the stricter instructions not yet tried on a real model.
- Added 10 December 2026, evening, unit tests and the mock backend only: the coding label in the
  interview list. It reads every transcribed interview's coding data when the list shows; watch
  how that feels in a large library.
- Added 10 December 2026, later, mock backend only: the ZIP tab in both export dialogs and the
  second question when deleting a study with its interviews.
- Added 10 December 2026, unit tests and the mock backend only (the mock keeps one set of extras
  for every interview): step 5 of the codebook card (replace the earlier model coding), the
  `complete` mark on a round, and model layers that no longer lean on each other. The whole
  route open coding → build → code again → replace was done in the built app on two interviews
  ("Methoden Coderen", P01 and P02, builds 108 and 109, 10 December 2026), with Claude Sonnet;
  it showed the round-reuse bug fixed in build 109.
- Added 9 December 2026 (late), unit tests and the mock backend only: the package references and
  their blocks in the built app (build dialog, third opinion), the tick for an untagged model
  answer, and whether models repeat `Kenmerk: CB-…` at the top of their answer.
- Added 9 December 2026 (night), only tested with unit tests and the mock backend: the codebook
  page as tree and detail (moving several codes at once, the filters), the step card and its
  buttons, the three-step build dialog, and the codebook log in the built app (does the Rust diff
  log the same events as the mock; a study from before the log shows the last build from its memo
  note).
- Coding levels and the fill-in round with a real model: Normal measured on "Methoden Coderen"
  (DEVLOG); still open how much filling in P02 adds. Claude Sonnet repeats the package reference
  (`Kenmerk: PT-…`) at the top of its answer; other models not yet seen.
- The code matrix as .xlsx opened in Excel itself (checked with openpyxl only: values, fills,
  font colours and the frozen pane read back right) and as .docx in Word.
- Two coders on two computers.
- Everything on Windows (recording, printing, the installer and the Store package): see
  "Testing on Windows" below.
- After the hardening pass: deleting interviews and audio, detaching a study, the job queue.
- The code label on hover, opening a code by clicking its text, the "Apply a code…" picker (now in
  codebook order: the codes used last are no longer on top), and
  the language model dialog's parts turning green across a real multi-part package.
- Language model coding with the smaller fragments: whether a model (Sonnet, a small local one)
  now codes shorter passages with fewer codes each, and whether it misses context.
- Deleting a model layer in a study removes the round's unused codes (real study with several
  interviews), and "Delete all codes" on a real study (the mock backend shares one set of codings
  between its interviews, so its counts were doubled there).
- The layers (hide, merge, delete), colour shades, main codes and the log in the built app
  with a real model's answer (only tested with the mock backend and unit tests).
- With "Clicking a word plays it" off: a click on a word while paused moves the play position
  there (Play starts at that word); while playing, nothing jumps.
- Added 9 December 2026 (evening), only tested with unit tests and the mock backend: the codebook
  as a Word document opened in Word itself (headings in the navigation pane, the bullet list);
  dragging the time bar while paused in a long interview (does the text keep up, and does it not
  fight a manual scroll); a real multi-part package where part 1's new codes are not accepted yet
  (do they show in part 2's instructions, and does the model reuse them).
- Reading back a version corrected in Word in the built app, with a real interview whose start
  and end were cut (unit tests use the app's own Word and Markdown exports).

A local test build: `npx tauri build --bundles app --features metal --config <a config without
updater artifacts>` gives `target/release/bundle/macos/Polarity Transcribe.app` (ad hoc signed,
not notarised).

## Demo project (in the app since 9 December 2026)

An example study comes with every installation (ROADMAP section 17, DEVLOG "a demo project with a
generated interview"). The archive is `src-tauri/resources/demo/polarity-demo.zip` (2.6 MB, a
normal study export in share format 1), bundled through `bundle.resources` in
`src-tauri/tauri.conf.json` and copied into the MSIX by `scripts/pack-msix.mjs`. Practice on the welcome screen or sidebar opens the study.
The tour can also offer it as an opt-in when no import is pending and the study is absent.
`add_demo` (`src-tauri/src/share.rs`) imports it under its own lock (the study lock is only
taken around the study's save), or just returns the id when it is already there. The test `the_bundled_example_study_imports` (pt-core) imports the
bundled file. The sources are in `demo/` (script, Python scripts, the import check);
`demo/.env` (the ElevenLabs key) and `demo/out/` (audio chunks, tests) stay out of git.

Not yet tested by hand: the box on the tour in the built app (installer, MSIX and macOS app), and
the demo itself there (player and word highlighting, the silence and listening-sound tags, codes
and colours, Analysis and Codes tabs, quotes, exports, deleting it).

If the Study, Project or Transcript structures change in a way that breaks the import (the test
above fails), rebuild the zip: `python -I demo/build_demo.py` (free, no ElevenLabs request) and copy
`demo/out/Polarity Transcribe demo project.zip` to `src-tauri/resources/demo/polarity-demo.zip`.
`build_demo.py` writes the colour numbers itself (`family + 10 * shade`, ten families as in
`src/lib/coding.ts`): update it if that palette changes. Running `demo/make_final.py` again is safe,
because it only asks ElevenLabs for chunks that are missing from `demo/out/final/`; but every such
request costs credits, so do not delete that folder without meaning to pay again.

## Microsoft Store (Windows, in progress)

Windows SmartScreen warns about the unsigned installer. The way around it chosen on 8 December
2026 is the Microsoft Store (free for individual developers; the Store signs the package). The
app is reserved in Partner Center under a personal Microsoft account (not the KU Leuven one,
whose tenant does not allow it): name "Polarity Transcribe", Store ID 9NLP1J76H5GW, identity in
`src-tauri/windows/msix/AppxManifest.xml`.

- The release workflow packs an MSIX next to the installer (`scripts/pack-msix.mjs`) and keeps
  it as the run's artifact `microsoft-store-msix`; it is uploaded in Partner Center by hand.
- Packaged, the app's own updater is off and folders under `%LOCALAPPDATA%` are shown where
  Windows really keeps them (`src-tauri/src/package.rs`).
- Test builds so far: run 48106760330 built the Windows installer and the Mac DMG (so the
  Windows-only Store code compiles) but failed packing the MSIX (version placeholder, fixed in
  9932e5f). Run 48112780249 then failed on the large Start tile (makeappx wants a wide tile beside
  it); the tile was dropped in fe432f6, and run 48123431162 built the installer, the DMG and the
  MSIX.
- The MSIX can also be packed locally after a local build (no Actions run needed):
  `CARGO_TARGET_DIR=C:\Developer\ptvk node scripts/pack-msix.mjs` writes
  `C:\Developer\ptvk\msix\Polarity-Transcribe-<version>-Store.msix`, and leaves the loose files in
  `C:\Developer\ptvk\msix\Package`, which install directly in Developer Mode with
  `Add-AppxPackage -Register C:\Developer\ptvk\msix\Package\AppxManifest.xml`.
- 9 December 2026: the locally packed 0.1.4 Store build was installed this way and tried by the
  researcher: microphone permission, the "Microsoft Store" updates line in Settings and the
  looks are fine. The 1.0.0 package with write virtualisation off was packed the same day
  (makeappx accepts the manifest) but not yet installed: Developer Mode was off. Installing it
  is the first Store check in "Testing on Windows"; the single-instance lock was checked with
  the installer build (a second start opens no second app; after closing it starts again).
- Everything to paste into Partner Center (descriptions in English and Dutch, features, search
  terms, the `runFullTrust` justification, notes for certification, age rating answers, the
  screenshot list) is in [STORE-LISTING.md](STORE-LISTING.md).
- Store screenshots are in `docs/store/screenshots/`. First submission
  still to do.
- macOS signing and notarisation: certificate and secrets are set in GitHub Actions; still to
  verify on real macOS hardware with a dry-run notarised DMG (see "Launch of 1.0").

## Testing on Windows (next session, on the Windows PC)

1. `git pull`, then get the newest test build. Start one if needed: Actions → Release → Run
   workflow, leave "draft_release" off (or `gh workflow run release.yml --ref main`). It takes
   about 30 minutes and makes no release.
2. Download the artifacts: `gh run download <run id> -n test-build-Windows -n
   microsoft-store-msix` (or from the run's page on GitHub).
3. **The installer** (`Polarity-Transcribe-1.0.0-…-setup.exe`): SmartScreen will warn (More
   info → Run anyway). This is the build GitHub users get.
4. **The Store package** cannot be installed as it is: it is unsigned, and only the Store signs
   it. To try it before submitting, install it from loose files: turn on Developer Mode
   (Settings → System → For developers), unzip the `.msix` (it is a zip) into a folder, delete
   `AppxBlockMap.xml`, `AppxSignature.p7x` (if present) and `[Content_Types].xml` there, and run
   `Add-AppxPackage -Register .\AppxManifest.xml` in PowerShell in that folder. Remove it
   afterwards with `Get-AppxPackage *PolarityTranscribe* | Remove-AppxPackage`. Both builds
   share one data folder; only one of them runs at a time (starting the other brings the open
   window forward).
5. What to check, in both builds unless marked:
   - first start, the tour and the manual; the model download; a transcription (Vulkan GPU or
     processor), FFmpeg import of an mp3/m4a/video;
   - recording an online interview: microphone permission, the recording test (mic and system
     sound), both tracks; a headset plugged in while the screen is open appears in the lists;
     Bluetooth earphones as output (the test tone plays on the chosen output since 9 December
     2026), and with their own microphone (hands-free mode: does the computer's sound still
     come through?);
   - Print / PDF, copying to the clipboard, exports opened in Explorer ("show in folder");
   - Store build only: Settings shows "Updates" (kept up to date by the Store) without a check
     button; "Open folder" opens `%LOCALAPPDATA%\nl.polarity.transcribe` (the same folder as
     the installer build: write virtualisation is off), and the studies are still there after
     uninstalling the Store build; the taskbar and Start icons look right;
   - installer build only: "Check now" in Settings works and says this is the newest version
     (the published 0.1.3 is older than the 1.0.0 test build).
6. If the Store build works: in Partner Center, Apps and games → Polarity Transcribe → Start
   your submission; upload the `.msix` under Packages and fill in the listing (Dutch and
   English), age rating and privacy policy URL.

## Test material (local only, never in the repo or sent anywhere)

A real interview the researcher typed and corrected in Word, with its recording, is in OneDrive
under `Documents/KU/Opdrachten/Methoden/Kwalitatief/` (`participant 2.docx`,
`Interview_REC00005_REC00004_stereo_synced_44k1.mp3`). It is sensitive: process it locally only.
Results on it are in DEVLOG ("typed transcripts linked to the recording").

## Open decisions

- Whether to build the local language model (quote translation first): measured, not built
  (DEVLOG, "a local language model").
- A reading voice (text-to-speech) for quotes: tried and set aside by the researcher on 23 December 2026
  (DEVLOG, "a real quote as the yardstick"). Not to be proposed again unless a much better Dutch voice
  with a free licence turns up.
- Coding follow-ups in ROADMAP "Later": memos beyond a passage's,
  exporting coded passages to Word. A direct link with the Copilot API is not planned.
- Coding without copy and paste, looked into 10 December 2026 and set aside for now. Copilot has
  no API for student accounts (the Chat API needs the paid Microsoft 365 Copilot licence per
  user), so copy and paste stays the route that works with every chat service. A local MCP server
  (about 8 days) works mainly in Claude Desktop and starts the coding in the chat, not in the app,
  which the researcher found confusing. If ever built, the app calling the model itself with the
  user's own API key (Claude, ChatGPT, Gemini; about 10 days) is the route: it starts from the app
  and logs the exact model and reasoning setting, but makes leaving the computer an opt-in, falls
  outside the university's agreements, and needs a paid API account (Gemini's free tier uses the
  data). Models naming their own model in the answer: only as a check next to what the researcher
  fills in, never as the record (version often wrong, reasoning setting unknown to the model).

## How work is done here

- Code, comments, commits and docs in English; the researcher writes in Dutch.
- Commit locally per piece of work; push only when asked. Commit messages end with the
  Co-Authored-By line the session gives.
- Checks: `npm run typecheck`, `npm test` (vitest), `cargo test --workspace`. The browser
  preview (`npm run dev`, port 1420) runs on a mock backend (`src/lib/mock.ts`).
