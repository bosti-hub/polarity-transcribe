//! Whether the app runs from the Microsoft Store (an MSIX package) and what that changes.
//!
//! The Store build is the same executable as the installer build, wrapped in an MSIX package
//! (`scripts/pack-msix.mjs`). Packaged, updates come from the Store, so the app's own updater
//! stays off. The data folder is the same: the package turns file system write virtualisation
//! off (see `src-tauri/windows/msix/AppxManifest.xml`), so Windows does not move it into the
//! package's own folder, and both builds see the same studies.

/// The package family name when running from an MSIX package, otherwise `None`.
#[cfg(windows)]
pub fn family_name() -> Option<String> {
    use std::sync::OnceLock;
    static NAME: OnceLock<Option<String>> = OnceLock::new();
    NAME.get_or_init(|| {
        #[link(name = "kernel32")]
        extern "system" {
            // appmodel.h, Windows 8 and later.
            fn GetCurrentPackageFamilyName(length: *mut u32, name: *mut u16) -> i32;
        }
        const ERROR_INSUFFICIENT_BUFFER: i32 = 122;
        let mut len: u32 = 0;
        // SAFETY: a null buffer with length 0 only asks for the required length.
        let rc = unsafe { GetCurrentPackageFamilyName(&mut len, std::ptr::null_mut()) };
        // APPMODEL_ERROR_NO_PACKAGE (15700) when the process has no package identity.
        if rc != ERROR_INSUFFICIENT_BUFFER || len == 0 {
            return None;
        }
        let mut buf = vec![0u16; len as usize];
        // SAFETY: `buf` holds `len` UTF-16 units, as the first call asked for.
        if unsafe { GetCurrentPackageFamilyName(&mut len, buf.as_mut_ptr()) } != 0 {
            return None;
        }
        let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        Some(String::from_utf16_lossy(&buf[..end]))
    })
    .clone()
}

#[cfg(not(windows))]
pub fn family_name() -> Option<String> {
    None
}

/// Whether the app was installed from the Microsoft Store.
pub fn from_store() -> bool {
    family_name().is_some()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn not_packaged_under_test() {
        assert!(!from_store());
    }
}
