#!/usr/bin/env node
// Pack the Windows build into an MSIX package for the Microsoft Store.
//
//   node scripts/pack-msix.mjs
//
// Run on Windows after the release build (`tauri build … --config
// src-tauri/tauri.release.windows.conf.json`), which leaves the executable in the target folder,
// and after scripts/collect-runtime.mjs (the DLLs in src-tauri/runtime/). Uses makepri and
// makeappx from the Windows SDK. Writes target/msix/Polarity-Transcribe-<version>-Store.msix.
//
// The package is not signed: the Store signs it on upload. To install it on a test PC first,
// sign it with a test certificate whose subject is the Publisher in the manifest.
//
// What goes in is what the installer puts next to the executable: the app, FFmpeg, DirectML,
// the Visual C++ runtime and the example study. The manifest is src-tauri/windows/msix/AppxManifest.xml.

import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fail = (message) => {
  console.error(`[pack-msix] error: ${message}`);
  process.exit(1);
};

if (process.platform !== "win32") fail("MSIX packages are made on Windows (makeappx is part of the Windows SDK)");

// --- Version: the Store wants four numbers and the last one 0 --------------------------------
const cargo = readFileSync(join(root, "Cargo.toml"), "utf8");
const version = cargo.match(/\[workspace\.package\][^[]*?\bversion\s*=\s*"(\d+)\.(\d+)\.(\d+)"/);
if (!version) fail("no version in [workspace.package] of Cargo.toml");
const msixVersion = `${version[1]}.${version[2]}.${version[3]}.0`;

// --- Windows SDK tools, newest SDK first ------------------------------------------------------
function sdkTool(name) {
  const bin = join(process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)", "Windows Kits", "10", "bin");
  if (existsSync(bin)) {
    const versions = readdirSync(bin)
      .filter((v) => /^10\.\d+\.\d+\.\d+$/.test(v))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const v of versions) {
      const tool = join(bin, v, "x64", name);
      if (existsSync(tool)) return tool;
    }
  }
  fail(`${name} not found; install the Windows SDK`);
}

// --- The files ---------------------------------------------------------------------------------
const targetDir = process.env.CARGO_TARGET_DIR ? resolve(process.env.CARGO_TARGET_DIR) : join(root, "target");
const release = join(targetDir, "release");
// Tauri names the built executable after the product; the cargo name is the fallback.
const exe = ["Polarity Transcribe.exe", "polarity-transcribe.exe"].map((n) => join(release, n)).find(existsSync);
if (!exe) fail(`no executable in ${release}; build the app first`);
const ffmpeg = join(root, "src-tauri", "binaries", "ffmpeg-x86_64-pc-windows-msvc.exe");
if (!existsSync(ffmpeg)) fail("the FFmpeg sidecar is missing (scripts/build-ffmpeg.sh)");
const runtime = join(root, "src-tauri", "runtime");
const dlls = existsSync(runtime) ? readdirSync(runtime).filter((f) => f.toLowerCase().endsWith(".dll")) : [];
for (const required of ["DirectML.dll", "vcruntime140.dll"]) {
  if (!dlls.includes(required)) fail(`${required} is missing in src-tauri/runtime (scripts/collect-runtime.mjs)`);
}

const out = join(targetDir, "msix");
const pkg = join(out, "Package");
rmSync(out, { recursive: true, force: true });
mkdirSync(pkg, { recursive: true });

copyFileSync(exe, join(pkg, "polarity-transcribe.exe")); // the name in the manifest
copyFileSync(ffmpeg, join(pkg, "ffmpeg.exe"));
for (const dll of dlls) copyFileSync(join(runtime, dll), join(pkg, dll));
// The example study (bundle.resources in tauri.conf.json): the app looks for it next to the executable.
const demo = join(root, "src-tauri", "resources", "demo", "polarity-demo.zip");
if (!existsSync(demo)) fail("src-tauri/resources/demo/polarity-demo.zip is missing");
mkdirSync(join(pkg, "demo"), { recursive: true });
copyFileSync(demo, join(pkg, "demo", "polarity-demo.zip"));
// The licences (bundle.resources too).
mkdirSync(join(pkg, "licenses"), { recursive: true });
copyFileSync(join(root, "src-tauri", "resources", "licenses", "LGPL-2.1.txt"), join(pkg, "licenses", "LGPL-2.1.txt"));
copyFileSync(join(root, "LICENSE"), join(pkg, "licenses", "LICENSE.txt"));
copyFileSync(join(root, "THIRD-PARTY-NOTICES.md"), join(pkg, "licenses", "THIRD-PARTY-NOTICES.md"));
const msixDir = join(root, "src-tauri", "windows", "msix");
cpSync(join(msixDir, "Assets"), join(pkg, "Assets"), { recursive: true });
const manifest = readFileSync(join(msixDir, "AppxManifest.xml"), "utf8").replaceAll("{{VERSION}}", msixVersion);
if (!manifest.includes(`Version="${msixVersion}"`)) fail("the manifest has no Version=\"{{VERSION}}\" to fill in");
writeFileSync(join(pkg, "AppxManifest.xml"), manifest);

// --- Resource index (lets Windows pick the right icon size) and the package ------------------
const run = (tool, args) => {
  console.log(`[pack-msix] ${tool.split("\\").pop()} ${args.join(" ")}`);
  execFileSync(tool, args, { stdio: "inherit" });
};
const makepri = sdkTool("makepri.exe");
const priconfig = join(out, "priconfig.xml");
run(makepri, ["createconfig", "/cf", priconfig, "/dq", "en-US", "/pv", "10.0.0", "/o"]);
run(makepri, ["new", "/pr", pkg, "/cf", priconfig, "/mn", join(pkg, "AppxManifest.xml"), "/of", join(pkg, "resources.pri"), "/o"]);

const msix = join(out, `Polarity-Transcribe-${version[1]}.${version[2]}.${version[3]}-Store.msix`);
run(sdkTool("makeappx.exe"), ["pack", "/d", pkg, "/p", msix, "/o"]);
console.log(`[pack-msix] ${msix} (version ${msixVersion})`);
