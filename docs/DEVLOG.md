# Developer log

Experiments that were tried and not (yet) adopted, with what was measured and why. Newest first.
Decisions that did make it into the app are in [ROADMAP.md](ROADMAP.md).

## 23 December 2026, evening: a real quote as the yardstick, and what a reading voice would give

The researcher found all three voices still hard to follow and gave the quote they use as a benchmark: 41
words, a real room, two recorders on a table that both hear everyone; the words are only about 5 dB
above the gaps between them. Words wrong (Whisper turbo against the researcher's own text; one word is
2.4 points; pink noise added at 12, 8 and 5 dB below the speech):

| | quiet | 12 dB | 8 dB | 5 dB |
|---|---|---|---|---|
| original as exported until now (both microphones added up) | 19 | 22 | 27 | 57 |
| **original, microphones lined up** | 16 | 16 | 8 | 19 |
| TV, build 211 | 38 | | | 89 (at 3 dB) |
| **TV now** / lower / higher | 11 / 11 / 5 | 12 / 8 / 13 | 13 / 10 / 14 | 23 / 11 / 28 |
| neutral / whisper | 72 / 41 | 70 / 75 | 71 / 70 | 76 / 77 |
| a system voice reading the text, phrase by phrase in the original rhythm | 3 | 8 | 11 | 19 |

- **Two microphones added up** sound hollow: here the voice reached the second 0.6 ms later. They are
  lined up per second of sound now, and where they do not hear the same (a microphone each), the one
  with the speech is followed (`crates/core/src/clean.rs`).
  A review before the release build found that this could go wrong with a microphone each: a "yes" of
  the listener, a bump or a rustle on a silent track took a second of the speaker out. A track with speech
  of its own is never turned down now, and one that is wired upside down is turned over.
  Weighing two that do hear the same without their low tones was tried as well: 19 and 21% wrong instead
  of 15 and 18% (8 and 5 dB, five kinds of noise each), so that stayed as it was.
- **Recognisability of what is shipped** (the test of below, 8 computer voices): TV 0.37 (3 found), lower
  0.39 (5), higher 0.38 (4), neutral 0.43 (6), whisper 0.33 (3).
- **Rebuilding a voice fails in a real room.** Clean computer voices had hidden that. The TV voice is
  again the recording itself, shifted (WSOLA and resampling), so nothing has to be recognised first.
- **An irreversible disguise cannot be saved this way.** A sturdier whisper from the short-time
  spectrum, smoothed until no harmonic is left (300 Hz), had 56% wrong; smoothed over 120 Hz 22%, but
  that leaves the pitch of higher voices in. The two irreversible voices say now that they need a clear
  recording.
- **A reading voice** (text-to-speech of the pseudonymised quote) solves both: nothing of the voice is in
  it, and it is the clearest of all. The researcher heard it on the benchmark quote and set it aside:
  people are used to near-perfect AI voices, so a lesser one would not be used. Looked into, not
  built: Supertonic 3 (Dutch and English, ONNX, 398 MB, no phonemizer, sets the length of a phrase; weights OpenRAIL-M, upstream archived in September
  2026), Canora Dutch (Apache-2.0, 164 MB, needs espeak-ng as a separate program), Piper voices (also
  Flemish; engine GPL). The voices of macOS may not be used outside personal, non-commercial projects.
- **Voice conversion** (speech in, another voice out, same rhythm) was left: no model with a free
  licence, ready ONNX files and good Dutch. In a test of August 2026 (arXiv 2608.27360) one system got 17
  to 23% of Dutch words wrong on clean recordings.

## 23 December 2026, later: the disguised voices easier to follow

The researcher listened to build 210 on their own recordings: the TV voice too heavy, the neutral voice and
the whisper too hard to follow to be of use. The figures below had not shown that: a recogniser guesses
from context. So a harder test: sixteen sentences that make no sense ("De natte klok fietst over een
dunne kaas"), five computer voices, and once more with pink noise over the *result* (3 dB below it).

| Words wrong | Quiet | With noise |
|---|---|---|
| original | 3.8% | 20.8% |
| TV of 1.0 / build 210 / **now** | 4.3 / 6.2 / **4.5%** | 15.0 / 14.2 / **9.0%** |
| neutral, build 210 / **now** | 8.5 / **6.8%** | 20.7 / **13.7%** |
| whisper of 1.0 / build 210 / **now** | 7.2 / 7.7 / **5.8%** | 28.7 / 20.5 / **14.5%** |

(With noise the disguised voices do better than the original because they are made evenly loud and
brighter.) Every step was switched on alone to see what it cost, from 24.7% with noise for the bare
rebuilt voice: one level below 560 Hz made it 41%, 24 bands 34%, averaging over 25 ms 29%. All three are
gone.

- **The melody** is now taken out by what is known instead of by blurring: of every band, the part that
  goes with the pitch of that moment (and its square) is subtracted (`without_melody`). The attack below,
  with squares of the bands added, then finds 0.08 or less from 110 to 220 Hz and 0.25 at 280 Hz
  (0.56 without this step).
- **Stress** in the neutral voice follows the loudness, which is in the file anyway. On natural speech
  its pitch does not go with the real one (correlation between -0.41 and 0.23, 0.0 on average).
- **TV:** pitch a little less far, mouth 14 to 18% instead of 23 to 32%, the second voice softer.
- **The price** is in recognisability by the voice model: TV 0.39 (3 of 8 found), neutral 0.43 (6 of 8),
  whisper 0.33 (2 of 8). A mouth change of 6 to 10% instead of 15% was no clearer and found 7 or 8 of 8.

The numbers in the next section are those of build 210.

## 23 December 2026: disguised voices that cannot be turned back, and a TV voice that sounds like one

**Why.** The TV voice of 1.0 lowered pitch and formants together by 12 to 20% (FFmpeg `asetrate`). That
is about the difference between women and men: a woman became an ordinary man, and a man too low to
follow. It is also one hidden number, and the literature says such a shift can be searched for and
undone (Zheng et al. 2020, arXiv 2009.06863; the McAdams and warping baselines of the VoicePrivacy
Challenges). What throws information away cannot be undone: the pitch, the phase, the fine shape of
the spectrum, the long-term average.

**What.** `crates/core/src/disguise.rs` takes speech apart like the WORLD vocoder (pitch by YIN and a
best path; CheapTrick envelope) and builds a new voice from the envelope only. *TV*: aimed at a
height past the other sex, in pitch and in mouth, with the speaker's melody flattened by a third and
a second voice a fourth lower. *Neutral*: a made-up pitch around 150 Hz for everyone. *Whisper*:
noise only. For the last two the envelope is reduced to 24 bands, its long-term average replaced by
that of average speech, and the vocal tract moved to the other side of the middle and bent by a
random amount.

**Measured** with eight computer voices (macOS voices in Dutch and English, and the two of the example
interview); real voices are still to be judged by ear. *Words wrong*: Whisper turbo's errors with
pink noise and echo added (without those, all stay between 1 and 2%). *Like the speaker*: cosine
with another recording of the same voice in the app's voice model; the app calls 0.45 to 0.60 a
question and above that the same person. *Found*: how many of the eight are most like themselves.

| | Words wrong | Like the speaker | Found |
|---|---|---|---|
| original | 5.2% | 0.97 | 8 of 8 |
| old TV | 6.5% | 0.43 | 5 |
| old whisper | 9.3% | 0.28 | 1 |
| **TV** | 7.3% | 0.25 | 1 |
| **neutral** | 9.7% | 0.37 | 5 |
| **whisper** | 12.0% | 0.29 | 2 |

- Bringing everyone's vocal tract *to* the middle, the first idea, left too much: 0.61 and 7 of 8
  found. Moving it *past* the middle, with fewer bands, is what helped.
- A whisper of a noisy recording whispers the noise too: 26% of the words were wrong until the
  background is taken out first (`without_background`).
- The neutral voice is found more often than the whisper because its small movements still sound
  like speech of a person; no disguise by signal processing makes someone unrecognisable to who
  knows them. The app says so.
- **Is the melody really gone?** A reviewer tried to win it back: rebuild voices with a known melody,
  disguise them, train a linear model on other speakers and let it guess. With high voices it could,
  in part (correlation 0.42 around 280 Hz, 0.09 around 110 Hz): below about 560 Hz the envelope is
  measured at one or two harmonics and follows them. That part is now one level (`level_bottom`):
  0.14 at 280 Hz, and 0.08 or less at 110 to 240 Hz.
- Creaking voices (28 to 60 pulses a second) were taken for breath, and their pulses stayed audible one
  by one; they are looked for apart now (`creak`). And a word of 0.3 s with 2 s of margin came out
  silent or roaring, because the loudness was measured over the pauses.
- A recogniser is not a listener: the whisper is probably harder for people than the figures say.

To measure again: `pt disguise`, `pt alike` and `pt pitch` (crates/cli).

**Subtitles in the video.** A track next to the copied picture and sound (`mov_text` in MP4/MOV,
SubRip in MKV), not burned in: that needs a video encoder, and the free one (x264) is GPL. Tried
with H.264, HEVC, VP9, ProRes, MPEG-2, MPEG-4 and WMV in MP4, MOV, MKV, WebM, TS, AVI, WMV, FLV and
MPG. Found on the way: `.mpg` files had never worked, because FFmpeg without its MPEG video probe took
the picture for MP3.

## 22 and 23 December 2026: a test round before 1.0.1

Eight reviewers (AI agents), each with its own copy of the code and one part of the app, had to prove
every finding with a failing test; what held up was checked again and merged. Beside that the built Mac
app was driven by scripts through its own window and backend (start, practise, import, transcribe,
cancel, resume, edit, code, export, ZIP, damaged and read-only files, closing with unsaved text). The
commits "QA: ..." say what was fixed. What is worth remembering:

- **What unit tests did not see.** Quotes with beeps as .m4a never worked (FFmpeg loses the channel
  layout after `aeval`); only the real FFmpeg shows it. `quotes_can_be_saved_in_every_voice_and_format`
  runs all 18 combinations where there is an FFmpeg.
- **Rules belong to people, not to the export.** The transcript text was always pseudonymised well; the
  leaks were in what surrounds it: a code or study named after someone from an interview that was not in
  the export. `src/lib/studyRules.ts` is now the one place where study-wide rules come from, and
  `src/qa` clicks through the export dialogs with names planted in every field.
- **Leaving a study** must take along what the interview needs of it: its codes and its pseudonym rules.
- **Transcribing again** works in the job folder and replaces text and audio together at the end, so
  Stop, a failure or a crash leaves the corrected transcript as it was.
- **A window that macOS hides is suspended** once nothing happens in it (screen off, or covered by
  another window). A batch run goes on, because every progress event wakes the page, but the watched
  folder looks every 15 seconds with a timer and stood still: a new recording was not taken in 75 s.
  With `backgroundThrottling` off in `tauri.conf.json` (macOS 14 and later) it was taken after 26 s.
- **Whisper's word ends are not where a word ends.** Often the end is where the next word starts. When
  a silence was cut out in between, "arts." ran over all of it, and with two tracks the filter for the
  other speaker's voice dropped the word: the last word of a turn. Words are now held within the
  piece of audio they were heard in (`Chunk::within_piece`). On the demo as two channels "the hard part"
  lost its last word before and keeps it now; five minutes of Dutch on one track came out the same,
  889 words.
- **"Oké." for 20 seconds of speech:** the style prompt can make the recogniser answer a whole chunk
  with one word. A chunk with 5 s or more of speech without a word is tried again, at last without
  the prompt.
- **Speed on an idle GPU** (Apple M5): 43 s of audio in 8.5 s for the whole job, short as it is.
- **Large study** (60 interviews of 90 minutes, 9,000 passages, in the built app): Codes opens in 1.1 s,
  Analysis in 0.9 s (4.7 s before the passages were drawn 400 at a time), the matrix at once. One of
  those interviews opens in the editor in 1.8 s, and a key press takes 36 ms.

## 22 December 2026: checking 1.0.1 on the Mac

- **The app could close at startup without a word.** `recover` returns an error when the journal of a
  study-wide change cannot be restored, and an error in Tauri's `setup` is a panic (seen on macOS
  as exit code 134; on Windows there is no console to show it). Two cases were reproduced in a
  release build: an unreadable journal, and an interview whose folder was removed by hand. The
  second no longer matters (nothing to restore there); for the rest a native message explains it.
- **A failing save locked the researcher in.** Since the save guard, going back and closing the
  window both waited for a save that could not succeed. Leaving now asks.
- **Agreement in the methods paragraph is opt-in.** It is calculated from the coding as stored, and
  settling differences changes that coding, so afterwards the figure is too high. The app cannot
  tell whether differences were settled, so the researcher decides.
- **Speed:** a run of 60 s measured 3 to 4 times real time, but another program kept the GPU at 91
  to 98%. Earlier runs on this Mac (November and 15 December) were 15 to 22 times, and the speech
  engine did not change since 1.0.0. Measure again on an idle GPU before drawing conclusions.

## 12 December 2026 (evening): Word round-trip silences, pseudonymised side-panel cards, and form button types

Three demo bugs reproduced with regression tests and fixed:

1. **Silence length lost in the Word round trip (`src/lib/manual.ts`, `src/lib/align.ts`).**
   When importing a corrected Word export (`CorrectedImportDialog` → `resyncTranscript` →
   `syncWords`), a leading silence at the start of a turn (such as `[silence 4.5s]` placed by
   `assemble.rs`) had `before = null` and `after = firstWord.s`. `syncWords` set
   `it.s = before ?? after` and `it.e = Math.max(it.s, after)`, collapsing the silence to
   `[silence 0.0s]`. Fixed `syncWords` so leading silences anchor their end at the first word
   and preserve their duration backwards (and placed silences before annotations/backchannels so
   adjacent notes land on the right side). Also added `pauseBefore` support to `timesFor` so
   unmatched/edited words next to a written silence do not swallow it or cross to the wrong side
   of it. On a real interview (82 silences) a first version still changed the shown length of 39, by
   up to 0.3 s, because it stretched a silence to the room between the words; silences are measured
   on the audio and rarely fill that room. A silence of the same written length in the same place now
   keeps its measured times, and any other keeps the length as written.
   Covered in `src/lib/resync.test.ts` and `src/lib/align.test.ts`.
