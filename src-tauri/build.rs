fn main() {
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
