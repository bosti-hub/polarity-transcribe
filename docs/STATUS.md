# Where things stand

A short note to pick up the work in a new session. Last updated 9 December 2026. The details are
in [ROADMAP.md](ROADMAP.md) (what is built, by section) and [DEVLOG.md](DEVLOG.md) (what was tried,
measured and decided).

## Version

Everything below is part of **0.1.4** (version in `package.json` and `Cargo.toml`). It is on
`main` on GitHub, but **not released**: no `v0.1.4` tag yet. Pushing a `v*` tag starts the
release build (`.github/workflows/release.yml`); every other push starts CI
(`.github/workflows/ci.yml`) unless the last commit's title contains `[skip ci]`.
Started by hand (Actions → Release → Run workflow) the release workflow is a **test build**:
the Windows installer, the Mac DMG and the Store package are kept as the run's artifacts and no
release is made, so installed apps are not offered anything.

## Built since 0.1.3 (ROADMAP sections 8 to 15)

- Batch transcription, 30 interview languages, recording online interviews (two tracks), focus
  groups up to 8 speakers, subtitles to broadcast rules, Print / PDF, a personal word list, a
  watched folder.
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
- A modular bilingual manual (`src/help/content/*.{nl,en}.md`, 45 topics with search,
  Beginner/Experienced level switch, student starter path, generated shortcuts and contextual
  `?` / "More help" links) and a six-slide first-start tour covering everything the app can do.
  See [HELP-AUTHORING.md](HELP-AUTHORING.md).

## Not yet tested by hand (do before tagging v0.1.4)

- In the built app on macOS: recording an online interview (permission prompts, both tracks),
  importing `participant 2.docx` with its recording (sync), Print / PDF, copying to the clipboard.
- A .qdpx from NVivo, ATLAS.ti or MAXQDA imported back (only round trips with this app tested).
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
- Quote export with the whisper and TV voice in the built app after the `vibrato` guard (tested with
  the same FFmpeg build on the command line, 60 runs).
- With "Clicking a word plays it" off: a click on a word while paused moves the play position
  there (Play starts at that word); while playing, nothing jumps.
- Reading back a version corrected in Word in the built app, with a real interview whose start
  and end were cut (unit tests use the app's own Word and Markdown exports).

A local test build: `npx tauri build --bundles app --features metal --config <a config without
updater artifacts>` gives `target/release/bundle/macos/Polarity Transcribe.app` (ad hoc signed,
not notarised).

## Demo project (in the app since 9 December 2026)

An example study comes with every installation (ROADMAP section 17, DEVLOG "a demo project with a
generated interview"). The archive is `src-tauri/resources/demo/polarity-demo.zip` (2.6 MB, a
normal study export in share format 1), bundled through `bundle.resources` in
`src-tauri/tauri.conf.json` and copied into the MSIX by `scripts/pack-msix.mjs`. The tour's last
slide offers it with a ticked box while the study `polarity-demo-study` is not on the computer;
`add_demo` (`src-tauri/src/share.rs`) imports it with the study lock held, or just returns the
id when it is already there. The test `the_bundled_example_study_imports` (pt-core) imports the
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
  looks are fine.
- Everything to paste into Partner Center (descriptions in English and Dutch, features, search
  terms, the `runFullTrust` justification, notes for certification, age rating answers, the
  screenshot list) is in [STORE-LISTING.md](STORE-LISTING.md).
- Not yet done: the screenshots and the first submission.
- macOS signing and notarisation (Apple Developer, individual, paid 8 December 2026) are not
  set up yet either; the steps are in DEVLOG ("signing").

## Testing on Windows (next session, on the Windows PC)

1. `git pull`, then get the newest test build. Start one if needed: Actions → Release → Run
   workflow, leave "draft_release" off (or `gh workflow run release.yml --ref main`). It takes
   about 30 minutes and makes no release.
2. Download the artifacts: `gh run download <run id> -n test-build-Windows -n
   microsoft-store-msix` (or from the run's page on GitHub).
3. **The installer** (`Polarity-Transcribe-0.1.4-…-setup.exe`): SmartScreen will warn (More
   info → Run anyway). This is the build GitHub users get.
4. **The Store package** cannot be installed as it is: it is unsigned, and only the Store signs
   it. To try it before submitting, install it from loose files: turn on Developer Mode
   (Settings → System → For developers), unzip the `.msix` (it is a zip) into a folder, delete
   `AppxBlockMap.xml`, `AppxSignature.p7x` (if present) and `[Content_Types].xml` there, and run
   `Add-AppxPackage -Register .\AppxManifest.xml` in PowerShell in that folder. Remove it
   afterwards with `Get-AppxPackage *PolarityTranscribe* | Remove-AppxPackage`. Uninstall the
   installer build first, or test them one after the other, so both do not share one data
   folder.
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
     button; "Open folder" opens `%LOCALAPPDATA%\Packages\OnPolarity.com.PolarityTranscribe_…\
     LocalCache\Local\nl.polarity.transcribe`; the taskbar and Start icons look right;
     uninstalling removes that folder;
   - installer build only: "Check now" in Settings works and says this is the newest version
     (the published 0.1.3 is older than the 0.1.4 test build).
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
- Coding follow-ups in ROADMAP "Later": a .qdc codebook import, memos beyond a passage's,
  exporting coded passages to Word. A direct link with the Copilot API is not planned.

## How work is done here

- Code, comments, commits and docs in English; the researcher writes in Dutch.
- Commit locally per piece of work; push only when asked. Commit messages end with the
  Co-Authored-By line the session gives.
- Checks: `npm run typecheck`, `npm test` (vitest), `cargo test --workspace`. The browser
  preview (`npm run dev`, port 1420) runs on a mock backend (`src/lib/mock.ts`).