2. **Proposal cards, coded passages and quotes showing original names (`src/editor/CodesPanel.tsx`,
   `src/editor/panels.tsx`, `src/screens/Editor.tsx`).**
   With "Show pseudonyms in transcript" enabled, `Editor.tsx` only pseudonymised the ProseMirror
   document decoration layer while passing raw passages and speaker labels to `CodesPanel` and
   `QuotesPanel`. Passed `pseudonyms={showPseudonyms ? previewRules : undefined}` to both panels
   for display-only rendering (matching the transcript's `"—"` placeholder for blank replacements)
   across proposal passages/reasons/speakers, coded passages/memos/speakers, and saved quotes,
   leaving stored text, memos, and passage timestamps untouched. Covered in
   `src/editor/codesPanel.test.ts`.
3. **Language toggle and shared buttons submitting forms (`src/components/ui.tsx`,
   `src/components/FirstTime.tsx`, `src/components/QuoteExport.tsx`, `src/components/Tutorial.tsx`).**
   `Segmented` buttons had no `type="button"`, so clicking Dutch/English in `NewStudyDialog` (and
   `StudySettingsDialog`) submitted the `<form>` immediately. Audited all `<form>` elements and
   shared buttons: added `type="button"` to `Segmented`, `Dialog`'s close button, `FirstTime`'s
   dismiss button, `QuoteExport`'s format radio buttons, and `Tutorial`'s close button, and
   defaulted `Button` and `IconButton` to `type = "button"` (fixing `IconButton` inside
   `StudySettingsDialog`'s `VoiceSection` form while keeping explicit `type="submit"` intact).
   Covered in `src/components/ui.test.ts`.

## 12 December 2026 (afternoon): inline "Said by…" sentence counting with titles/abbreviations

Assigning `"Hello, Dr. Rogers."` in the Carl Rogers *Gloria* transcript via **Said by…** split the
paragraph into a new speaker turn instead of turning it into an inline reply (`[P01: Hello, Dr.
Rogers.]`). `sentenceCount` (`src/editor/plugins.ts`) split naively on `/(?<=[.!?…])\s+/`, so the
period in `Dr.` made it count 2 sentences. Updated `sentenceCount` to ignore non-sentence-ending
periods in titles (`Dr.`, `Mr.`, `Mrs.`, `Ms.`, `Prof.`, `dhr.`, `mevr.`, `mw.`, `ir.`, `drs.`,
`Ph.D.`, …), multi-letter dotted abbreviations (`o.a.`, `d.w.z.`, `e.g.`, `i.e.`, `z.B.`), common
abbreviations (`bijv.`, `bv.`, `ca.`, `nr.`, `etc.`/`enz.`/`usw.` before lowercase), and initials
(`C. R. Rogers`, excluding English `"I."`), covered in `src/editor/selection.test.ts`.

## 12 December 2026 (afternoon): expanded audio/video import formats (dictaphones, cameras, phones)

Audited real-world recording formats used by students and qualitative researchers against both
`AUDIO_EXTENSIONS` (`src/lib/platform.ts`) and our minimal LGPL-only FFmpeg sidecar
(`scripts/build-ffmpeg.sh`):

- **Expanded UI / picker / drop / batch / watch extensions** from 19 to 40: added `m4b`, `mp2`,
  `w64`, `spx`, `aifc`, `awb`, `3ga`, `dss`, `gsm`, `mka`, `weba` (audio) and `3g2`, `wmv`, `avi`,
  `ts`, `mts`, `m2ts`, `mpg`, `mpeg`, `flv`, `mxf` (video).
- **Expanded bundled FFmpeg 7.1.5 sidecar** (still 100% pure LGPL 2.1+, zero external libraries
  besides LAME, static Windows build `4,130,816 bytes` / `3.9 MiB`, self-test passed):
  - Demuxers added: `dss` (Olympus/Philips PocketMemo dictaphones), `gsm`, `avi` (classroom/lab
    observation cameras), `mpegts` (AVCHD camcorders `.mts`/`.m2ts` and OBS crash-safe `.ts`),
    `mpegps` (`.mpg`/`.mpeg`), `flv`, `mxf` (journalism/studio cameras).
  - Decoders & parser added: `dss_sp`, `wmav1`, `wmavoice` (fixes Olympus/Philips/Windows voice-mode
    `.wma` files that previously failed despite `.wma` being listed), `speex`, `gsm`, `gsm_ms`,
    `nellymoser`, `pcm_s32be`, `pcm_f32be`, `pcm_dvd`, `adpcm_ima_qt` (Apple QuickTime/iOS `.caf`
    and `.mov` IMA4), `adpcm_ima_oki`, `adpcm_g722`, `adpcm_g726`, `adpcm_g726le`, plus `gsm`
    parser.
  - Proprietary/encrypted formats that FFmpeg cannot read (`.ds2` DSS Pro, legacy Sony `.dvf`/`.msv`,
    DRM `.m4p`) are documented in `record-import.{nl,en}.md` so users know to convert them to WAV/MP3
    in the recorder's software.
- **Noted for later (deliberately deferred for now):**
  - **Multi-track video recordings** (e.g. OBS Studio `.mkv`/`.mp4` or camera files with separate
    Track 1 = mic and Track 2 = system audio / second mic): `import.rs` currently reads only the
    first audio stream (`-map 0:a:0`), silently ignoring stream 2. A future improvement should detect
    multiple audio streams in `ffmpeg::probe` and offer to import them as separate speaker tracks
    (or mix them).
  - **4+ channel poly-WAV** (Zoom H6, PodTrak P4, RØDEcaster, Tascam DR-40X): imports cleanly via
    stereo downmix (`aformat=channel_layouts=stereo`), without separating channels 3+ into their own
    speaker tracks.

## 12 December 2026 (afternoon): Setup preview CORS silence fix and non-fighting timeline scroll

Testing with the Carl Rogers demo videos caught two bugs in the Prepare / Setup panel:

1. **Silent preview for copied AAC files with `previewGain !== 1` (`TrimPanel.tsx`).**
   `Carl Rogers Counsels An Individual On Anger.mkv` (Opus) was re-encoded on import with its gain
   baked in (`previewGain = 1.0`), so `<audio>` played directly. `Carl Rogers And Gloria.mp4`
   (127 kb/s AAC) was stream-copied to `source1.m4a` and applied its `1.93×` lift via Web Audio
   (`createMediaElementSource`), but `TrimPanel.tsx` omitted `a.crossOrigin = "anonymous"`. In
   WebView2/Chromium (`tauri.localhost` loading `asset.localhost`), CORS-tainted media routed
   through `MediaElementAudioSourceNode` silently outputs zeroes. Setting
   `a.crossOrigin = "anonymous"` before `a.src = url` (matching `src/editor/player.ts`) fixes
   preview playback for every quiet stream-copied `.mp4`/`.m4a` file.
2. **Timeline snapping back on scroll/zoom during playback (`timelineModel.ts`, `TrimPanel.tsx`).**
   `setPlayhead(t, true)` checked `playhead < viewStart || playhead > end` on every animation frame,
   so panning or dragging the overview viewport away from the playhead immediately snapped back
   16 ms later. Replaced with DAW-style edge-crossing follow + a 3 s manual pan/zoom grace period
   (`MANUAL_VIEW_GRACE_MS`): the view only pages forward when the playhead itself crosses past the
   right edge, stays steady indefinitely once the user navigates elsewhere, resumes auto-paging
   automatically when the user clicks to seek in the new region, and reveals an off-screen playhead
   once when pressing Play (`revealPlayhead`).

## 12 December 2026: removing playback bleed-ducking, peak-safe online gain, and LLM multi-part coding fixes

Follow-up testing of `build 171` on an imported offline two-microphone interview (`Methoden CoPilot`
`P01`, `participant 1.mp3`) exposed two problems with running automatic playback DSP across all
`Method::OwnMic` recordings:

1. **Stacked gain clipping.** `import.rs` had already normalised `participant 1.mp3` by `4.71×`
   (`+13.5 dB`) so `source1_r.pcm` peaked at `-0.21 dBFS` (`0.9765`, RMS `-19.77 dBFS`). Because
   `playback_gains` looked only at high-passed RMS and did not check peak headroom, it stacked
   another `+6.8 dB` on top, slamming `2,070` samples in one 6.5 s window above `0.80` (`130` above
   `0.95`, RMS `-12.95 dBFS`) into the soft limiter and producing audible overmodulation.
2. **Wrong scope for offline two-mic interviews.** Imported room recordings (`P01` `18 dB`
   separation, `P02` `7 dB` separation) also use `Method::OwnMic`, where dynamic bleed-ducking and
   loudness processing are a liability rather than a help.

Decision: **keep `estimate_bleed_lag` for Whisper speaker attribution and the Multi-Role WASAPI +
setup/echo-test improvements, remove dynamic playback bleed-ducking completely** (along with
`playback_raw.m4a`, the 3-mode editor switch, and `_original` audio export — keeping the player bar
simple with the user-controlled `Stemhelderheid` toggle and channel selector), and replace
`playback_gains` with `activity::online_playback_gains`:
- **Strict scope:** runs *only* on in-app online recordings (`original_path.is_empty()`, single
  dual-track source, clean digital system track `ratio_speaker1_db >= 35 dB`) — never on imported
  offline files.
- **Peak-safe static linear gain:** capped by both `PEAK_CEILING = 0.50` (`-6.0 dBFS` on 99.5th
  percentile of 100 ms bins) and `ABS_CEILING = 0.85` (`-1.4 dBFS` on the single loudest sample),
  plus `NOISE_CEILING = 0.016` (`-36 dBFS`) and `MAX_GAIN = 4.0` (`+12 dB`). Zero dynamic envelope,
  zero soft-limiter coloration, zero possibility of clipping.

Also fixed two bugs in multi-part LLM coding (`ModelDialog.tsx`, `StudyCodebookGuide.tsx`,
`coding.ts`):
- **Pseudonymisation confirmation reset between parts:** `packageFingerprint` previously hashed
  `codes` unconditionally, so accepting part 1's proposals (adding new codes to the study) reset
  the pseudonymisation checkbox before part 2 even during open coding (where the codebook is not
  sent). `packageFingerprint` now excludes `codes` during open coding and is evaluated after
  restoring `fresh` for an in-progress round.
- **Second coding layer on part 2 of the first interview:** when a study started with 0 codes, part
  1 saved `fresh: false` (`StudyCodebookGuide` only set `pt.coding.fresh = "1"` when
  `codes.length > 0`, and `ModelDialog` saved `fresh: codes.length > 0 && fresh`). After accepting
  part 1 created codes, returning via Study → Coding (or staying in the editor) flipped `fresh` /
  `complete`, causing `roundFor` to start a second round (second layer). Open-coding rounds now
  always record `fresh: true`, `StudyCodebookGuide` always sets `pt.coding.fresh = "1"`, and
  `ModelDialog` restores open vs. fixed mode for any in-progress round (including pre-fix legacy
  in-progress rounds).

## 12 December 2026 (earlier, superseded above): playback bleed-ducking polish, 3-mode editor audio switch and `_original` audio export

Testing `build 171` on a real Windows desktop recording (`8445cefc`, Sony A7C2 USB mic + desk
speakers, YouTube speaker saying *"Charlotte Labbé"*) turned up two artifacts in `playback.m4a`
(while Whisper transcribed every word cleanly from raw PCM):

1. **Unconditional ducking of clean tracks.** `polish_playback_track` ran bleed-ducking on both
   channels, so during a turn handoff (`20.1–20.2 s`) the clean digital system-audio track (`R`,
   `ratioSpeaker1Db = +59.5 dB`, zero mic bleed) was attenuated by `-28.0 dB` and `-19.6 dB`
   (`-29.8 → -57.8 dB`, `-19.4 → -39.0 dB`). **Fix:** per-channel ducking is now gated on actual
   audible bleed (`duck = [b.ratio_speaker2_db > -25.0, b.ratio_speaker1_db < 25.0]`), so digital
   system audio on online calls and headphone/close-mic tracks are never ducked.
2. **Breath-pause pop and aggressive boost.** A 300 ms mid-sentence pause right before *"Charlotte
   Labbé"* (`11.2–11.4 s`) split `spans[1]` (`MAX_GAP = 288 ms`), letting channel `L` pop open to
   `+10.8 dB` at `11.6–11.8 s` and slam back to `-42.9 dB` right on *"Char-"*. **Fix:**
   `polish_playback_track` now bridges short `<= 0.85 s` gaps inside `other` before computing the
   ducking envelope (while `own` with `0.20 s` guard still overrides immediately), smooths ramps
   to `60 ms`, and `playback_gains` targets `TARGET_RMS = 0.048` (high-passed `frame_power`,
   landing full-band speech calmly around `-20..-22 dBFS` instead of `+10.8 dB` on normal mics).

Measured on copies of the real desktop recordings (`pt-cli`):
- **`8445cefc` (Sony A7C2 + speakers):** channel `R` max attenuation across the full recording
  dropped from `-28.0 dB` to `0.30 dB` (AAC quantization floor, `0.0 dB` at `20.1–20.2 s`); channel
  `L` bleed across *"Charlotte Labbé"* (`10.6–12.7 s`, including the 300 ms breath pause) stays
  flat at `-28.0 dB` with zero popping; S1 boost calmed from `+10.8 dB` to `+6.95 dB`.
- **`a2b3c123` (Fifine USB + speakers, `ratioSpeaker2Db = -32.5 dB`):** channel `R` max drop
  `0.25 dB`, no unnecessary ducking on `L`, quiet mic cleanly lifted by `+13.05 dB`.
- **`playback_raw.m4a` fidelity:** median abs diff vs. raw PCM is `0.01–0.02 dB` (`L`) and
  `0.06 dB` (`R`).

User-facing controls added alongside the fix:
- **Dual playback rendering (`pipeline.rs`, `commands.rs`).** Whenever `Method::OwnMic` modifies
  playback audio (`duck` or `gain > 1.05`), `render_playback` writes both `playback.m4a` (filtered)
  and `playback_raw.m4a` (untouched aligned/trimmed stereo) in a single PCM pass, exposed as
  `hasRawPlayback` on `ProjectView`. Mono / untouched recordings write only `playback.m4a`.
- **3-mode audio switch in the Editor (`player.ts`, `Editor.tsx`).** When `hasRawPlayback` is true,
  the player bar's single Voice clarity toggle becomes a compact `Origineel | Gefilterd | Helder`
  (`Original | Filtered | Clarity`) segmented switch (defaulting to `Gefilterd`), seamlessly
  swapping `playback_raw.m4a` ↔ `playback.m4a` while preserving playhead position, speed, channel
  choice and play state.
- **Optional unfiltered `_original` export (`ExportDialog.tsx`, `commands.rs`).** Under "Include
  audio", when `hasRawPlayback` is true, a progressive-disclosure sub-switch (`pt.exportOriginal`,
  off by default) also writes `<name>_original.<ext>` from `playback_raw.m4a` in the chosen format
  so timestamps remain 0:00-aligned with the transcript.

## 11 December 2026 (late evening): resilient (online) recording and About build number

Following the Bluetooth probe below (Nothing Ear (3a) on macOS), we built the two longer-term
ideas straight away and turned the recorder into an online + in-room recorder ("(Online) interview
opnemen" / "Record an (online) interview"). A passive third "backup track" on built-in laptop
speakers and microphone was considered and set aside: while headphones are worn, built-in speakers
carry silence and the laptop mic misses the remote voice, and identifying built-in hardware
reliably on Windows desktops/docks is brittle. Instead, tracks 1 and 2 themselves are now
self-healing:

- **Segment-based tracks with auto-reconnect and failover (`crates/core/src/record/`).** Each
  track writes numbered segments (`microphone_001.pcm`, `microphone_002.pcm`, …) with their own
  sample rate onto one shared monotonic clock and updates `recording.json` atomically after each
  switch (legacy single-file `recording.json` folders still render and recover). A dedicated
  watchdog watches OS topology events (macOS `kAudioHardwarePropertyDefaultInputDevice` /
  `DefaultOutputDevice` + per-device `NominalSampleRate`/`DeviceIsAlive`; Windows
  `IMMNotificationClient` across both `eConsole` and `eCommunications`), follows default changes,
  falls back automatically to the system default if a pinned device disappears, reopens stalled
  microphones (> 3.5 s without callbacks), and supports live manual microphone switching
  (`switch_recording_microphone`).
- **Global system-audio capture.**
  - **macOS 14.6+ (`record/macos.rs`):** replaced cpal's device-pinned tap with a direct Core
    Audio Global Process Tap (`CATapDescription::initStereoGlobalTapButExcludeProcesses:`), which
    captures all other applications regardless of output device (including eqMac/virtual outputs),
    avoids cpal 0.18's duplex-device bug (where USB headsets / audio interfaces with input
    channels opened their mic instead of a tap), and rebuilds cleanly when the default output
    changes or switches sample rate (Bluetooth A2DP ↔ HFP). Live testing on Apple Silicon
    (macOS 26.4.1 with eqMac) caught a Core Audio deadlock: `kAudioAggregateDeviceTapAutoStartKey`
    set to `true` combined with calling `AudioDeviceStart` inside `GlobalTap::open` (before the
    microphone started) parked `HALS_MultiTap` in autostart-wait while system audio was silent,
    causing `BuiltInMicrophoneDevice` `AudioOutputUnitStart` to time out every 14 s with
    `Error: 0x3C` (`ETIMEDOUT`). Setting `tapautostart` to `false`, deferring `AudioDeviceStart`
    to `GlobalTap::start` (after the mic starts), and gating callbacks on `started_cell` resolved
    the deadlock; verified live on MacBook Air across `the_chime_is_heard_on_the_computers_sound_track`,
    `switching_microphone_writes_a_second_segment`, and `switching_microphone_while_system_tap_is_silent_does_not_stall`.
    A second live recording test with eqMac active uncovered virtual-router double-capture:
    apps played to `EQMOutputCapture` while `com.bitgapp.eqmac` replayed the processed audio
    30.4 ms later to `BuiltInSpeakerDevice`, so a global tap summed both streams (measured
    autocorrelation +0.502 at 30.4 ms, creating a hollow 33 Hz comb filter that hurt Whisper
    transcription). `GlobalTap` now excludes known audio-router/EQ relay processes (eqMac,
    Boom 3D, Background Music, SoundSource, Loopback, Audio Hijack, Sonarworks, RØDE Connect,
    Wave Link, Krisp, etc.) plus any companion app matched dynamically from active third-party
    HAL output plugins (`com.vendor.app.driver` -> `com.vendor.app`), and rebuilds if a new
    router process appears mid-recording. Live benchmark on MacBook Air with eqMac active:
    autocorrelation dropped from 0.4349 @ 31.75 ms (active 430.1 ms, peak 0.2275) to 0.0494
    noise floor (active 398.4 ms for a 400 ms signal, peak 0.1527).
  - **Windows (`record/windows.rs`):** initially tried WASAPI Process Loopback
    (`VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK`), which worked in isolation (`0.1500` chime peak),
    but live testing on the Windows desktop with OBS Studio (`obs64`) routing the Fifine USB
    microphone to `CABLE Input (VB-Audio Virtual Cable)` exposed a fundamental Windows API
    limitation: Process Loopback captures every render stream on every endpoint in the OS —
    including virtual microphone cables that never play through speakers — and
    `AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS` only allows excluding one single PID (our own process),
    not virtual-mic or audio-router relays. As a result, OBS's processed mic feed leaked digitally
    into the computer-sound track (+0.992 correlation, +56.6 ms delay, +17.2 dB louder than raw
    mic), causing severe slapback echo and breaking speaker attribution. Replaced Process Loopback
    with **Multi-Role WASAPI Endpoint Loopback** (`AUDCLNT_STREAMFLAGS_LOOPBACK` across both
    `eConsole` and, when distinct, `eCommunications`, with per-endpoint mix-format decoding and
    linear resampling to 48 kHz, right-aligned mixing, idle silence padding, topology-change
    segment switching, and a router-session guard if a virtual `eConsole` relays into a physical
    `eCommunications` speaker). Works identically on Windows 10 and Windows 11 without an output
    picker. Verified live on Windows 11 with Speakers (`eConsole`), Fifine headphone output
    (`eCommunications`) and `CABLE Input (VB-Audio Virtual Cable)`: `CABLE Input` peak `0.000000`,
    `eConsole` chime peak `0.1500`, `eCommunications` chime peak `0.1500`, and all four live
    hardware tests (`the_chime_is_heard_on_the_computers_sound_track`,
    `switching_microphone_writes_a_second_segment`,
    `switching_microphone_while_system_tap_is_silent_does_not_stall`,
    `virtual_cable_output_is_not_captured_on_system_track`) pass.
- **Speaker-bleed lag compensation, playback bleed-ducking & loudness leveling (`activity.rs`, `pipeline.rs`).**
  A follow-up live test on the Windows desktop (desk speakers + Sony A7C2 USB webcam mic vs. Fifine
  USB mic) showed clean speaker separation after the loopback fix (`65.0 dB` on Sony A7C2, `93.0 dB`
  on Fifine), but revealed two remaining real-world issues: (1) USB camera mics buffer audio by
  ~335 ms (measured envelope xcorr `+0.744` at 10 VAD frames = 320 ms), so loud desk-speaker bleed
  (`-18 dB`) trailed S2's turns by 335 ms, creating heavy playback echo and `1.57 s` of false overlap
  at turn edges; (2) quiet USB mics (Fifine at `-35 dB` vs. YouTube `-15 dB`) played back 15–20 dB
  quieter than the remote speaker.
  - `activity::estimate_bleed_lag` now detects delayed asymmetric speaker-to-mic bleed (up to 18 VAD
    frames / 576 ms; requiring `corr >= 0.50` and `+0.15` above zero-lag so synced room mics and
    headphones stay at `0`), aligns `p1`/`p2` power comparisons (with 2 frames / 64 ms room-reverb
    tail), and feeds `Levels` and playback ducking.
  - `render_playback` now runs right after Stage 3 (`Speakers`, still parallel with Whisper) and for
    `Method::OwnMic` smoothly ducks single-speaker bleed (`-28 dB` raw floor with 50 ms ramps, never
    ducking own pauses or genuine overlap) and levels a quiet clean microphone up toward `-18..-20 dBFS`
    (max +13 dB, noise-floor capped at `-36 dBFS`, transparent soft limiter above `0.80`), leaving
    `recording.m4a` completely untouched.
  - Measured on copies of the real desktop recordings: on Sony A7C2, `overlapSec` dropped from
    `1.57 s` to `0.29 s`, stray bleed at turn edges disappeared, and playback echo during S2 turns
    dropped from `-19.5 dB` to `-47.4 dB` (28 dB reduction; reverb tail `-23.8 dB` → `-51.8 dB`);
    on Fifine, S1/S2 playback loudness balance tightened from `-14.9 dB` to `-3.0 dB` while speaker
    bleed dropped from `-48.5 dB` to `-76.2 dB`.
- **Configuration-aware setup advice & live speaker-bleed test (`Record.tsx`, `recordingDevice.ts`).**
  Setup now tailors the bottom guidance to the detected output + mic (warning when open speakers are
  active, and especially speakers + camera/webcam mic; confirming when headphones + non-Bluetooth mic
  are active; offering a USB non-camera fallback mic on desktops without a built-in mic). During the
  3-second chime phase of `RecordingTest`, the app now measures median mic bleed (threshold `>= 0.025`
  and `>= 0.18` of chime peak, calibrated against live Fifine + desk speakers at `0.0141` / `0.094`)
  and flags both heavy speaker echo and soft-but-audible mic levels (`0.01..0.045`).
- **Safety nets & UX (`Record.tsx`, `src-tauri/src/recording.rs`).** Keep-awake sleep lock while
  recording (`keepawake`); free disk-space checks (< 2 GB warn before start, < 500 MB critical
  during recording); Bluetooth microphone detection (`kAudioDevicePropertyTransportType` on macOS,
  `DEVPKEY_Device_EnumeratorName` catching `BTHHFENUM` and `INTELAUDIO` on Windows) with a
  one-click switch to the built-in mic; online vs. in-room mode switcher; live bouncing test
  meters; live device/rate readout and live mic switcher while recording; silent background OS
  notifications when the window is hidden behind Teams/Zoom; and automatic fallback to
  single-channel diarisation when the computer-sound track stayed digitally silent.
- **Build number in macOS About & System information.** `src-tauri/build.rs` now exports git build
  number, short commit and dirty flag to Rust (`PT_BUILD_*`), shown via `AboutMetadataBuilder::short_version`
  in `src-tauri/src/menu.rs` (`1.0.0 (build N · commit)`) and in System information
  (`src-tauri/src/diagnostics.rs`).

## 11 December 2026: a headset connected halfway through a recording

A recording keeps the devices chosen at the start for its whole length: the computer's sound is
a Core Audio tap (macOS) or WASAPI loopback (Windows) on one output device. Connecting Bluetooth
earphones halfway through usually makes them the system's default, Teams and Zoom usually
follow, and the recorded device falls silent: the other person is missing from then on, while
the screen only said "no sound from the computer yet", a text meant for the start.

Following the switch inside one track is not possible yet: a track has one sample rate, and
Bluetooth often uses another (16 or 24 kHz). For 1.0 the app warns instead. The recording status
now says per track which device it records and which device was the system's default at the
start; while recording, the screen reads the outputs every 3 seconds and warns when the default
output is another device than the recorded one and either the default changed or the recorded
device is gone. A device chosen on purpose next to an unchanged default is no change. Sound
still arriving on the recorded device after the switch means the call stayed there, and the
warning goes. Ideas for later: following the switch (a track in pieces with their own rate),
and on macOS a global tap that records all sound whatever the device.

**Bluetooth earphones as microphone and output (Nothing Ear (3a), the same evening).** The
researcher's recording test heard the microphone but not the computer's sound with the earphones
as both. Probing the recorder on the Mac showed why: opening the earphones' microphone switches
them to the hands-free profile, the output's sample rate changes (44.1 kHz to 16 kHz), and the
computer's-sound stream opened just before stops with "Device sample rate changed". It also
happens halfway through a recording, when Teams opens or closes the earphones' microphone. A
track's stream is now opened again when it stops (at most once a second, also when a device
comes back), and a stream at another rate than the track's file is converted to it (linear
interpolation; `Resample`). Checked on the Mac with a probe: recording with the laptop's
microphone and the earphones as output while another stream opened and closed the earphones'
microphone, the computer's-sound track kept running through both switches (before: it stopped
after 0.16 s). The probe's own process had no system-audio permission, so it saw buffers but
silence: whether the sound itself is there is a hand test in the app. On that Mac eqMac puts a
virtual device ("Nothing Ear (3a) (eqMac)") in front as the default output; not tested further.

