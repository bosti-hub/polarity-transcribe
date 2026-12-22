# Building Polarity Transcribe from source

Polarity Transcribe is a [Tauri 2](https://tauri.app) app: a Rust workspace for the engine and
desktop shell, and a React 19 + TypeScript + Vite + Tailwind 4 frontend. Speech recognition uses
[whisper.cpp](https://github.com/ggml-org/whisper.cpp) through the `whisper-rs` crate, which
compiles whisper.cpp from source with CMake and generates bindings with bindgen (libclang).
Telling voices apart uses ONNX Runtime through the `ort` crate, which downloads a prebuilt ONNX
Runtime library at build time (from `cdn.pyke.io`, checksum-verified by the crate) and links it
statically.

Supported build platforms are Windows x64 and macOS on Apple Silicon. Linux is not supported.

## Prerequisites

### All platforms

- [Rust](https://rustup.rs), stable toolchain.
- [Node.js](https://nodejs.org) 22 with npm.
- [CMake](https://cmake.org) 3.x on `PATH` (or set the `CMAKE` environment variable to its full
  path).
- LLVM / libclang, needed by bindgen.
- An `ffmpeg` executable for development (see [FFmpeg](#ffmpeg)).

### Windows

- Visual Studio 2022 Build Tools with the "Desktop development with C++" workload (MSVC compiler
  and Windows SDK). The Build Tools include a copy of CMake under
  `Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin`.
- LLVM, for example from the official LLVM installer. If bindgen cannot find `libclang.dll`, set
  `LIBCLANG_PATH` to the folder that contains it (typically `C:\Program Files\LLVM\bin`).
  Without installing LLVM: `pip install --target .tools/libclang libclang` and point
  `LIBCLANG_PATH` at `.tools\libclang\clang\native`.
- WebView2 runtime (preinstalled on Windows 10/11).
- For GPU acceleration (used for published builds): the
  [Vulkan SDK](https://vulkan.lunarg.com/sdk/home), tested with 1.4.363.1. The ggml Vulkan backend
  needs `VULKAN_SDK` at build time and `glslc` on `PATH`. No administrator rights are needed: the
  SDK installs into your user folder with
  `vulkansdk.exe --root %LOCALAPPDATA%\VulkanSDK\<version> --accept-licenses --default-answer --confirm-command install copy_only=1`;
  then set `VULKAN_SDK` to that folder and add its `Bin` to `PATH`.
- **Short build folder for Vulkan builds.** whisper.cpp's shader generator nests so deeply that
  the paths under `target\` exceed Windows' 260-character limit (error FTK1011). Build into a
  short folder, for example `set CARGO_TARGET_DIR=C:\ptvk`.

### macOS

- Xcode Command Line Tools (`xcode-select --install`). They provide clang, libclang and the Metal
  toolchain. The full Xcode app is not needed.
- CMake, for example via Homebrew (`brew install cmake`).
- Rust's `aarch64-apple-darwin` target (installed by default on an Apple Silicon Mac).

## macOS build environment

Set the deployment target for every build, so whisper.cpp, the app and the FFmpeg sidecar all
target the same minimum macOS version as `minimumSystemVersion` in `tauri.release.conf.json`:

```sh
export MACOSX_DEPLOYMENT_TARGET=13.3
```

Notes from the first macOS build (Apple M5, macOS 26, November 2026):

- `crates/core/build.rs` links clang's runtime library (`libclang_rt.osx.a`) on macOS. The
  prebuilt ONNX Runtime calls `__isPlatformVersionAtLeast` (from Objective-C `@available`);
  debug builds get it from Rust's `compiler_builtins`, but release builds with LTO drop it and
  the link fails with `Undefined symbols ... ___isPlatformVersionAtLeast`. Nothing to do by hand.
- The linker warns that ONNX Runtime's objects were built for macOS 13.4 while the target is
  13.3. The build works; it means the app is only verified for 13.4 and newer.
- `scripts/build-ffmpeg.sh` must be executable in git (`100755`); it was committed from Windows
  without that bit, which made `./scripts/build-ffmpeg.sh` fail here and in the macOS release
  job.
- No other changes were needed: typecheck, frontend tests and `cargo test -p pt-core` pass as
  on Windows.
- Speed on an Apple M5 (base GPU, Metal), large-v3-turbo q8_0: recognition about 16x real time,
  the whole pipeline about 11x (a 5-minute recording in 26 seconds; a 2 h 22 min recording
  with two microphones in 12 minutes including the import). For comparison: an RTX 5060 Ti
  does about 56x.

## Windows build environment

Two settings are needed on Windows, both through environment variables:

1. **Optimisation flags.** The `cmake` crate replaces CMake's per-configuration MSVC flags and
   drops every `/O` flag, which leaves whisper.cpp unoptimised and 10 to 50 times slower. `cl.exe`
   prepends the contents of the `CL` environment variable to its command line, which puts the
   flags back:

   ```
   CL=/O2 /Ob2 /DNDEBUG
   ```

2. **Portable CPU baseline.** By default ggml optimises for the CPU of the build machine. For
   binaries that run on other computers, use a fixed x86-64 baseline (AVX2, roughly 2013 and newer):

   ```
   GGML_NATIVE=OFF
   GGML_AVX=ON
   GGML_AVX2=ON
   GGML_FMA=ON
   GGML_F16C=ON
   ```

The easiest way to set these for every `cargo` invocation is a local `.cargo/config.toml`
(gitignored). Copy [`.cargo/config.example.toml`](../.cargo/config.example.toml) to
`.cargo/config.toml` and adjust the machine-specific paths (`CMAKE`, `LIBCLANG_PATH`) or remove
them if those tools are already found.

Do not set the `GGML_*` x86 flags on macOS.

## FFmpeg

The engine decodes audio by running FFmpeg as a child process. It looks for the executable in this
order:

1. The path in the `PT_FFMPEG` environment variable.
2. Next to the application executable (this is where the bundled sidecar ends up in an installed
   app).
3. `ffmpeg` on `PATH`.

For development, any reasonably recent FFmpeg on `PATH` works (for example `winget install ffmpeg`
or `brew install ffmpeg`), or point `PT_FFMPEG` at one.

Release builds ship a minimal, LGPL-only FFmpeg as a Tauri sidecar. It has no video decoders or
encoders: video is only copied, to put a subtitle track next to it. It includes LAME (LGPL) for MP3
quote fragments and `aeval` to beep pseudonymised names out of them (the disguised voices are made
in the app itself, `crates/core/src/disguise.rs`); both source tarballs are
pinned by SHA-256. Build it with:

```sh
scripts/build-ffmpeg.sh            # target triple defaults to the host
scripts/build-ffmpeg.sh aarch64-apple-darwin
```

The output is `src-tauri/binaries/ffmpeg-<target-triple>[.exe]`. On Windows the script must run in
an [MSYS2](https://www.msys2.org) MINGW64 or UCRT64 shell with these packages installed (UCRT64
shown):

```sh
pacman -S make diffutils tar curl mingw-w64-ucrt-x86_64-gcc mingw-w64-ucrt-x86_64-nasm
```

MSYS2 does not need administrator rights: unpacking the `msys2-base-x86_64-<date>.tar.xz`
archive from the [MSYS2 releases](https://github.com/msys2/msys2-installer/releases) into a user
folder is enough. Run the script from that folder's `usr\bin\bash.exe -l` with `MSYSTEM=UCRT64`
and `CHERE_INVOKING=1` set, from the repository root. The build takes a few minutes.

The script is idempotent; it only rebuilds when the pinned FFmpeg version or the script changes.

## Commands

```sh
npm install                 # frontend dependencies and the Tauri CLI

npm run tauri dev           # run the app in development mode (hot reload for the frontend)

npm run typecheck           # TypeScript check
npm test                    # frontend unit tests (Vitest)
cargo test -p pt-core       # engine tests
```

Release build on macOS (requires the FFmpeg sidecar, see above):

```sh
npm run tauri build -- --features metal --config src-tauri/tauri.release.conf.json
```

This writes `target/release/bundle/dmg/Polarity Transcribe_<version>_aarch64.dmg` (about
14 MiB), ad-hoc signed, with FFmpeg in `Contents/MacOS/ffmpeg`. The release configuration
creates signed update packages, which needs `TAURI_SIGNING_PRIVATE_KEY`. That key only lives on
the release machine and in the GitHub secrets; for a local test build without it, switch the
update packages off:

```sh
npm run tauri build -- --features metal --config src-tauri/tauri.release.conf.json --config '{"bundle":{"createUpdaterArtifacts":false}}'
```

To check that the bundled FFmpeg is used, start the app from Finder or with `open` (apps
started that way do not get Homebrew's `PATH`) and import a recording.

Release build on Windows (requires the FFmpeg sidecar, the Vulkan SDK and a short
`CARGO_TARGET_DIR`, see above):

```sh
cargo build --release -p pt-core --features vulkan
node scripts/collect-runtime.mjs
npm run tauri build -- --features vulkan --config src-tauri/tauri.release.conf.json --config src-tauri/tauri.release.windows.conf.json
```

`src-tauri/tauri.conf.json` is the development configuration. The release configurations are
merged on top of it:

- `tauri.release.conf.json` adds the FFmpeg sidecar (`bundle.externalBin`) and the macOS ad-hoc
  signing identity. The release workflow replaces "-" with the Developer ID when the Apple
  secrets are set (see [Signing the Mac app](#signing-the-mac-app)).
- `tauri.release.windows.conf.json` adds the DLLs that must sit next to the Windows executable:
  `DirectML.dll` (the ONNX Runtime build links against it) and the Visual C++ runtime, so the app
  starts on a computer without the VC++ redistributable. `scripts/collect-runtime.mjs` gathers
  them into `src-tauri/runtime/` (gitignored) after the engine has been built once.

A plain `npm run tauri build` without the release configurations also works for a quick local
installer. That installer has no FFmpeg and no runtime DLLs inside, so it only runs on a computer
that has `ffmpeg` on `PATH` and the Visual C++ redistributable installed. Do not hand it out.

GPU acceleration is selected with Cargo features on the app crate: `--features metal` on macOS
and `--features vulkan` on Windows, both used for published builds. At run time the app picks the
device itself (`crates/core/src/gpu.rs`): a dedicated graphics card with enough memory if there
is one, otherwise graphics built into the processor, otherwise the processor. Chips with an
unmistakable name are classified by a small table (`classify`: clearly fast, clearly slow).
Outside macOS, every other chip races the processor once, on the first chunk of the first
transcription; the result is remembered per chip and app version in `gpu-check.json` in the
models folder (delete it to race again). To add a chip to the table, use the name that Settings
or `pt bench --gpu` reports. On Windows
`vulkan-1.dll` (installed by every graphics driver) is delay-loaded, so the Vulkan build also
starts on a PC without it and then runs on the processor. `PT_GPU_DEVICE=<index>` or
`PT_GPU_DEVICE=cpu` overrides the choice for testing.

A `cuda` feature exists for experiments but is not used for published builds.

Installers are written to `target/release/bundle/` (or `target/<triple>/release/bundle/` when
`--target` is given).

### The `pt` command-line harness

`crates/cli` builds a small binary, `pt`, for benchmarking and testing the engine without the UI.
For example, to transcribe the first 60 seconds of a file:

```sh
cargo run --release -p pt-cli -- bench <file> --start 0 --duration 60 --model models/ggml-large-v3-turbo-q8_0.bin
```

To run the complete pipeline on one or two recordings and print the transcript:

```sh
cargo run --release -p pt-cli -- run --in1 <file> [--in2 <file>] --lang nl
```

The models are looked up in `models/` (gitignored); use `--model`, `--vad-model` and
`--voice-model` to point elsewhere, and `--help` on each subcommand for all options. The app
downloads the speech and voice models into its data folder (on macOS
`~/Library/Application Support/nl.polarity.transcribe/models`); the voice activity model is
built into the app and is in `crates/core/assets`. Link them into `models/` to reuse them:

```sh
mkdir -p models
ln -s ~/Library/Application\ Support/nl.polarity.transcribe/models/* models/
ln -s ../crates/core/assets/ggml-silero-v5.1.2.bin models/
```

On macOS add `--features metal` to the `cargo run`/`cargo build` of `pt-cli` and pass `--gpu`;
without them the harness runs on the processor. Setting
`PT_KEEP_JOB=1` keeps the job folder after a successful run, so a second run with `--project <id>`
skips recognition and only repeats the assembly of the transcript.

Always use `--release` (or at least the workspace's dev profile, which already optimises
dependencies): unoptimised inference is unusably slow.

## Continuous integration

- `.github/workflows/ci.yml` runs on every push and pull request on Windows and macOS (Apple
  Silicon): typecheck, frontend tests, and `cargo test` of the engine and the app crate.
- `.github/workflows/release.yml` runs on `v*` tags, or by hand. It first runs the checks of
  `ci.yml`, then builds the FFmpeg sidecar, collects the Windows runtime DLLs and builds the NSIS
  installer (Windows), the DMG (macOS) and the Microsoft Store package (MSIX, always kept as an
  artifact of the run). For a tag it attaches the installers to a draft GitHub Release. Started by
  hand it is a test build: the installers are kept as artifacts and no release is made, unless
  `draft_release` is ticked. The version is in `version` under `[workspace.package]` in the root
  `Cargo.toml`, in `package.json` and in `CITATION.cff`; the tests check that they are the same. The
  tag must match it, for example `v1.0.1`. Windows builds always include Vulkan with CPU fallback.

The FFmpeg source tarball is pinned by SHA-256 in
`scripts/build-ffmpeg.sh`; when changing the version, check the new tarball's signature first
(the comment above `FFMPEG_SHA256_PINNED` says how).

### Updates

Installed apps check `releases/latest/download/latest.json` of the repository named in
`plugins.updater.endpoints` in `src-tauri/tauri.conf.json` at startup (unless the user turns
it off in Settings), and offer a one-click update. The release workflow builds the update
packages and `latest.json` and signs them. Because drafts are not "latest", nothing reaches users
until you publish the draft release.

The app only installs packages signed with the updater key, whose public half is
`plugins.updater.pubkey`. This is a free minisign key, not a code-signing certificate. Before the
first release, add two repository secrets (Settings > Secrets and variables > Actions):

- `TAURI_SIGNING_PRIVATE_KEY`: the contents of the private key file.
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: its password.

Keep a backup of the private key: without it, installed apps can no longer be updated
automatically (users would have to download the next installer by hand). A new key pair is made
with `npx tauri signer generate -w <file>`; put the new public key in `tauri.conf.json`.

Running a newer installer by hand also installs over the old version without asking to uninstall
first: `src-tauri/windows/installer.nsi` is Tauri's NSIS template with that one question taken
out for upgrades (same version and downgrades still ask). When `@tauri-apps/cli` is upgraded,
copy its new template (`tauri-bundler`'s `src/bundle/windows/nsis/installer.nsi`) and apply the
change marked "Polarity Transcribe:" again.

To try the update flow locally, build a newer version with
`--config '{"version":"1.0.2"}'` (any number above the installed version) and `createUpdaterArtifacts`, serve its installer and a
`latest.json` from a local web server, and point a test build's `endpoints` at it (with
`"dangerousInsecureTransportProtocol": true` for plain http).

### Signing the Mac app

From 1.0 the Mac app is signed with a Developer ID Application certificate and notarised by
Apple, so Gatekeeper opens it without a warning. The release workflow does this when the
repository has these secrets; without them it builds ad hoc, as before:

| Secret | What |
| --- | --- |
| `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD` | the certificate with its private key as a base64 `.p12`, and its password |
| `APPLE_TEAM_ID` | the ten-character team ID (also in the certificate's name) |
| `APPLE_API_KEY`, `APPLE_API_ISSUER`, `APPLE_API_KEY_P8` | for notarising: an App Store Connect API key (key ID, issuer ID, the `.p8` file's text) |
| `APPLE_ID`, `APPLE_PASSWORD` | or instead: the Apple Account and an app-specific password |

`scripts/mac-signing.sh` sets them up on the Mac (run it without arguments for help); every
password is typed in the terminal and goes straight to the keychain and GitHub:

1. `scripts/mac-signing.sh request` makes a key and a certificate signing request in
   `~/.polarity-signing`.
2. On developer.apple.com: Certificates, Identifiers & Profiles → Certificates → + → Developer ID
   Application (G2 Sub-CA); upload `DeveloperID.certSigningRequest`, download the `.cer`.
3. `scripts/mac-signing.sh install <the .cer>`: the `.p12` (with a new password), the login
   keychain and the first three secrets.
4. Notarisation, one of the two:
   - API key (preferred, not tied to the account's password): App Store Connect → Users and
     Access → Integrations → App Store Connect API → Team Keys → + (access "Developer"); note the
     issuer ID above the list and download the `.p8` (only once possible). Then
     `scripts/mac-signing.sh notary-api <AuthKey_….p8> <issuer ID>`.
   - Apple Account: account.apple.com → Sign-In and Security → App-Specific Passwords, then
     `scripts/mac-signing.sh notary-appleid <e-mail address>`.
5. `scripts/mac-signing.sh build` makes a signed, notarised and stapled local build and checks it
   (`spctl` must say "source=Notarized Developer ID"). After that, a test run of the release
   workflow does the same on GitHub.

Tauri notarises the app inside the DMG but not the DMG itself; a downloaded DMG that is not
notarised can be refused when it is opened. The workflow's step "Notarise the DMG" therefore
notarises and staples the DMG too, and in a release replaces the one tauri-action uploaded.

Keep the `.p12`, its password and the `.p8` in a password manager: Apple does not let you
download them again. A Developer ID certificate is valid for five years; apps signed and
notarised before it expires keep opening. Tauri signs the FFmpeg sidecar with the same identity
and the hardened runtime; the only entitlement is the microphone (`src-tauri/Entitlements.plist`).
After the switch from ad hoc to Developer ID, macOS asks once more for microphone and system
audio permission, because the app's signature changed.

## Repository layout

```
.
├── crates/
│   ├── core/          pt-core: engine (import, sync, speaker attribution, VAD, recognition, assembly)
│   └── cli/           pt-cli: the `pt` benchmark / test harness
├── src-tauri/         polarity-transcribe: Tauri app crate (commands, state, config, icons)
│   ├── tauri.conf.json           development configuration
│   ├── tauri.release.conf.json   release overrides (sidecar, macOS signing)
│   ├── tauri.release.windows.conf.json   Windows release overrides (runtime DLLs)
│   ├── binaries/                 FFmpeg sidecar output (gitignored)
│   └── runtime/                  Windows runtime DLLs (gitignored)
├── src/               React + TypeScript frontend
├── scripts/
│   ├── build-ffmpeg.sh           builds the minimal LGPL FFmpeg sidecar
│   ├── collect-runtime.mjs       gathers the DLLs the Windows installer ships
│   ├── pack-msix.mjs             packs the Microsoft Store package
│   ├── mac-signing.sh            sets up signing and notarising on the Mac
│   ├── build-win-local.ps1       local Windows test build
│   ├── check-release.mjs         checks version and tag before a release
│   └── screenshots.mjs           takes the Store and README screenshots again
├── demo/              sources of the example study
├── docs/              STATUS.md (start here), ROADMAP, DEVLOG, BUILDING, PRIVACY, HELP-AUTHORING,
│                      STORE-LISTING, release notes and screenshots
├── .cargo/config.example.toml    template for local build environment variables
└── .github/workflows/            CI and release pipelines
```
