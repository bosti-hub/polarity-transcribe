# Local Windows test build, the same way the release workflow builds it (Vulkan, NSIS installer).
# Run from the repository root:
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-win-local.ps1
# Needs the Vulkan SDK in %LOCALAPPDATA%\VulkanSDK and the updater key in ~/.tauri.
# The installer is copied to target\testbuild-local with the build number in its name (the number
# of commits, as Settings shows it; "-dev" when there were uncommitted changes).
$ErrorActionPreference = "Stop"
$env:VULKAN_SDK = Join-Path $env:LOCALAPPDATA "VulkanSDK\1.4.363.1"
$env:PATH = "$($env:VULKAN_SDK)\Bin;$($env:PATH)"
$env:CARGO_TARGET_DIR = "C:\Developer\ptvk"
$env:CL = "/O2 /Ob2 /DNDEBUG"
$env:GGML_NATIVE = "OFF"
$env:GGML_AVX = "ON"
$env:GGML_AVX2 = "ON"
$env:GGML_FMA = "ON"
$env:GGML_F16C = "ON"
$key = Join-Path $env:USERPROFILE ".tauri"
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content -Raw (Join-Path $key "polarity-transcribe-updater.key")
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = (Get-Content -Raw (Join-Path $key "polarity-transcribe-updater.password.txt")).Trim()

$number = (git rev-list --count HEAD).Trim()
$commit = (git rev-parse --short HEAD).Trim()
$dirty = [bool](git status --porcelain)
$label = if ($dirty) { "build $number-dev" } else { "build $number" }

Write-Host "== engine (pt-core, vulkan)"
cargo build --release --locked -p pt-core --features vulkan
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "== runtime DLLs"
node scripts/collect-runtime.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "== app and installer"
npm run tauri -- build --bundles nsis --config src-tauri/tauri.release.conf.json --config src-tauri/tauri.release.windows.conf.json --features vulkan
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$exe = Get-ChildItem "C:\Developer\ptvk\release\bundle\nsis\*.exe" | Sort-Object LastWriteTime | Select-Object -Last 1
$version = ($exe.Name -replace "^Polarity Transcribe_", "" -replace "_x64-setup\.exe$", "")
$outDir = "target\testbuild-local"
New-Item -ItemType Directory -Force $outDir | Out-Null
$out = Join-Path $outDir "Polarity Transcribe $version $label.exe"
Copy-Item $exe.FullName $out -Force
Write-Host "INSTALLER: $out ($commit$(if ($dirty) { ', with uncommitted changes' })) $([math]::Round($exe.Length / 1MB, 1)) MB"