The record screen also did not make clear that "Record the computer's sound" is what records the
other person: with earphones on, the microphone alone never hears them, while the hint said the
app would tell the speakers apart by voice. The switch is now "Record the other person (the
computer's sound)", and turning it off shows a warning saying the other person will not be in the
recording with earphones on.

Also found: release builds showed "build 1", because the release workflow's checkout was
shallow and the build number counts the commits. It now fetches the whole history.

## 11 December 2026: review and test round before 1.0

Build 114 was driven end to end over WebView2's debug port (playwright-core): tour, settings,
help, import, transcription, the editor, hand and model coding, all ten interview export formats,
every study tab, the matrix in four formats, the study export (ZIP, Word and MAXQDA folders) and
its ZIP read back in as a copy, the example study, a batch run and the record screen. No console
errors. At the same time four review agents read the code by area (coding, exports and privacy,
the editor, Rust storage) and found 38 bugs; each was fixed with a test that failed first, in its
own worktree, and taken onto main. What was worth knowing:

- **Privacy.** A pseudonymisation rule matched "Jan de Vries" only as three words in a row, so in
  any text taken from the transcript as a string (quotes, coded passages, model packages, the
  third-opinion package) "Jan [uhm] de Vries" stayed. Bracketed tokens may now stand between the
  words of a rule; they are kept after the pseudonym. The editor saved a word typed right after
  a filler as part of the filler (fillers were never pseudonymised); it now saves only the
  bracketed token as filler, and filler text is pseudonymised as a safety net. Code names were
  not pseudonymised in the passage, query and matrix files, the participants CSV and the model
  log held real interview names, and a batch run in a study ignored the study's rules.
