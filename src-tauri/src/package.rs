//! Whether the app runs from the Microsoft Store (an MSIX package) and what that changes.
//!
//! The Store build is the same executable as the installer build, wrapped in an MSIX package
//! (`scripts/pack-msix.mjs`). Packaged, two things differ:
//! - updates come from the Store, so the app's own updater stays off;
//! - Windows redirects what the app writes under `%LOCALAPPDATA%` to the package's own folder
//!   (`%LOCALAPPDATA%\Packages\<family>\LocalCache\Local\…`). The app does not notice, but
//!   Explorer, which runs outside the package, does: a folder the app opens must be the real one.

use std::path::{Path, PathBuf};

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

/// Where a path under `%LOCALAPPDATA%` really is on disk, for showing it outside the app.
/// Unchanged when not packaged, when the path lies elsewhere, or when Windows kept the file in
/// its real place (it does so for folders that existed before the package was installed).
pub fn on_disk(path: &Path) -> PathBuf {
    let Some(family) = family_name() else { return path.to_path_buf() };
    let Some(local) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) else { return path.to_path_buf() };
    redirected(path, &local, &family).filter(|p| p.exists()).unwrap_or_else(|| path.to_path_buf())
}

fn redirected(path: &Path, local: &Path, family: &str) -> Option<PathBuf> {
    let rest = path.strip_prefix(local).ok()?;
    Some(local.join("Packages").join(family).join("LocalCache").join("Local").join(rest))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_local_app_data_into_the_package() {
        let local = Path::new("/u/AppData/Local");
        let got = redirected(Path::new("/u/AppData/Local/nl.polarity.transcribe/projects"), local, "Fam_123");
        assert_eq!(
            got,
            Some(PathBuf::from("/u/AppData/Local/Packages/Fam_123/LocalCache/Local/nl.polarity.transcribe/projects"))
        );
        assert_eq!(redirected(Path::new("/u/Documents/x.docx"), local, "Fam_123"), None);
    }

    #[test]
    fn not_packaged_under_test() {
        assert!(!from_store());
        assert_eq!(on_disk(Path::new("/a/b")), PathBuf::from("/a/b"));
    }
}
