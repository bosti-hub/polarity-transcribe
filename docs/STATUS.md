# Where things stand

A short note to pick up the work in a new session. Last updated 9 December 2026. The details are
in [ROADMAP.md](ROADMAP.md) (what is built, by section) and [DEVLOG.md](DEVLOG.md) (what was tried,
measured and decided).

## Version

Everything below is part of **1.0.0** (version in `package.json` and `Cargo.toml`; it was 0.1.4
until 9 December 2026, when the next public release was made the first final one). It is on
`main` on GitHub, but **not released**: no `v1.0.0` tag yet. See "Launch of 1.0" below for
what comes first. Pushing a `v*` tag starts the
release build (`.github/workflows/release.yml`); every other push starts CI
(`.github/workflows/ci.yml`) unless the last commit's title contains `[skip ci]`.
Started by hand (Actions → Release → Run workflow) the release workflow is a **test build**:
the Windows installer, the Mac DMG and the Store package are kept as the run's artifacts and no
release is made, so installed apps are not offered anything.

## Launch of 1.0 (to do, in this order)

The first final release goes out three ways at once: the GitHub installer (Windows, unsigned),
the Microsoft Store (Windows, signed by the Store) and a signed and notarised Mac DMG. Nothing is
tagged before the steps marked **before tagging** are done.

**Windows and the Store (on the Windows PC)**

1. **Decide: where the Store build keeps its data** (before tagging; recommended: change it).
   Windows redirects what a Store app writes under `%LOCALAPPDATA%` into the package's own
   folder and **deletes that folder when the app is uninstalled**: every study, transcript and
   the only copy of online-interview recordings would go with it, without a warning. A user who
   moves from the GitHub installer to the Store would also see their old projects next to new
   ones kept elsewhere. Recommended: turn write virtualisation off in the manifest
   (`desktop6:FileSystemWriteVirtualization` disabled with the restricted capability
   `unvirtualizedResources`, Windows 10 2004 / build 19041 and later), so both builds use the
   real `%LOCALAPPDATA%\nl.polarity.transcribe` and nothing is lost on uninstall; the folder
   mapping in `src-tauri/src/package.rs` then goes, `MinVersion` becomes 10.0.19041.0 (1809 is
   out of support, and WebView2 is only certain on newer Windows 10), and the capability gets a
   line in the Store's justification. The alternative is to keep it and warn in the manual, the
   privacy statement and the listing.
2. **One window at a time** (before tagging; recommended). Nothing stops the app from running
   twice (two double-clicks, or the GitHub and Store builds side by side after step 1), and two
   processes would write the same projects and job queue. `tauri-plugin-single-instance` brings
   the open window to the front instead.
3. **The hand tests** (before tagging): "Not yet tested by hand" and "Testing on Windows" below,
   with the installer and the Store package of the same build, and the Bluetooth earphones
   (recording test with the laptop microphone, and with the earphones' own microphone).
4. **Screenshots** for the Store (the list in [STORE-LISTING.md](STORE-LISTING.md)), from the
   example study, in English and Dutch.
5. **Submit to the Store** (after the tag's build): upload the release's MSIX (artifact
   `microsoft-store-msix`), paste the listing, and choose "available but not discoverable" if
   the first days should be quiet. Certification takes hours to a few days. Then put the Store
   link (https://apps.microsoft.com/detail/9NLP1J76H5GW) in the README and the release text.
6. Later, not for 1.0: apply to the SignPath Foundation (free code signing for open source) so the
   GitHub installer stops warning too. Windows on ARM PCs get the x64 package under emulation;
   not tested.

**Mac (on the Mac, best in a separate session there)**

The Apple Developer account (individual) is active. The release workflow is ready for it since
9 December 2026: with the secrets below it signs the app with the Developer ID certificate and
has Apple notarise it; without them it builds as before (ad hoc).

7. **Developer ID Application certificate** (needs the Mac's Keychain): Keychain Access →
   Certificate Assistant → Request a Certificate From a Certificate Authority (saved to disk);
   developer.apple.com → Certificates → + → Developer ID Application (G2 Sub-CA), upload the
   request, download the certificate and double-click it. Then in Keychain Access, My
   Certificates: export the certificate *with* its private key as a .p12 with a strong password.
   Keep the .p12 and its password in a password manager: it cannot be downloaded again.
8. **An app-specific password** for notarisation: account.apple.com → Sign-In and Security →
   App-Specific Passwords (works from any browser). And the **team ID**: developer.apple.com →
   Account → Membership details.
9. **GitHub secrets** (repository → Settings → Secrets and variables → Actions, or `gh secret
   set` on the Mac): `APPLE_CERTIFICATE` (`base64 -i DeveloperID.p12 | pbcopy`),
   `APPLE_CERTIFICATE_PASSWORD`, `APPLE_ID` (the Apple Account's e-mail address),
   `APPLE_PASSWORD` (the app-specific password) and `APPLE_TEAM_ID`.
10. **A test build** (only with the researcher's go-ahead: Actions → Release → Run workflow).
    On the Mac: open the DMG from the run's artifacts; macOS must open the app without any
    warning. Check with `spctl -a -vvv "/Applications/Polarity Transcribe.app"` (expects
    "source=Notarized Developer ID") and `xcrun stapler validate` on the app. Then the Mac
    tests: microphone and system-audio permission when recording (hardened runtime), a Metal
    transcription, FFmpeg import, Print / PDF, the example study.
11. **Words**: the Mac part of the README's install section and of the troubleshooting page
    (`ref-troubleshooting`, nl and en) no longer needs the Gatekeeper workaround.

**The release itself**

12. Tag `v1.0.0` (the release workflow makes a draft), read the draft's text (it says the Mac
    app is signed and notarised: true only after steps 7–10), add what is new since 0.1.3, and
    publish.
13. After publishing: a computer with 0.1.3 (Windows and Mac) must offer 1.0.0 and install it.
    On the Mac the signature changes from ad hoc to Developer ID, so macOS asks once more for the
    microphone and system audio; expected, worth a line in the release text.
14. Backups, if not done yet: the updater key (`~/.tauri`, without it installed apps can never
    be updated again), the Developer ID .p12, and the recovery details of the Partner Center
    and Apple accounts.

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

## Not yet tested by hand (do before tagging v1.0.0)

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
- macOS signing and notarisation: the workflow is ready, the certificate and secrets are not
  there yet ("Launch of 1.0", steps 7–10).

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
- Coding follow-ups in ROADMAP "Later": a .qdc codebook import, memos beyond a passage's,
  exporting coded passages to Word. A direct link with the Copilot API is not planned.

## How work is done here

- Code, comments, commits and docs in English; the researcher writes in Dutch.
- Commit locally per piece of work; push only when asked. Commit messages end with the
  Co-Authored-By line the session gives.
- Checks: `npm run typecheck`, `npm test` (vitest), `cargo test --workspace`. The browser
  preview (`npm run dev`, port 1420) runs on a mock backend (`src/lib/mock.ts`).