- **Coding labels.** Answers to two packages pasted at once, the package's own example line
  pasted back, and ranges running backwards or over 30 fragments could put codes on the wrong
  text; they are now refused or left unread. Two codes of one name in one place (rename, move,
  merge, a deleted main code's subcodes) are refused or get the old main code's name after
  them. Deleting a code on the Codes tab left its codings in the interviews.
- **Two coders.** Settling two differences quickly lost the first (both read the same stale
  codings); Keep and merge carried the model's round onto the colleague's coding, so undoing that
  round deleted it; kappa counted the interviewer's uncoded fragments as agreement.
- **Storage.** A recording made in the app has no original path, so the study export could not
  copy it although the manual says it does. Deleting a participant also detached interviews in
  another study (a copied study kept the participant ids); a failed ZIP import left half an
  import; project.json had no lock, so two quick saves could lose one. Each has a Rust test.
- **Editor.** A speaker name with a colon broke the listening sounds on save; text glued to a
  listening sound was lost; a bracketed word such as "[naam 1]" became a note without time;
  [inaudible] over a change of speaker merged the turns; Ctrl+1 to 9 did nothing on AZERTY.
- **Texts.** "1 proposals", "1 of 3 interviews have codes": i18n strings can now hold
  `{n:singular|plural}`.
- **Subtitles.** A cue of one word and 0.3 s at the end of a turn; and with Clean, cues no longer
  ended at silences (the pauses were dropped before cutting).

**Second round, the same day** (build 139 in the app, then three more agents: reading a corrected
version back, the watched folder and shared ZIPs, and a read-only review of everything that leaves
the app):

- **The researcher's own text was linked only when the editor opened.** After transcribing, the
  study's search, quote list, study export and .qdpx import read the recogniser's text, and
  manual.json kept a full copy of the typed text for good. Linking now runs when the job finishes
  (`src/lib/link.ts`, once per project even when two screens ask), readers wait for it, and once
  linked manual.json keeps only a marker; a shared ZIP no longer carries it. Seen on build 139:
  the transcript still held the recogniser's text after the job.
- **Read back.** Moved text in Word counted twice (`w:moveFrom` was read like ordinary text); turn
  numbers and times of lines without a speaker became words; a speaker who speaks once or has a
  long name was not a speaker; a first turn of "Interviewer" was taken for the export's header;
  and a placeholder standing for two terms ("[naam 1]" for "Anna" and "Anna de Vries") was put
  back as the first term everywhere. It is now put back only where the text at that place holds
  exactly one matching term, and otherwise stays and is reported.
- **Privacy (review).** The check read only the words of the turns: a speaker renamed to a real
  name that is never said, or a name in the title, a memo or a code, went into every export while
  the model dialog said the check found nothing. It now reads those too. The study's codebook,
  context and tags were pseudonymised with one interview's rules in model packages and the .qdpx,
  so "Ruzie met Bakker" went raw into an interview without the rule for Bakker (and the codebook
  package showed the name next to its pseudonym); they now get every interview's rules. A name
  typed over misheard words kept the first word's time, so the beep in quote audio fell before it.
  The codebook log saved as a file was never pseudonymised. Quotes were labelled with all the
  interview's participant codes, also those by the interviewer.
- **Codes.** A code "A / B" could stand next to subcode B of A (same label); typing "A / B" in a
  code field now makes or finds the subcode, and labels are unique.
- **Watched folder and shared ZIPs.** A recording was marked seen before its import succeeded, so
  a failed import was never retried; the seen list was cut at 5000 paths, which could import old
  recordings again; a file still being copied could be taken. A shared interview whose "[naam 1]"
  stood for someone else here kept that placeholder; it is now renumbered. A damaged ZIP gave
  "Invalid checksum"; it now says that no interview was added and asks whether the file is
  complete.
- **Queue and batch.** Starting a job saved a copy of the interview read before the job slot was
  taken, so notes saved in between were lost; the status is now set under the project lock on the
  copy on disk. A job thread that panicked freed the slot but left the interview "processing" and
  sent no final event, so the progress screen and a batch run waited for ever; it now ends as
  failed. The progress screen took an interview waiting in the queue for done (and opened the
  editor on the old text) or for interrupted; it now says it is waiting. "Run the rest again"
  transcribed a file a second time when only writing its output had failed and it was kept as an
  interview; it now writes the files from that interview.

## December 2026: getting ready for 1.0 (Store, signed Mac build)

The next public release is the first final one, so the version went from 0.1.4 to **1.0.0** on 9
December 2026 (`Cargo.toml` and `package.json`; the Store package becomes 1.0.0.0). A Store
package's version can only go up, so going to 1.0 now rather than after a first 0.1.4 submission
keeps "first Store release = 1.0". The in-app updater compares versions, so 0.1.3 installs see
1.0.0 as newer.

**Store package, tried locally.** `scripts/pack-msix.mjs` also works after a local build
(`CARGO_TARGET_DIR=C:\Developer\ptvk`), so no Actions run is needed for a Store test. The
researcher installed the 0.1.4 package from its loose files: microphone permission, the
"Microsoft Store" updates line and the icons were fine. Listing texts for Partner Center are in
[STORE-LISTING.md](STORE-LISTING.md).

**Found while preparing:**
- The record screen read the devices once, so a headset plugged in afterwards did not appear. It
  now asks every 3 seconds while setting up (and on `devicechange` and window focus).
- The recording test played its chime through the web view, which always uses the *default*
  output, while it recorded the *chosen* output: with earbuds chosen but the speakers as default
  it reported "no computer sound" wrongly. The chime now comes from the backend on the output
  being recorded (`record::play_chime`); a hand-run test (`--ignored`) checks that the loopback
  hears it, and did on the Windows PC.
- Bluetooth earphones whose own microphone is opened switch to the hands-free profile (mono,
  phone quality). Not testable here; the manual now advises the laptop's microphone with the
  earphones only playing. Whether the loopback still hears the call in hands-free mode is a hand
  test.
- A Store app's writes under `%LOCALAPPDATA%` go to the package's folder, which Windows deletes
  on uninstall: all projects, including the only copy of recorded online interviews. Not
  changed yet; the recommended fix (write virtualisation off) is step 1 of "Launch of 1.0" in
  STATUS.
- Nothing stops two copies of the app from running on the same data; a single-instance plugin is
  step 2 there.

**Done the same day, on the Windows PC:**
- Write virtualisation off in the Store package (see STATUS, "Launch of 1.0", step 1): the
  data folder is the real one, shared with the installer build, and stays on uninstall. The
  restricted capability `unvirtualizedResources` needs Windows 10 2004 (19041), now the
  package's minimum. `package::on_disk` (which mapped paths into the package's folder for
  Explorer) is gone with it.
- `tauri-plugin-single-instance`, registered first: a second start brings the open window
  forward. It releases its lock in `cleanup_before_exit`, which both the updater (before it
  starts the installer on Windows) and `relaunch` (after an update on macOS) run, so updating
  still restarts the app.
- Taking the Store screenshots in a clean data folder showed a bug a new user meets first: after
  the tour added the example study, the study said "0 interviews" until the window lost and
  regained focus. The library had loaded its interviews before the import and nothing told it
  to load again (ZIP import from the library did, through its own reload). `addDemo` and
  `importShare` now bump the library. Also "1 interviews" in the header is now "1 interview".

