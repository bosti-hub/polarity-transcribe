fn git(args: &[&str]) -> Option<String> {
    let out = std::process::Command::new("git").args(args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

fn emit_build_info() {
    if let Some(head) = git(&["rev-parse", "--git-path", "HEAD"]) {
        println!("cargo:rerun-if-changed={head}");
    }
    if let Some(logs) = git(&["rev-parse", "--git-path", "logs/HEAD"]) {
        println!("cargo:rerun-if-changed={logs}");
    }
    let number = git(&["rev-list", "--count", "HEAD"]).unwrap_or_default();
    let commit = git(&["rev-parse", "--short", "HEAD"]).unwrap_or_default();
    let dirty = match git(&["status", "--porcelain"]) {
        Some(s) if !s.is_empty() => "1",
        _ => "",
    };
    println!("cargo:rustc-env=PT_BUILD_NUMBER={number}");
    println!("cargo:rustc-env=PT_BUILD_COMMIT={commit}");
    println!("cargo:rustc-env=PT_BUILD_DIRTY={dirty}");
}

fn main() {
    emit_build_info();
    // Recording the computer's sound uses a Core Audio tap, which macOS has from 14.2 on. Link
    // Core Audio weakly so the program still starts on macOS 13, where those functions are
    // missing (pt_core::record never calls them there).
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rustc-link-arg=-Wl,-weak_framework,CoreAudio");
    }
    // See pt_core::gpu: load the Vulkan loader lazily so the app also starts without it.
    if std::env::var_os("CARGO_FEATURE_VULKAN").is_some() && std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        println!("cargo:rustc-link-arg-bins=/DELAYLOAD:vulkan-1.dll");
        println!("cargo:rustc-link-arg-bins=delayimp.lib");
    }
    tauri_build::build()
}
