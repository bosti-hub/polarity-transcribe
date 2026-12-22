# Third-party notices

Polarity Transcribe itself is released under the MIT License (see [LICENSE](LICENSE)). The
installers and the models the app downloads contain or use the following third-party work.

## Shipped inside the installers

| Component | Used for | License |
| --- | --- | --- |
| [FFmpeg](https://ffmpeg.org) (separate executable, built by `scripts/build-ffmpeg.sh` from the unmodified official source release named in that script, without GPL or non-free parts) | Reading audio files, writing the playback copy and quote fragments | LGPL 2.1 or later |
| [LAME](https://lame.sourceforge.io) 3.100 (linked into the FFmpeg executable above, built from the unmodified official source by the same script) | MP3 quote fragments | LGPL 2.0 or later |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) and ggml | Speech recognition | MIT |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime), prebuilt by the [ort](https://github.com/pykeio/ort) project | Running the speaker model | MIT |
| DirectML (`DirectML.dll`, Windows only) | Required by the ONNX Runtime build | Microsoft DirectML redistributable license |
| Microsoft Visual C++ runtime (`msvcp140*.dll`, `vcruntime140*.dll`, Windows only) | C++ runtime of the above | Microsoft Visual Studio redistributable license |
| [Silero VAD](https://github.com/snakers4/silero-vad) model, converted for whisper.cpp | Finding speech and silence | MIT |
| [Tauri](https://tauri.app) and the Rust crates listed in `Cargo.lock` | Application shell and engine | MIT and/or Apache-2.0 (a few: BSD, ISC, MPL-2.0, Unicode, Zlib, Unlicense) |
| [React](https://react.dev), [TipTap](https://tiptap.dev) / ProseMirror, [Radix UI](https://www.radix-ui.com), [lucide](https://lucide.dev), [docx](https://docx.js.org), [zustand](https://github.com/pmndrs/zustand), [Tailwind CSS](https://tailwindcss.com) and the other packages listed in `package-lock.json` | User interface and export | MIT, ISC, 0BSD or Apache-2.0 |
| [Inter](https://rsms.me/inter/) typeface (bundled, so no font is fetched from the internet) | User interface | SIL Open Font License 1.1 |
| Example study (`demo/polarity-demo.zip`): a written interview read by computer-generated voices made with [ElevenLabs](https://elevenlabs.io) on a paid plan | The optional example project | Script and coding: MIT, as the app; audio: used under the ElevenLabs paid-plan commercial licence |

FFmpeg (with LAME) is shipped as a separate executable and is not linked into the Polarity
Transcribe binary. It is distributed under the GNU Lesser General Public License v2.1 or later
(<https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html>). The unmodified corresponding source
code (the licence is in the installed app's `licenses` folder, as `LGPL-2.1.txt`) is available from <https://ffmpeg.org/releases/> and
<https://sourceforge.net/projects/lame/files/lame/>; the exact versions and build options are in
`scripts/build-ffmpeg.sh`.

## Downloaded by the app on request (not in the installers)

| Model | Source | License |
| --- | --- | --- |
| Whisper large-v3-turbo, large-v3 and small (OpenAI), in GGML format | `huggingface.co/ggerganov/whisper.cpp` | MIT |
| WeSpeaker ResNet34-LM speaker embedding model, trained on VoxCeleb | `github.com/k2-fsa/sherpa-onnx` release files | Apache-2.0 (model code); the VoxCeleb data it was trained on is licensed CC BY 4.0 |

Checked against `cargo metadata` and `package-lock.json` for version 1.0.1 (no GPL/AGPL or
non-free dependencies; `lightningcss` is MPL-2.0 build-time only via `@tailwindcss/vite`).