**Mac signing, prepared.** The release workflow now imports a Developer ID certificate from the
`APPLE_CERTIFICATE` secret into a temporary keychain, finds the "Developer ID Application"
identity and passes it as an extra `--config` (Tauri's documentation does not say whether
`APPLE_SIGNING_IDENTITY` beats the config's ad-hoc "-", so the later config file settles it).
Notarisation uses the Apple ID route (`APPLE_ID`, `APPLE_PASSWORD` as an app-specific password,
`APPLE_TEAM_ID`), exported only when signing, so an unsigned build never tries to notarise. The
API-key route mentioned earlier works too but needs a key file in CI; the Apple ID route needs
three secrets and nothing else. Hardened runtime is on (Tauri's default), and the entitlement for
the microphone was already there. Not run yet: there is no certificate.

**Checked on the Mac (same day).** The day's commits built on the Mac (`--bundles app --features
metal`, ad hoc): typecheck, 218 frontend tests and the Rust tests pass; the bundle holds FFmpeg and
`Resources/demo/polarity-demo.zip`, starts without errors, and Gatekeeper rejects it as expected
without Developer ID. The TV and whisper chains ran 24 times with the app's own FFmpeg on the demo
interview: all gave audible output, none only noise or silence. (The TV voice peaks at full scale:
`alimiter` normalises its output by default. Not changed.) A code review of the day's commits
found no blocker; fixed from it:
- "Put back the version from before the import" restored the kept text without asking, so
  everything edited since a corrected version was read in could be lost (the kept text stays
  until the next corrected version). The menu item now asks first; the toast's Undo, right after
  the import, does not.
- The language model log travels in shared ZIPs (it lives in `extras.json`) while the manual said
  it stays on the computer. PRIVACY.md and the manual now say so. Not made optional: a shared ZIP
  is for people who work together and already holds the full transcript and audio, and the log's
  packages are the pseudonymised text; exports for others (transcript, REFI-QDA, CSV) never hold
  the log.
- Only the last three rounds were kept, and a round holds the codes it made: after a fourth
  package, undoing an older layer left its new codes in the codebook. `keepRounds` keeps an older
  round while its layer or proposals are still there.
- The Record screen lists the devices every 3 seconds, and each listing ran `sw_vers` on macOS;
  the version is now read once.

**Feedback from testing the 1.0 build (9 December 2026, evening).** The researcher coded with a
model in four parts and found: reading in part 3 after 1 and 2 said "no answer yet to part 1, 2,
4" (the summary only looked at the answer being pasted, not at the log), and "See what you share"
always showed part 1. Both fixed. They also asked whether part 2's prompt carries the codes of
part 1: it did not, unless they had been accepted (then they are in the codebook and the prompt
codes deductively with them). Pasting every part in the same conversation, as the hint says,
kept the model's own memory of them, but a new conversation lost them. Now the instructions of a
part name the new codes still waiting from the other parts. Not done: keeping a round in open
(inductive) mode after part 1's codes are accepted; it then codes deductively with at most three
NEW codes per part, which may be too few for open coding of a long interview. Worth watching.
Also added on request: the text follows the playhead when the time bar is dragged, and the
codebook as a Word or Markdown document for writing results.

**ATLAS.ti and .qdpx.** Trying ATLAS.ti, the researcher found only a codebook import (QDC, XLSX)
and no QDPX. ATLAS.ti's manual puts the QDPX import on the start screen (Import Project, or File
→ New → Import Project): it always makes a new project; inside an open project only codebooks can
be imported. So the app's claim stands, and a .qdc export was added for bringing just the
codebook into an existing project. The namespace is `urn:QDA-XML:codebook:1.0`, as in the
official Codebook.xsd (openqda/refi-tools); the PRONOM signature for .qdc writes `1:0`, a typo.
The researcher then opened a .qdpx in ATLAS.ti through Import Project: it worked, codes and
subcodes and the coded passages were there. Two things looked wrong there: the annotation codes
("laughs", "short pause", "u-hm") stood among the real codes, and every document variable became a
document group ("Duur (min)::28.8"). ATLAS.ti has no document variables and uses "Name::value"
groups instead, which is useful for participant and interviewer, so those stay; duration went, and
annotations are no longer codes (they are in the text anyway). Date stays: one group per interview
day is a little noisy in ATLAS.ti, but MAXQDA and NVivo sort and filter on it.

**Mac App Store: a separate track, not for 1.0.** Weighed on 9 December 2026. The Store requires
the App Sandbox, which touches: recording the computer's sound (Core Audio process taps; nothing
confirms they work sandboxed), the watched folder and paths to original recordings (need
security-scoped bookmarks to survive a restart; Tauri has no support), the FFmpeg sidecar
(signed with sandbox inheritance), the updater (off, as in the Microsoft Store build), and the
data folder (a sandboxed app keeps it in `~/Library/Containers/...`, so moving between the two
builds needs a migration). Plus Apple Distribution and installer certificates, a provisioning
profile, a .pkg and review per update. 1.0 on the Mac is the signed and notarised DMG.

## December 2026: whisper and TV voice sometimes only noise or silence

Exporting the demo study's quotes with the whisper voice gave some fragments with only noise and no
voice, at random; the TV voice had the same fault as silent fragments. Ruled out: the random phase
of `afftfilt`, the compressor, and format negotiation. With `astats` after each filter of the
chain, the first bad samples appeared right after `vibrato`, and not on every run: its output was
then pinned at full scale (-1) or held non-numbers, which the filters after it carried along
(the limiter turned it into silence, the whisper's phase randomiser into noise). It looks as if
`vibrato` reads its delay line before it has written it (FFmpeg 7.1.5, our minimal build).

**Changed.** An `aeval` right after `vibrato` silences the first 10 ms and any sample that is not
a finite number, and clamps the rest to ±4 (the compressor and limiter bring it back down). 60
exports of the same fragments: none bad, against about a third before. A unit test checks that the
guard sits between `vibrato` and the filters after it.

## December 2026: smaller fragments for language model coding

A test interview coded deductively by Claude Sonnet (Medium) with a codebook of 26 codes gave 47
codings on 26 passages. Their median length was 71 words, the longest 127. Of the passages, 3 had
three codes and 1 had four, all on the same block. The reasons the model gave were precise; the
spans were not. At 8:05 it gave four codes to a 110-word fragment, but each code was about one
sentence in it: "Onrealistische lichamen" about the bodies sentence, "Nep acteren" about the
acting sentence, and so on. The model can only name whole fragments, and long turns were cut into
pieces of about 60 words (cut at 90), so every code on a piece covered the whole piece.

**Changed.**
- Turns over 40 words are cut into pieces of one to three sentences (about 25 words). A long
  sentence is cut at a comma, semicolon or colon after 40 words, and anything is cut at 60.
- The package asks to code sparingly: most fragments get one code or none, and a second code only
  when the fragment really is about two things. This replaces "a fragment may get more than one
  code".
- The same code on fragments that follow each other (same speaker) becomes one passage when the
  answer is read, so one idea over three sentences is one coding, not three.
- Comparing two coders uses the same fragments, so the agreement figures are now per one to three
  sentences instead of per 60 words.

**Not changed.** An answer to a package sent before the change still reads correctly: each round
keeps its own fragments.

**Revisit if** smaller fragments make the model miss context (a code that needs the sentence
before), or packages of long interviews get too long for a chat.

## December 2026: how broadly a language model codes, and filling in what is open

A study of two interviews on young adults' porn use, coded by Claude Sonnet (Medium), looked
"meagre" to the researcher. Measured on the fragments of the participant:

| | P01 (29 min) | P02 (66 min) |
|---|---|---|
| How | open coding, then a deductive rerun | deductive, 4 parts |
| Fragments with a code | 67% (83% of the words) | 32% (41% of the words) |
| Codings per 10 minutes | 25 | 10 |

In P02 coverage fell from 46% in part 1 to 23-31% later. Of its 160 open fragments, 107 (67%)
were in an answer that had a coding elsewhere: 23 of the 29 answers over more fragments were
coded only in part. In 77 answer lines the model never gave a range of fragments, which the
parser has always read: with fragments of one to three sentences and "code sparingly", it coded
the start of an answer and left the rest. P02 was also coded with 26 codes while the codebook now
has 38: six came from its own later parts and two from P01's rerun, never offered to P02. The cap
of three NEW per part was reached in parts 1 and 2, and in part 2 twelve of 19 lines began with
"Doubt:". A plain rerun of P01 gave 11 new codings against 79 repeats. Open themes the researcher
counts as within the question (cultural norms, exoticisation) fitted no code. What was coded the
researcher judged good.

**Changed.**
- "Code sparingly" is replaced by a choice per study (stored with the study's research question,
  in local storage): Focused (only the research question), Normal (the question taken broadly
  plus the participant's clear experiences, feelings and views; the default) and Broad (everything
  of substance). At every level a fragment gets at most two codes and an idea over fragments that
  follow each other is given as a range (F033-F036). New code names per part: 3, 5 or 8 (they may
  go on more fragments; before it read as three lines). Open coding allows 10/15, 12/20 or 18/30
  codes.
- A round can fill in an interview coded before: the whole transcript goes as context, fragments
  of the coded speakers that have a coding or a waiting proposal end in "[already coded: names]",
  and only the open ones are read from the answer (the round keeps their numbers; a round in
  progress keeps them while its parts are answered and accepted).
- An optional extra instruction per round, pseudonymised with the rules, kept on the round and in
  the package's log line with the level.

**Measured with Normal** (P01 recoded open, then filled in as one part; P02 deductive in 4 parts):

| | P01 | P02 |
|---|---|---|
| Fragments with a code | 87% (95% of the words) | 81% (97% of the words) |
| Open fragments of 12+ words | 4 (was 20) | 4 (was 116) |
| Passage length, median / longest | 12 s / 48 s | 32 s / 183 s |

Parts of P02 are now even (45-51 coded fragments each, was 14-27). P01's fill-in round had 24 open
fragments, almost all filler; the model coded three ranges, all with "Doubt:". In P02 eleven
passages are over a minute; the longest joins two ideas under one code. What is left is in the
codebook rather than the coverage: made by open coding of P01, its names carry P01's stance into
P02 ("Morals / Disapproval of partner's use" for a participant who is fine with it), and no code
has a description.

Two things in reading the answer showed up. A range such as F040-F042 also names the interviewer's
F041; each of those counted as a line "not read", so a good answer for P01 part 1 said "17 lines
not read". And same-code proposals were joined only when their numbers followed each other, so a
range around an interviewer's "mm-hmm" became two codings: P01 had 81 codings for what are 36
passages, which inflates the counts in the codebook and the code matrix.

**Changed.** In a range (or a list of numbers) the fragments of speakers not coded, and in a
fill-in round those coded before, are passed over silently; a line is reported once, and a range
only when none of it could be used. Same-code proposals of one speaker are one passage when only
other speakers talk between them, for at most 20 s. Read again, the real answers give 0 problems
and 36 passages for P01's 81 codings. Codings made before stay as they are.
Each part now carries a reference (`Kenmerk: PT-3F7A-1`: the start of the round id and the part)
that the model is asked to put first in its code block. An answer whose reference belongs to no
round of the interview is not read in, with a message; an answer without one is read as before.

**Next: one codebook for the study.** Coding interviews one after the other lets the first one
shape the codebook. Chosen: the template analysis order (open coding of each interview or a
sample, then build one codebook from all of them, then apply it), with the building done by a
model from the codebook alone (codes, use per interview, a few reasons), never transcript text,
so the package is small and holds little that identifies anyone. Sending several transcripts
together was not chosen: two interviews of 30 and 66 minutes are already some 100,000 characters.

**First real build, 9 December 2026.** On "Methoden Coderen" (40 codes from open coding) Claude
proposed 24 codes in 7 themes (17 subcodes) with neutral names, and placed all 40 codes. Applying
and the merge held. But no description arrived: the model numbered its new codes `N01`, `N01a`
instead of starting each line with the word asked for, and the reader only knew that word, so it
read the assignments and made the new codes from their names alone. The answer itself was not
kept, so it could not be read again afterwards. Changes:
- The reader no longer depends on the exact form. It takes any id in front of a new code (or
  none), a subcode column, the main code from an id prefix (`N01a` under `N01`, `1.2` under `1`)
  or from indentation, tables and tab-separated text, and a range of ways to write an assignment.
  On that answer it now reads 24 codes, 24 descriptions and 40 of 40 placed. Only Claude has been
  tried; the variants are guesses at what other models write, in unit tests with synthetic codes.
- The check step says in a few lines whether the answer is complete, and an answer without any
  description is only applied after a tick: a quiet half success was the problem here.
- Pasting an answer whose codes are already the codebook offers to take its descriptions: the
  repair for this study.
- A codebook log keeps every change with the package and the answer of a build. It also gives a
  methods section its audit trail, which was asked for separately.

**P02 coded again, and the manual for an AI assistant (10 December 2026, late evening).** P02
coded again the same way (Sonnet High, its own reference, nothing read before, step 5 replaced the
older round): 103 answer lines instead of 96, 22% of the coded fragments with two or more codes
instead of 15%, coverage the same (82%), no new codes. Both interviews are now coded with the same
rules; P01 has 19% with two or more codes, so the difference that was left is the interviews, not
the instructions. What this way of coding cannot do is now in the manual ("Limits" on the model
page, a line under the deliberate limits of coding): the model codes whole fragments (a turn, or
one to three sentences), never a few words inside one, which ATLAS.ti and MAXQDA let you do by
hand, and so does this app. That is the price of the model naming only fragment numbers and never
quoting text. The researcher asked whether a CLAUDE.md with the app could guide users the way
this work was guided. A CLAUDE.md is only read by Claude Code in a project folder; students use a
chat (Claude, ChatGPT, Copilot, Gemini), and every one of them takes a file in a project, a Gem or
an attachment. So Help now saves the manual itself as one Markdown file (about 170 kB, some 45,000
tokens, in the interface language) with the version on top. A first version also gave the
assistant rules (keep to the manual, make nothing up, ask for no interview text); the researcher
found that too much steering of someone else's assistant, so it now states three facts: button
names are in bold as in the app, the manual covers this version (with a link to its source code on
GitHub at the build's commit), and a coding package is separate from the manual. It is made from the same topic files at the moment of saving, so it cannot go out of
date apart from the manual; there is no second text to keep up. Not yet tried with a real
assistant.

**P01 coded again, clean (10 December 2026, evening).** Build 109, Sonnet (High), a new round
(its own reference, nothing read before), then step 5 replaced the old one. Against the first
codebook round: 90 answer lines instead of 38, 19% of the coded fragments with two or more codes
instead of 7% (P02, coded with the rules before: 15%), 82% of the participant's fragments coded
instead of 85% (single fragments now, a few left between them). New: Mixed feelings where she
wanted the excitement but not as its only source, Certainty within the relationship (twice, with
a doubt), Control at "not dependent, like coffee", genres beside the ethics of gangbangs. Still
not used: Relationship and viewing (its description gives P02's examples: distance, availability)
and Reasons to watch. The friends' sexual exploration went to the main code Partner and
surroundings instead of Sexual openness and education. What is left is the codebook's
descriptions and the researcher's judgement, not the rules.

**Coding again landed in the old round (10 December 2026, later still).** P01 coded again with
the new rules came back into the round it was coded in before: the same settings reused the last
round, meant for copying a package again while waiting, but also once that round was answered.
The answer was read into it (14 new proposals, 116 lines known), so the interview had both answers
mixed in one layer and step 5 had nothing older to replace. Now a last round with every part
answered is done: a new package is a new round with its own reference. (Compared on their own:
the new answer had 53 lines against 38, 11% of the coded fragments with two or more codes
against 7%, and added Mixed feelings, Certainty within the relationship and Reasons to watch;
Relationship and viewing still went unused.)

**One code per passage (10 December 2026, late).** The clean test study done again: open
coding with Sonnet (High), the codebook built with Opus (High), both interviews coded with it.
No new codes came in (the stricter rule works). The same share of the participant's fragments got
a code in both (P01 85%, P02 82%), but P01 got 38 answer lines over 136 fragments, often long
ranges with one code (F102-F116, F218-F237), and only 7% of its coded fragments got two codes
(P02 15%). Read against the codebook, P01 has passages for Mixed feelings (curiosity that turned
traumatic), Relationship and viewing (reflecting on the relationship made her stop), Certainty
within the relationship (what his watching does to them as a couple; "he will reach me") and
Reasons to watch: the model even wrote "reflection on the relationship" in a reason and gave only
Cutting down or stopping. Same model, same rules, so the rules are the lever: "a second code only
when the fragment really is about two things", whole ranges for a running idea, and "Not for …"
read as "not both". Codebook rounds now allow the fitting code of each theme (at most three),
split a range when another subject comes in, and end with a pass per code that adds what fits
and nothing that does not. Open coding and filling in keep the old rules. The instructions with a
two-code test codebook are now about 2,100 characters; the aim of under 2,000 (older reports of
Copilot's limit for a typed message) no longer held for any real codebook (30 codes: over 6,000),
so the test allows 2,500 and keeps the rules short.

**New codes while coding with the codebook (10 December 2026, night).** Should the model be kept
from adding codes once the codebook is built? No: in codebook approaches (template analysis,
framework) the codebook is fixed but not frozen, and forcing a passage into a code that does not
fit is the worse error. But a new code then is a decision, with a description, and the coder looks
back at the transcripts done before. The instructions allowed 3/5/8 new names per part, as loose
as open coding, and two of the four new codes in the test were near-duplicates. So: stricter
instructions (a new code only for a substantial part that fits nothing; between an existing code
and a new one, the existing one with "Doubt:"; 1/2/3 per part), and the card lists what came in
later per interview, to merge, check or leave, logged. Not a model round to look back: the
researcher found one more round per new code too much; merging settles most, and reading one
interview for one theme is quick with search.

**The whole route on a clean study (10 December 2026, later).** The researcher ran it again on a
new copy of "Methoden Coderen" (two interviews) with build 104: open coding, build, read through,
code again with the codebook over the whole interview, replace. It went as designed: both codebook
rounds read every line as new ("0 al eerder ingelezen"), both were marked complete, and step 5
took away 35 and 73 open codings and nothing else. What is left: 37 and 91 codings, all from the
codebook round; none on the interviewer; none of 8 words or fewer (median 91 and 67 words, the
relevant sentence sometimes a sentence or two in); 93% and 97% of the participant's words coded;
every subcode used. The labels read right against their descriptions. One gap: the model added 4
codes during the codebook rounds (without a description), 3 of them in the second interview's
round, after the first interview had been coded with the codebook. The first interview never had
the chance to get those codes, where a researcher coding by hand would go back to it. Open; not
built yet.

**Coding again replaces the open coding (10 December 2026).** Looking at "Methoden Coderen" after
the repair: the labels fit the text, and where the two model layers differ it is interpretation.
But the second round (the whole interview with the codebook) was not a coding of its own: 37 of
its lines were skipped as "read before" because the open layer had the same code there, so its
layer had holes, and undoing the open layer would have left those passages uncoded. Worse, the
skip was judged against labels of the moment: the round ran before the repair, and four of its
assignments in P02 were lost when the repair gave the old codings their own codes back. What a
researcher coding by hand does: once the codebook is fixed, code all material again with it; the
first, open codes are gone. So now each model round's layer is whole in itself (only this round
and the researcher's own codings count as read before), a round over the whole interview with the
codebook is marked complete, and the codebook card has a fifth step that lets it replace the
earlier model layers, interview by interview, with the counts shown first and Undo.
Considered and left: asking the model for smaller passages (the long codings are whole answers;
a second code already goes on the sentence it is about, and smaller pieces lose context), smaller
parts (no sign of trouble at 15 minutes), showing the interviewer's question with short passages
and a "looks like" hint for a misspelt code name (both helpful, but the researcher thought they
might get in the way, or be clicked through unread).
The short passages without context ("No, no, no.") were all in the open layer: a range over a
question-and-answer exchange cut at each question. The codebook round had none of 8 words or
fewer. The analysis already merges overlapping passages of one code when all coders are shown
together, so two layers did not count double there; they did make passages longer.

**An old answer applied again (9 December 2026, late).** To take the descriptions, the researcher
pasted the same answer again. The app should have offered only that, but it recognised "the
codebook is already like this" only when every code matched, and Partner had been moved since.
So it read the answer as a new build, with the numbers C01… of the *new* package (24 codes),
while the answer's numbers meant the old package (40 codes). 153 of 170 earlier codings ended up
under another code (passages about deciding to stop as "first contact", Partner passages as
"consequences"). Repaired from a copy of the study taken before: each coding got back its code by
label, matched by coding id; the later round was untouched. The general fault: numbers in an
answer point into a snapshot, and nothing tied an answer to its snapshot. Now every numbered
package names itself and its numbering is remembered (`lib/packageRef.ts`); see ROADMAP.

The same question asked of every other way labels come in:
- *Model coding per interview*: fragments are kept per round, and a reference (PT-…) catches an
  answer pasted in another interview, but an answer without one was read silently. Now a tick.
- *Code names in a model's answer*: a name matched any code it started with ("Werk" → "Werkdruk",
  "Partner gebruik" → "Partner"). Now only the name itself, a remark in brackets aside.
- *Third opinion*: numbered differences, read against the differences of the moment. Now a
  reference, the package's order, and the code name on each line checked.
- *.qdpx import*: a passage was placed when any of its words was found. Now at least half, close
  together; else it is counted as not placed.
- *Saving*: the backend's `Round` had fewer fields than the interface's, so a fill-in round lost
  its list of open fragments on save; after a restart its answer would also have been read for
  the fragments sent as context. Fixed, with a round-trip test of every field for a study and an
  interview's extras. Settings and project files were compared too and are complete.
- Checked and fine: merging and its Undo (by id), the codebook build itself (by id once the numbers
  are right), deleting a layer (only unused codes), a shared ZIP (always a new study), the corrected
  transcript (codings are anchored in time).

**The codebook page, and a wizard or not.** The researcher found the page busy (each code a card
with its description and memo open, so regrouping meant scrolling past a lot of text), the toolbar
cluttered (seven buttons of equal weight) and the build workflow many steps without guidance.
A wizard was considered and not chosen: the steps lie days apart and in other screens (each
interview is coded in its editor between building and checking), which a modal cannot hold, and a
modal would hide the codebook the researcher has to look at while deciding. Chosen instead: a
step card on the codebook that reads where the study is from its data and offers the next step as
a button, a stepper inside the build dialog only, and the codebook as a compact tree with one code
in detail, where ticked codes are moved or merged together. Drag and drop in the tree was not
built: with Tauri's file drop on, the Windows web view does not deliver HTML5 drag events reliably.

## December 2026: a demo project with a generated interview

Goal: every installation ships a small, neat example of a transcribed and coded interview (nurse
workload, after the example in the manual's "What is coding?"), so a new user sees what finished
work looks like. English only for now; a Dutch version is possible later. Built on 9 December 2026
in a separate session while the app was changing, so it does not depend on the app version.

- **Format: the app's own study export.** The demo is one `.zip` in the share format
  (`crates/core/src/share.rs`, `FORMAT = 1`): manifest, `project.json`, `transcript.json`,
  `extras.json` (codings, quotes) and `playback.m4a`. The app can already import it
  (`share::import`), so the only app work left is to bundle the file and add a way to open it
  (STATUS.md). Ids are fixed (`polarity-demo-study`, `polarity-demo-interview-p01`,
  `polarity-demo-participant-p01`) so the app can see the demo is already there; an import of an
  id that exists makes a copy.
- **Content** (`demo/interview-script.md`, the single source): 29 turns, 585 words, about 3.5
  minutes; the five sentences of the manual's example are turn 10 and part of turn 24. A
  codebook of 5 main codes and 8 subcodes (colour families as in `src/lib/coding.ts`), 15 coded
  passages (17 codings, two passages carry two codes), 3 quotes, 2 memos, pseudonyms for the three
  made-up names (Sam, Marta, Cedar Ward), participant attributes, field notes, a performed laugh
  and sigh (notes), two listening sounds (inline `[Interviewer: mm-hm]`) and one 4 s silence
  (`[silence 4.0s]`), review status "done". Everything in it is fictional.
- **Why the first voice-over attempt sounded stiff, and what fixed it.** The tutorial video's
  voice-over (docs/tutorial, Multilingual v2, a deep narrator voice, stability 0.62, style 0,
  speed 1.05) sounded unnatural even though it already passed `previous_text` and `next_text`. For
  an interview, a line made alone is worse: an answer is spoken without hearing its question.
  What worked: Eleven v4 through **Text to Dialogue**
  (`POST /v1/text-to-dialogue/with-timestamps`): the turns of both voices in one request, with
  start and end times per turn and per character (the transcript's word times come from them, not
  from a recogniser). ElevenLabs advises at most about 2,000 characters per request, so the
  interview is three requests, each cut after an answer (turns 1-8, 9-18, 19-29) with
  `previous_text` and `future_text`.
- **Making it casual** (the first test sounded like a television interview): a tag at the start of
  every turn, `[casual, relaxed, friendly]` for the interviewer and `[casual, relaxed, a little
  tired]` for the participant, and `stability` 0.4 (default 0.5; lower is more varied). Slightly
  looser wording for the interviewer. Tags are billed as characters (about 40% extra). Voices
  (premade, British, free to use through the API): Daniel for the interviewer (George sounded like
  a newsreader) and Lily for P01. Library voices cannot be used through the API on the free plan.
- **Added locally, for free:** the 4 s silence, 0.35 s between chunks, level matching, and two
  one-word "listening sounds" (a separate short request each, laid under the participant at -8 dB).
- **Cost:** 1 credit per character, tags included: about 4,000 for the whole interview, plus 1,400
  for the three tests. A request is billed when it succeeds, so `demo/make_final.py` writes each
  result at once and never asks for a chunk that is already there. Never re-run it after deleting
  `demo/out/final/` without meaning to pay again.
- **Licence:** the ElevenLabs free plan is non-commercial only (terms of use, section 1c). The
  final audio was made on 9 December 2026 on the Starter plan (first month $1, then $6; includes a
  commercial licence). The user checked the licence on 9 December 2026: the audio may be shipped
  with the app. Add the voices to THIRD-PARTY-NOTICES.md. The premade ("default") voices are announced to
  expire on 31 December 2026; audio already made is unaffected, but a Dutch version made later may
  need other voices.
- **The ElevenLabs MCP connector cannot do dialogue** (its speech node is one voice per call), so
  the generation uses a REST API key made with `npx @elevenlabs/cli onboard init` in `demo/`
  (stored in `demo/.env`, never committed, never printed).
- **Checked:** `demo/importcheck` (a throwaway cargo project outside the workspace) imports the zip
  with `pt-core`: study, 13 codes, interview Ready, 29 paragraphs, 583 words, 2 notes, 1 pause,
  2 listening sounds, 17 codings that all point to codes of the study, and a second import arrives
  as a copy. **Not looked at in the built app.**
- **Files** (all in `demo/`, which has a `.gitignore` of `*` so nothing was committed while the app
  was being changed by another session): `interview-script.md`, `make_final.py` (billed),
  `assemble.py` (free: ffmpeg and the files already made), `build_demo.py` (free: writes the zip),
  `make_test_dialogue.py` (the tests), `importcheck/`, and `out/` with the chunks, the timeline,
  `interview.m4a` and `Polarity Transcribe demo project.zip`. To change wording or codes: edit the
  script file, then `python -I demo/build_demo.py` (the wording of a turn only counts for the
  sound after paying for that chunk again).

## December 2026: signing (SmartScreen and Gatekeeper)

The installers were unsigned, so Windows and macOS warn on first launch.

- **macOS:** an Apple Developer membership (individual) was bought. Next: a "Developer ID
  Application" certificate, an App Store Connect API key for notarisation, and the secrets
  `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`,
  `APPLE_API_ISSUER`, `APPLE_API_KEY` and the .p8 key in GitHub; then the release workflow and
  `signingIdentity` (now `-`, ad hoc) change. Not done yet.
- **Windows, options weighed:**
  - *Microsoft Store* (chosen): free for individual developers since September 2025; the Store
    signs an MSIX package, so a Store install shows no warning. Full trust, not a sandbox; only
    writes under `%LOCALAPPDATA%` are redirected into the package's folder. Updates go through
    the Store's review. The installer on GitHub keeps its warning.
  - *Azure Artifact Signing* (about $10 a month): for individuals only in the USA and Canada;
    possible for the researcher's sole proprietorship, but not needed while the Store works.
  - *SignPath Foundation* (free for open source, certificate in their name): no stated waiting
    time, and young projects can be turned down. Worth applying for later, for the GitHub
    installer.
  - *An OV certificate* (tens of euros a year): signed, but SmartScreen still warns until
    enough people have downloaded it; since 2024 even EV certificates no longer skip that.
- The MSIX is the installer's executable, FFmpeg and DLLs repacked (`scripts/pack-msix.mjs`);
  Tauri does not make MSIX itself. The app tells it is packaged with
  `GetCurrentPackageFamilyName` and then leaves updating to the Store.
- Partner Center: the first registration used the KU Leuven student account by mistake. That
  account lives in the university's Microsoft Entra tenant, where a student may not register
  apps, and a Partner Center account cannot be moved to another sign-in. A second registration
  with a personal Microsoft account works; the name could still be reserved there.
- Test builds: started by hand, the release workflow now builds without a release (artifacts
  only), because the in-app updater must never see a test. Published releases are what it
  reads (`releases/latest`), so drafts were already invisible, but artifacts keep it simple.
- First CI run (48106760330): installer and DMG built, the Windows-only package code compiled;
  makeappx rejected the manifest because the `{{VERSION}}` placeholder was also in its header
  comment and only the first one was replaced. Fixed in 9932e5f; the script now checks that the
  Identity version was filled in.
- Still unknown, to check on Windows: whether the Store build finds FFmpeg and the DLLs next to
  the exe (it should: same folder layout), whether microphone and system sound record from the
  package, and whether Explorer opens the redirected data folder.
- The manual's search dropped interface labels from its text ("uit te zetten in ."); it now
  resolves them in the reader's language, so they show in snippets and can be searched for.

## December 2026: a hardening pass before 0.1.4

A question-and-answer review of the whole app (8 December 2026, 21 commits from 8d98e25 to
b714a87) found and fixed edge cases rather than adding features. In short:

- **Privacy**: pseudonymisation in one pass (longest term first, so a replacement is never
  replaced again) with Belgian and international number patterns; applied in every export, share
  ZIP (local paths stripped, untrusted flags ignored) and package for a language model; deleted
  voice prints cannot come back; the diagnostics text holds no personal data; CSV cells cannot run
  as spreadsheet formulas.
- **Robustness**: atomic writes, the job queue, deleting interviews and audio, detaching a study,
  start/stop races and permission timing when recording, a participant released when a recording
  fails, the watched folder retrying, batch runs.
- **Editor and exports**: the loop toggle, turn times, shortcuts, interviews without audio, saving
  on leaving; Print / PDF, SRT / VTT; quote clips downmixed before the bleep.
- **Coding and import**: settling a difference for a coding over several fragments, the compare
  view, third-opinion parsing, QDPX import (filtered unzip, coder de-duplication), edge cases of
  typed transcripts; new: memos on passages in the text, drilling down from the study's tables,
  subcode counts added to their main code.

All tests pass after it (157 in the interface, 107 in Rust). What still needs a hand test is in
STATUS.md.

## December 2026: comparing two coders per fragment

Built (ROADMAP.md, section 15). The choice that matters is the unit. MAXQDA compares coded
segments (with a required overlap), ATLAS.ti and NVivo per character or per document. Per segment,
"the same passage" depends on where each coder started and stopped selecting, which students do
very differently; per character, long passages weigh more than short ones. Here both coders'
codings are laid over the same fragments of the transcript (a turn, or one to three sentences of a long
turn, as in a package for a language model): a coding counts for a fragment when it covers at
least 30% of it, or when at least half of the coding lies in it. Per fragment and code there are
then four cases (both, only A, only B, neither), which give agreement, Cohen's kappa and positive
agreement (2·both / (2·both + only A + only B)). The last is shown because with codes that are
used rarely, agreement and kappa are dominated by the many fragments nobody coded. Only interviews
both coders coded in count. The same comparison works with a language model as the second coder.

When the coders disagree, the difference is settled per fragment and code: keeping it copies the
coding to the other coder, removing it deletes the coder's coding. Merging then joins overlapping
passages of the same code into one. For analysis with more than one coder, overlapping passages of
the same code count once, so two coders' work is not counted double.

Before linking, the app now also reports which stretches of the recording (at least 30 seconds and
40 recognised words) the typed transcript leaves out; for participant 2 these are the two passages
of about three minutes near the end. They are reported, never filled in: the text stays the
researcher's.

## December 2026: typed transcripts linked to the recording, and REFI-QDA projects read back

Built (ROADMAP.md, section 14). Measured on a real case: a one-hour English interview (65.6
minutes of recording) that students had typed and corrected in Word (156 turns, 7,835 words, a
heading of six lines, speakers "I" and "R02"), against the app's own transcription of the
recording (9,669 words; the typed text leaves out fillers, the chat before the interview, and two
passages of about three minutes near the end).

- **Parsing**: the six heading lines (including "Interviewer: <name>", which looks like a turn)
  were kept apart; all 156 turns were read with the right speaker.
- **Linking**: 93.9% of the typed words were found in the recogniser's words, in 27 ms. The
  stretches without a match are short (at most five words). The two left-out passages show as
  jumps of about 170 seconds between consecutive found words, as they should.
- **Words without a match**: to see how well they are placed, 10% of the found words were hidden
  and placed again from their neighbours: median error 0 s, 90% within 0.69 s, 99% within 1.9 s.
  One hidden word next to a left-out passage landed on the wrong side of it (168 s off): a word
  that cannot be found next to a gap of minutes is a guess. Unmatched words in such a gap now stay
  with the word before them, or with the word after them when they start a turn.
- **REFI-QDA round trip** on the linked transcript: 200 random coded passages (3 to 40 words),
  exported pseudonymised and as a clean reading version, read back: 199 placed exactly, one 1.3 s
  off at its end (a filler the clean version leaves out).
- **The aligner** is "patience diff" on normalised words: words unique on both sides are anchors,
  the longest increasing run of anchors is kept, and the stretches between are aligned again,
  down to a full table below 250,000 cells (with words one or two letters apart counting as half
  a match). For a text that repeats itself (the browser preview's sample transcript is one
  paragraph block six times over) there are no unique words: then unique pairs or triples, and
  else a band of ±100 to ±400 words along the diagonal.

## December 2026: coding with any language model, by copy and paste

Built (ROADMAP.md, section 13). Choices that are not obvious from the code:

- **No connection to a model.** A direct link with KU Leuven's Copilot needs the Microsoft Graph
  Copilot API, a paid Microsoft 365 Copilot licence per user and admin consent from the
  university; students only have Copilot Chat. Copying a package works with every chat service
  and leaves the choice (and the institution's rules) with the researcher.
- **Fragment numbers, not quotes.** Asked for quotes, models paraphrase (the local-model test
  below put a paraphrase in quotation marks). Asked for numbers, none of three models invented
  one (docs/research/2026-12-coding-editor-copilot.md, section 5). Turns are cut at sentence
  ends into pieces of about 60 words so a code lands on what it is about (one to three sentences
  since the later test above).
- **Code names, not short keys.** The tested prompt used keys such as EMO; the app uses the code
  names the researcher gave, matched loosely (case, accents, "NIEUW:", a key in brackets), so no
  second set of labels has to be kept.
- **Parts of 15 minutes.** Microsoft's own guidance says Copilot may focus on the start of a long
  document. 15 minutes (about 3,000 words) is the size that was tested. The package and its parts
  are remembered (the last three), so an answer is read against the package it belongs to.
- **Prompt under 2,000 characters** with a codebook of a handful of codes, because older reports
  give that as Copilot's limit for a typed message; the transcript can go as an attachment.
- **Codings in audio time**, not text positions, like quotes: they survive corrections. The
  REFI-QDA export turns them into text positions from the first to the last word.

## December 2026: a local language model for quotes and summaries (looked into, not built)

The last item of the Amberscript comparison: translating quotes and writing summaries, offline
and opt-in. Measured with a model that was already on the development Mac (Qwen 3.5 9B through
Ollama, Apple M5, 32 GB), so nothing was downloaded.

- **Translating quotes** (three verbatim Dutch quotes into English, keeping hesitations and the
  speaker's voice): 10 seconds including 4.4 s to load the model; 118 tokens at 23 tokens a
  second. The translations were good and kept "uhm", "nou" and repetitions as asked.
- **A contact summary** (Miles & Huberman: main themes, striking statements, questions for a next
  conversation) of 15 minutes of a real interview (3,090 words, 5,239 tokens), with a timestamp
  after every claim: 34 seconds (the prompt at 462 tokens a second, the answer at 23). All ten
  timestamps it gave exist in the transcript and point at the right passage. But one phrase in
  quotation marks was a paraphrase, put in the third person: a summary must never present that
  as a quote. If it is built, the app checks every quoted phrase against the transcript and marks
  what it cannot find, and every timestamp becomes a link to the audio.

What it would take:
- **Engine.** llama.cpp as a separate program next to the app, as FFmpeg is: linking it into
  the app would bring a second copy of ggml next to whisper.cpp's, with clashing symbols. Built
  for Metal (macOS) and Vulkan/CPU (Windows) in the release workflow.
- **Model.** An opt-in download in the model manager: a model of about 4 billion parameters
  (Qwen 3.5 4B, Apache 2.0, or Gemma 4 E4B), about 2.5 to 3 GB in 4-bit. The 9B used here (6.6 GB)
  is too large for an 8 GB laptop.
- **Speed on an ordinary laptop** (estimated, not measured): a 4B model on the processor reads
  some tens of tokens a second, so a summary of an hour (about 20,000 tokens) takes several
  minutes, and the context needs 1.5 to 3 GB of memory on top of the model. Translating a quote
  takes seconds. So: quotes first, summaries where there is a graphics chip or time.
- **Effort:** about a week for the sidecar and the release builds, two to three days for model
  management, three days for quote translation in the quote list, one to two weeks for
  summaries with checked quotes and links.

Not built now: it adds a native program to both installers and a download of gigabytes, and
needs testing on Windows; it stays fully offline, so it does not conflict with the privacy
promise. See also docs/research/2026-12-coding-editor-copilot.md for a link with Copilot (which
would not be offline).

## December 2026: a personal word list, and a prompt that fits

Names and terms reach Whisper as the start of the prompt: terms, then the verbatim primer, then
the last 24 words of the previous chunk. whisper.cpp takes at most half its text context (224
tokens) of a prompt and keeps the end, so a long list of terms was cut from the front without a
word. With the primer (about 40 tokens) and the tail (about 50), some 130 tokens are left for
terms; names split into many tokens (about 2.5 characters each), so `asr::GLOSSARY_CHARS` = 330.
`fit_glossary` keeps the interview's terms first, then the study's, then the new personal word
list from Settings, skipping one that does not fit. A study could already hold 120 terms, so
before this only part of a long list reached the recogniser, and not the part one would choose.

## December 2026: focus groups (up to eight speakers on one recording)

Voice attribution clustered at most four voices (three in the interface). It now takes two to
eight, chosen by the researcher.

Test material: five and eight macOS voices reading turns of a group discussion (3.5 and 5.5
minutes), and for regressions the real two-person interview (mic1.wav, minutes 10 to 40) scored
against the attribution by the two microphones of the same recording. Score: share of words
whose speaker matches, after the best one-to-one mapping of speakers.

| Test | Speakers chosen | Words right |
| --- | --- | --- |
| 5 synthetic voices | 5 | 100% (522/522) |
| 8 synthetic voices | 8 | 86.8% (697/803): two high voices become one speaker, a small group of stray windows takes the eighth place |
| real interview, 2 people | 2 | 95.0% (same as before the change) |

**Counting the speakers automatically (dropped).** Cluster into more groups than there can be
people, fold away small groups, join groups whose average voices are more than 0.7 alike. On the
synthetic five voices it counted five and got every word right. On the real two-person interview
it counted four (875, 352, 125 and 103 seconds). With the microphones as the truth, one person's
windows fall into groups that are as unlike each other (cosine 0.2 to 0.3) as the two people are
(0.38): voice "modes" (laughing, leaning back, a different way of speaking) that no threshold
separates from another person. A researcher always knows how many people were in a focus group,
so the number is asked instead.

**Folding away stray windows (dropped).** Windows that straddle two speakers form small groups of
their own. Clustering into k+3 groups and folding small groups into their nearest voice gave 87.2%
on eight voices, 99.4% on five and 94.9% on the real interview: no real gain for the code.

`PT_DUMP_VOICES=<file>` writes the windows and voice prints of a run as JSON, for this kind of
study outside the app.

**The separability check.** The attribution by voice was refused when the two most alike voices
were more than 0.7 alike (one voice split in two). With a group, two participants can sound alike;
the check now asks for at least one pair of clearly different voices. For two speakers nothing
changes.

## December 2026: recording online interviews

Recording a Teams, Zoom or Meet call on the researcher's own computer, with the microphone and
the computer's sound as two tracks. The point is who-said-what: with the participant on the
computer's track and the interviewer on the microphone, the existing pipeline for a microphone per
speaker applies, with no guessing from voices.

### Capture

cpal 0.18 records both: an input stream on the microphone, and an input stream on an output device,
which cpal turns into loopback (a Core Audio process tap with an aggregate device on macOS, WASAPI
loopback on Windows). The tap needs macOS 14.6 (cpal's own floor for loopback; the tap functions
exist from 14.2), and cpal links them like any Core Audio function, which would stop the app from
starting on macOS 13. `-weak_framework CoreAudio` (build.rs of the app and the CLI) makes every
Core Audio import weak; `dyld_info -imports` shows `[weak-import]` for all of them, and
`record::system_audio()` checks the macOS version before the tap is ever touched. Info.plist gets
`NSMicrophoneUsageDescription` and `NSAudioCaptureUsageDescription`, and the release build the
`com.apple.security.device.audio-input` entitlement (the hardened runtime blocks the microphone
without it).

### Lining up two clocks

Each audio callback mixes the device's channels to mono and hands the buffer to a writer thread,
which appends it to `<track>.pcm` (16-bit, the device's own rate) and writes a line with the
buffer's arrival time (seconds since the start) and position. Both files are flushed every second,
so a crash loses at most a second.

The two devices have their own clocks, and the Windows loopback delivers nothing at all while
nothing plays. `record::render` therefore places every track by its arrival times:
- a buffer arrives a little after it was recorded, sometimes much later when the computer is busy,
  never earlier, so the lowest delay (arrival time minus position) within a second around a
  sample is the best estimate of when it was recorded; these become knots every second of audio,
  which follows clock drift;
- a delay that jumps up and stays up for two seconds is a gap (silence put back); one that comes
  down again was a late buffer.

Unit tests with simulated arrivals: a steady track lands within 3 ms, a device 150 ppm fast stays
within 4 ms after ten minutes, a 0.8 s hold-up is not taken for a gap, and a seven-second
loopback silence is put back within 20 ms. An end-to-end test renders two tracks at 48 and 44.1
kHz (one with a gap) and finds a click on each within 2 ms of where it was recorded.

The rendered stereo stream (microphone left, computer right, 48 kHz) goes to FFmpeg as AAC at 192
kbit/s (`recording.m4a` in the new project; the bundled FFmpeg has no FLAC encoder), is imported as
the interview's recording with split stereo forced, and the track files are removed. An empty
recording (under a second) is dropped.

### Not tested yet

- On a real device. Device listing works (`pt record --list` on an M-series MacBook Air with
  macOS 26 finds the microphones and outputs, and reports the computer's sound as available).
  Recording from the CLI stops at the operating system's permission question for the microphone,
  which the CLI cannot ask in its own name. After it was answered, the "Microsoft Teams Audio"
  virtual device refused with "Unknown property"; later attempts waited for permission again.
  The real test is the bundled app (its Info.plist carries the permission texts): record a short
  call with the default microphone and output, and check both tracks and their alignment.
- Windows: written against cpal's WASAPI loopback, not run.
- A call with several people on the other side: their voices share the computer's track and are
  not told apart by voice yet.

## December 2026: interviews in other languages

**Question.** Amberscript transcribes 90+ languages; the app did Dutch and English only. What does
it take to offer the other languages Whisper knows?

**What was language specific.** The model call only needs a language code. The rest of the app
used the language for: the verbatim primer, filler and backchannel word lists, overlap and pause
tags, default speaker names, the participant prefix (R or P), the annotation toolbar and the
pseudonymisation check. Those split in two: what depends on the *spoken* language (primer, word
lists, spell check) and the app's *own words* in the transcript, which stay Dutch or English and
follow the interface language for an interview in another language (`TagLanguage`).

**Smoke test** (synthetic speech from the macOS voices, one speaker, `pt run --gpu`, Apple M5):

| Audio | Language chosen | Result |
|---|---|---|
| German (Anna, 24 s) | German | word for word right, "Speaker 1" |
| French (Thomas, 18 s) | French | word for word right |
| Turkish (Yelda, 20 s) | Dutch | switched to Turkish (probability 1.00), word for word right with "altı" written as 6; "Spreker 1" kept |
| German | Dutch | switched to German (1.00), "Spreker 1" kept |

Synthetic speech is far easier than an interview, so this shows the plumbing works, not how
accurate the languages are. Filler words cannot be tested this way at all.

**Left out.** Languages without spaces (Chinese, Japanese, Thai): the transcript and its word
timings are built from space-separated words. Right-to-left languages (Arabic, Persian, Hebrew,
Urdu): the editor, the Word export and the tags would need bidirectional text handling.

## December 2026: recognising the interviewer by voice (proof of concept)

**Question.** MacWhisper 16 (27 November 2026) recognises people it has heard before. You name a
speaker once, and the app then names that voice itself in new recordings, everything on the
device. Can Polarity Transcribe do the same with public, offline parts?

**How MacWhisper does it.**
- MacWhisper names no library. Its speaker separation came from Argmax SpeakerKit (version 12,
  pyannote style) and, from 15.2, from NVIDIA Nemotron 3 Diarization.
- The method is the standard one. Each named speaker gets a set of voice prints, which are speaker
  embeddings. A new speaker is compared with them by cosine similarity. A clear match is named
  automatically ("Named by voice match"), a doubtful one is asked. A person's voice can be forgotten
  in Settings > People.
- Open parts that do exactly this:
  - sherpa-onnx `SpeakerEmbeddingManager`, the source of the app's voice model;
  - FluidAudio `SpeakerManager`;
  - pyannoteAI voiceprints, which run in the cloud.
- Their thresholds range from about 0.35 to 0.6, so the thresholds have to be calibrated on our
  own data.

**Measured with the model the app already has** (WeSpeaker ResNet34-LM, 26 MB, the same features
and 1.5 s windows as `diarize.rs`). For each speaker in eight of the maintainer's recordings, one
print was made from the stretches where only that person speaks for 1.5 s or more. The script
`.tools/scripts/voiceprint_exp.py` (not in git) reproduces this, and so does `pt voices` with the
Rust code:

| | Similarity |
|---|---|
| The same interviewer: English interview with clip-on mics ↔ Dutch interview (2025) | 0.76 |
| The same interviewer: English interview ↔ a 3.7-minute room recording (55 s of speech) | 0.61 |
| The same lecturer, two lectures a year apart | 0.90 |
| Known different people, all pairs | at most 0.36 |
| One speaker, first against second half of a recording | 0.87–0.98 |

- Another language and another microphone lower the score from about 0.95 to 0.6–0.8, but it
  stays well above other people.
- Short stretches are unreliable: with 10 s of speech, other people reached about 0.35 and the
  interviewer fell to about 0.55. Naming automatically therefore needs 30 s of clean speech.
- Two failure modes show up in the halves of a print:
  - In one recording the app's own speaker labels cut across the voices, and those prints were
    mixtures (halves 0.67–0.80).
  - In another, the clip-on mics were taken off near the end, and the interviewer's channel then
    held both voices (halves 0.71).
  So a print is only learned from a checked interview, and only if its two halves agree (0.80 or
  more).
- Cost: about 15 ms per window on the processor, a few seconds per interview.

**Privacy.** A voice print stored in order to recognise someone again is biometric data, and
under Article 9 of the GDPR that is a special category. Participants would have to give explicit
consent, because the research exemption (UAVG article 24) only applies when consent cannot be
asked for. Otter.ai and Fireflies.ai were sued in the US in 2025 under Illinois' biometric law
(BIPA) over voice profiles kept without consent. The proof of concept therefore only recognises
the interviewer, works per study, is off by default and keeps the prints apart from the study
file (see PRIVACY.md).

**Proof of concept** (`crates/core/src/voices.rs`, `src-tauri/src/voices.rs`):
- **Switch.** Off by default, per study.
- **Learning.**
  - When an interview is marked checked, the app makes a print of the speaker who carries the
    interviewer's label or name.
  - It needs at least 20 s of clean speech and halves that agree at 0.80 or more.
  - Prints are kept in `voices/<study id>.json`, with the newest 30 per study.
- **Recognising.**
  - After each transcription, and with "apply to the unchecked interviews", the speakers are
    compared with the prints learned from the other interviews.
  - The app names the interviewer itself at 0.60 or more, with at least 30 s of speech and a lead
    of 0.15 over the other speakers.
  - From 0.45 the editor asks instead.
  - Below that, or without a print, the question rule (`name_by_role`) names the speakers as
    before.
  - Names the researcher typed are never overwritten.
- **Forgetting.** Prints are deleted with their interview or study, when the feature is switched
  off, or by hand. A shared ZIP holds no prints and arrives with the feature off.

**Open.** Whether it is worth it. For two-person interviews the question rule usually names the
interviewer correctly already. The gain is certainty, conversations with three or more speakers,
and knowing which microphone is the interviewer's. Recognising participants (follow-up interviews,
focus groups) would save more time, but needs their consent. Seeding the clustering with a known
voice could also improve speaker separation with one microphone; that is untested.

## November 2026: speaker turns with a microphone per speaker

**Question.** On English interviews recorded with one clip-on microphone per speaker (synced to
one stereo file), 0.1.3 often switched speaker too quickly. It made stray one-word turns, split
sentences and added [overlapping] notes where an inline `[Name: mm-hmm]` would read better.

**What was wrong.**
- Deciding who talks when was fine: with 18 dB between the microphones, about 98% of the clear
  single-speaker frames went to the right speaker.
- The problem was the recogniser. It also writes out the other speaker's voice heard faintly on
  each microphone. The duplicate filter only removed runs of two or more identical words, or one
  word of six letters or more. Single short words ("or", "just", "Yeah.") and slightly different
  spellings ("Correctly." / "currently?") survived.
- When a microphone hears the other speaker almost as loud (7 dB in a second interview), the
  recogniser also produced garbled words with no matching copy on the other track ("ability"
  inside "responsibility to not watch").
- A stray word glued to a real "mm-hmm" stopped it going inline. After an interruption, later
  listening sounds were added to the wrong turn.
- The overlap note measured against the end of the whole interrupted turn, so a short answer
  followed by more speech from the other speaker counted as overlap.

**Adopted (crates/core/src/assemble.rs, lexicon.rs, activity.rs).**
- Duplicates are now also single words or close spellings. Both copies must start or end
  within 0.25 s of each other: real bleed is simultaneous, an echo ("Zero." after "absolutely
  zero") comes 0.4 s or more later.
- On a tie between the speech spans, the level difference between the microphones decides.
- With weak separation (under 10 dB), a duplicated passage goes to the track where it sits
  inside a running utterance. A rule that stopped a run at a sentence end fixed one case and
  broke several others (whole sentences of the participant moved to the interviewer), so it was
  reverted.
- A lone piece of up to three words that is not a reaction, and that lies on top of the other
  speaker's words or in a pause in the middle of their sentence, is dropped as bleed. Where the
  microphones separate well (10 dB or more) and the levels show the speaker's own voice, it
  stays. Microphone levels are useless at 7 dB separation; timing works better.
- The reaction lists are wider (Dutch and English phrases such as "dat kan ik me voorstellen",
  "wat erg", "makes sense", "that's tough"). Hesitations no longer count as a unit, and a repeat
  ("ja ja ja ja") counts once.
- Listening sounds go inline in the turn of whoever holds the floor. A short answer with a real
  word to a real question (not a tag such as "right?" or "toch?") stays a turn.

**Measured** (pipeline replayed on kept job files, so recognition was identical):

| | Paragraphs | Short stray turns | Overlap notes |
|---|---|---|---|
| Interview 1, 29 min, 18 dB | 252 -> 220 | 53 -> 40 | 51 -> 25 |
| Interview 2, 66 min, 7 dB | 586 -> 165 | 275 -> 30 | 233 -> 12 |
| Dutch fragment (delay method) | unchanged | unchanged | unchanged |

- A Gemini transcript of interview 1 served as a rough check on who says what (its timestamps
  drift: it ends at 35:05 on a 28:50 recording). On matched words the speaker agreed 99.4%
  before and 99.6% after. The words removed were nearly all missing from Gemini too.
- Known misses: a real echo spoken over the other speaker is sometimes dropped ("From the flow,
  eh?"). A misheard "hmm" ("means?") stays.

**Stereo against mono (not adopted).** Both interviews were transcribed as a mono mix (voices
told apart by sound), left channel only and right channel only.
- Interview 1: speaker agreement with Gemini was 99.6% (stereo), 98.6% (mono mix), 97.0%
  (left) and 98.0% (right). Word recognition was about equal. Only stereo keeps reactions inline
  (82 against 3 to 7).
- Interview 2: stereo and mono agreed on 99.4% of words during the interview, but only 63% in
  the chat afterwards. There the microphones no longer separated the voices (2.5 dB from about
  60 minutes, probably taken off), and stereo was wrong.
- A per-stretch fallback to voice recognition was considered and not built; trimming the
  recording does the same.

## November 2026: Qwen3-ASR 1.7B (looked into, not run)

**Question.** After the Cohere test below: would [Qwen3-ASR](https://github.com/QwenLM/Qwen3-ASR)
1.7B (Alibaba, Apache-2.0, released early 2026) be a better recogniser for Dutch interviews than
Whisper? Nothing was downloaded or run. This is a desk review of the published material (19
November 2026).

**Findings**
- **Dutch is supported for recognition.** It is one of the 30 named languages of the 1.7B and
  0.6B models (plus 22 Chinese dialects).
- **No Dutch word timestamps.** Timestamps come from a separate model, Qwen3-ForcedAligner-0.6B,
  which covers 11 languages: Chinese, English, Cantonese, French, German, Italian, Japanese,
  Korean, Portuguese, Russian and Spanish. Dutch is not one of them, and each call is limited to
  about 5 minutes of speech. The editor needs a time for every word (click to listen, uncertain
  words, quotes, subtitles), so for Dutch the app would still have to align the words some other
  way, for example by running Whisper as well.
- **Not better on Dutch.** Across all languages the technical report puts it slightly ahead of
  Whisper large-v3 (FLEURS 4.90 vs 5.27 WER, Common Voice 9.18 vs 10.77), but it gives no figure
  per language. An independent test on FLEURS (about 150 read sentences per language) measured
  Dutch at **7.4% WER for Qwen3-ASR 1.7B against 5.7% for Whisper large-v3 turbo**, the model the
  app uses. In that test Whisper turbo also won on most other smaller European languages (Swedish,
  Danish, Finnish, Polish, Czech and others), while Qwen3-ASR won on English, German and French. A
  community fine-tune reports 6.7% zero-shot on Dutch Common Voice. None of this is
  conversational speech, so it says little about interviews, but it shows no advantage for Dutch.
- **Probably not verbatim.** Like Cohere, it is trained to produce clean text. The app's verbatim
  mode depends on Whisper writing out fillers such as "[uhm]".
- **Hard to run in the app.** There is no llama.cpp or whisper.cpp support. GGUF builds run in
  transcribe.cpp or CrispASR, and the transcribe.cpp build failed on this machine during the Cohere
  test (see the workaround below). The aligner needs a fork branch of transcribe.cpp that is not
  upstream yet.

**Decision.** Not tested further. It would be a second engine and a download of about 2 GB (plus
an aligner without Dutch) for a model that, on the evidence available, does not recognise Dutch
better than what the app already uses. Worth another look only if a later version adds Dutch to
the aligner and an independent Dutch benchmark on conversational speech shows a clear gain.

**Sources**
- [Qwen3-ASR on GitHub](https://github.com/QwenLM/Qwen3-ASR): languages, aligner languages, benchmark table
- [Qwen3-ASR technical report](https://arxiv.org/abs/2601.21337) (arXiv 2601.21337)
- [Qwen3-ASR vs Whisper on FLEURS, 30 languages](https://whispernotes.app/blog/qwen3-asr-vs-whisper) (independent, MLX 8-bit vs whisper.cpp)
- [Qwen3-ForcedAligner GGUF for transcribe.cpp](https://huggingface.co/Adit2K/Qwen3-ForcedAligner-0.6B-gguf) and the [CrispASR discussion](https://huggingface.co/Qwen/Qwen3-ASR-0.6B/discussions/12)

## November 2026: a second recogniser and a name-finding model

Two ideas were tested on the same Dutch interview: a second speech model as a "second opinion"
next to Whisper, and a small language model that finds names for the pseudonymisation check.
Both were built far enough to measure, and both were left out for now: they cost a large download,
extra time or extra clicks, for little gain.

The main lesson: a researcher who transcribes verbatim has to listen to the whole interview
anyway. That listening pass is where the time goes. A feature that points at errors you would hear
during that pass anyway saves very little.

**Test material:** one interview of 2:21:45, recorded with one microphone per speaker (`mic1.wav`),
and a 5-minute fragment of it (07:30-12:30). There is **no hand-corrected reference
transcript**, so no word error rates could be measured. `bench-out/correctie_07m30-12m30.txt` is
a template that was never corrected, so earlier comparisons against it were invalid. Machine:
Ryzen 7 7700 and an RTX 5060 Ti (Vulkan).

### Cohere Transcribe as a second opinion (not implemented)

**Idea.** Run a second recogniser on exactly the same audio chunks as Whisper and keep Whisper's
timestamps. Where the two differ, offer the researcher the alternative. Whisper large-v3 instead
of turbo was not an option: earlier tests by the maintainer showed no real gain.

**Setup**
- Cohere Transcribe (`cohere-transcribe-03-2026`), run with [transcribe.cpp](https://github.com/handy-computer/transcribe.cpp)
  (MIT, ggml) as GGUF Q4_K_M (1.56 GB) and Q8_0. Both quantisations gave nearly the same
  differences, so Q4_K_M is enough.
- The chunks came from `pt bench --dump-chunks`, so both models heard the same audio.
- Fillers, punctuation and case were ignored when comparing the two transcripts.

**Speed**

| | Whisper large-v3-turbo q8 | Cohere Q4_K_M |
|---|---|---|
| GPU, full interview | 143 s | 108 s (about 75% extra on top of Whisper) |
| CPU, 5-minute fragment, 8 threads | 97 s | 30 s |
| CPU, 5-minute fragment, 4 threads | 161 s | 45 s |

**Differences across the full interview:** 2,430.
- Cohere writes a clean verbatim. It drops repetitions, "ja", "zeg maar" and the like, so the
  1,000 places where only Whisper has words are not useful.
- What is left: 1,242 places where the words differ plus 173 where only Cohere heard something,
  about **600 per hour**.
  Most of these are rewordings ("aan kunnen vragen" → "aanvragen", "dat" ↔ "het") or plain
  Cohere errors ("leelijk", "foreplanting").

**Spell checker as referee.** The Windows spell checker (Spell Checking API, nl-NL) split those
600 per hour into four groups:

| Group | Per hour | What it is |
|---|---|---|
| Whisper wrote a non-word, Cohere a real word | 41 | Nearly all real Whisper errors, and Cohere is mostly right: ontslachtig → omslachtig, groepsbeleiders → groepsleiders, zenuwstelte → zenuwstelsel, gichelen → giechelen |
| Whisper was already unsure (below the yellow threshold) | 188 | Often garbled audio where both models are wrong |
| Both are real words and Whisper was sure | 342 | Mostly Cohere's rewording. The few real catches are hidden in it, for example "bleek" → "bleef" |
| Cohere wrote a non-word | 28 | Whisper is nearly always right |

**Net gain**
- The first group is exactly what a spell checker already finds without Cohere: 157 non-words in
  Whisper's output, 66 per hour, including English code-switching such as "trash" and "social".
- For the single-word cases in that group (41 in the whole interview), the spell checker's own
  suggestions already contained Cohere's word 16 times. Windows also suggested "tactloos" for
  "takloos", where Cohere said "dakloos".
- In the other 25 cases Cohere was right in some ("mogelijkerwijs", "teleurgesteld") and wrong in
  others ("prachtigste", "borderland").
- So the gain is about **5 to 10 better words per hour of interview**, at places that are already
  marked.
- The errors that matter most, real words that are wrong and that Whisper was sure about, cannot be
  picked out of the 342-per-hour group without flooding the researcher.

**Costs**
- A 1.6 GB extra download, and about 75% more time on the GPU.
- A second inference engine next to whisper.cpp.
- On Windows the `transcribe-cpp-sys` build script failed (MSBuild MSB1009 through a junction in
  `%LOCALAPPDATA%`). It only worked with a manual CMake build and `TRANSCRIBE_DIR`. macOS was not
  tried.
- The spell-check referee needs a Dutch spell checker installed in the operating system.

**Revisit if** a hand-corrected reference shows that the cross-check finds real-word errors with
few false alarms, or if a second model appears that writes true verbatim.

### Name finder for the pseudonymisation check (removed)

**Idea.** Find names, places and organisations with a small multilingual NER model, so that "Find
automatically" also knows what kind a term is and catches names a capitalisation rule misses.

**Models tried** (GLiNER family, run with ONNX Runtime, which the app already has for the speaker
model)
- **knowledgator/gliner-x-small** (mt5-small, Apache-2.0): 8-bit ONNX of 173 MB plus a 16 MB
  tokenizer, 189 MB in total. The full interview took 7.6 s with 8 threads and 11.2 s with 4.
- **gliner-x-base:** no better.
- **urchade/gliner_multi_pii-v1:** useless on Dutch (highest score 0.32).
- **gliner-pii-edge:** English only.

**Result on the full interview** (after filtering fillers and ordinary words for both methods)

| | Terms to go through | Only in this list |
|---|---|---|
| With the model | 38 | LVB, N1, N.E, Duitsers, plus false hits such as "Verbaal" and "Baby-jongetjes" |
| Capitalisation rule only | 35 | Campina, Beethoven, "Mocht" |

- Every real person and place name (Alex, Jantine, Floris, Anton, Saskia, Jörg Korn, Delft,
  Loosdrecht and so on) was found by both.
- The model's labels were often wrong: "Japanner", "Fanta" and "Italianen" became a person,
  "UvA" a place, and "LVB" (here most likely a diagnosis) an organisation.
- On the 5-minute fragment the model found 2 terms and the rule 1. The extra one, "Verbaal", is a
  false hit.

**Costs**
- 189 MB to download, and one more choice for the user.
- The Hugging Face `tokenizers` crate with Oniguruma, a C library, in the build.
- A model pinned to a Hugging Face commit.

**Decision.** Removed before it was committed. "Find automatically" uses the capitalisation rule,
the names list and patterns for dates, numbers, postcodes, e-mail addresses and phone numbers.
The test did improve the rule:
- capitals at the start of a sentence no longer count as evidence for a name;
- interjections such as "Alright" and "Goh" are on the list of ordinary words.

**Revisit if** tests on more interviews show names that the rule misses, for example names that
only ever appear at the start of a sentence. Technical notes for a new attempt:
- GLiNER in span mode (markerV0). The prompt is `<<ENT>> person <<ENT>> location ... <<SEP>>`
  followed by the words.
- ONNX inputs: `input_ids`, `attention_mask`, `words_mask`, `text_lengths`, `span_idx`,
  `span_mask` (bool). The logits have the shape [1, words, 12, labels].
- Decoding: sigmoid above 0.5, then the best spans that do not overlap.
- Feed windows of about 160 words that end at a sentence end.
- Remove fillers first: the model takes a capitalised "Eh" for a name.

### Where the material is

None of this is in git:
- the analysis output is in `bench-out/xc/`;
- the scripts are in `.tools/scripts/`: `xcheck.py`, `xtiers.py`, `xspell.py`, `xspellonly.py`
  and `winspell.cs` / `winspell.ps1`.

The models and the transcribe.cpp builds were deleted after the test. `pt bench --dump-chunks`
stays in the command-line tool, so the comparison can be repeated with another recogniser.
