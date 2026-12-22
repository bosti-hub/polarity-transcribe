//! Opening the data folder when the app starts. When that fails the app says why and what can be
//! done. Without this a failed `setup` makes Tauri panic, which on Windows closes the app without
//! a word.

use crate::coding_edit;
use crate::state::{AppState, Settings};
use rfd::{MessageButtons, MessageDialog, MessageDialogResult, MessageLevel};
use std::path::PathBuf;

/// The app's state; asks what to do as long as it cannot be opened.
pub fn open(data_dir: PathBuf) -> AppState {
    let dutch = pt_core::fsutil::read_json::<Settings>(&data_dir.join("settings.json"))
        .map(|s| s.ui_language == "nl")
        .unwrap_or(false);
    loop {
        let error = match AppState::new(data_dir.clone()) {
            Ok(state) => return state,
            Err(e) => format!("{e:#}"),
        };
        let words = Words::new(dutch, &error, coding_edit::is_pending(&data_dir));
        match words.ask() {
            Choice::Retry => {}
            // When this fails too, the next round asks again.
            Choice::OpenAnyway => drop(coding_edit::set_aside(&data_dir)),
            Choice::Quit => std::process::exit(1),
        }
    }
}

#[derive(Debug, PartialEq)]
enum Choice {
    Retry,
    OpenAnyway,
    Quit,
}

struct Words {
    title: &'static str,
    text: String,
    retry: &'static str,
    /// Only offered when a half-finished change of the codes is what is in the way.
    anyway: Option<&'static str>,
    quit: &'static str,
}

impl Words {
    fn new(dutch: bool, error: &str, pending: bool) -> Self {
        let text = match (dutch, pending) {
            (true, true) => format!(
                "Een wijziging van je codes werd de vorige keer onderbroken en kan niet worden teruggedraaid. Je opnames en transcripten zijn niet veranderd.\n\nIs de schijf vol? Maak ruimte en probeer het opnieuw. Met Toch openen kunnen sommige interviews de oude codes hebben en andere de nieuwe; het herstelbestand blijft bewaard.\n\n{error}"
            ),
            (false, true) => format!(
                "A change to your codes was interrupted last time and cannot be rolled back. Your recordings and transcripts have not changed.\n\nIs the disk full? Free up space and try again. With Open anyway some interviews may have the old codes and others the new ones; the recovery file is kept.\n\n{error}"
            ),
            (true, false) => format!("De map met je interviews kan niet worden geopend. Er is niets veranderd.\n\n{error}"),
            (false, false) => format!("The folder with your interviews cannot be opened. Nothing was changed.\n\n{error}"),
        };
        let l = |nl, en| if dutch { nl } else { en };
        Self {
            title: l("Polarity Transcribe kan niet openen", "Polarity Transcribe cannot open"),
            text,
            retry: l("Opnieuw proberen", "Try again"),
            anyway: pending.then_some(l("Toch openen", "Open anyway")),
            quit: l("Afsluiten", "Quit"),
        }
    }

    fn ask(&self) -> Choice {
        let buttons = match self.anyway {
            Some(anyway) => MessageButtons::YesNoCancelCustom(self.retry.into(), anyway.into(), self.quit.into()),
            None => MessageButtons::OkCancelCustom(self.retry.into(), self.quit.into()),
        };
        let answer = MessageDialog::new().set_level(MessageLevel::Error).set_title(self.title).set_description(&self.text).set_buttons(buttons).show();
        self.choice(answer)
    }

    fn choice(&self, answer: MessageDialogResult) -> Choice {
        match answer {
            MessageDialogResult::Yes | MessageDialogResult::Ok => Choice::Retry,
            MessageDialogResult::No if self.anyway.is_some() => Choice::OpenAnyway,
            MessageDialogResult::Custom(label) if label == self.retry => Choice::Retry,
            MessageDialogResult::Custom(label) if self.anyway == Some(label.as_str()) => Choice::OpenAnyway,
            _ => Choice::Quit,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn open_anyway_is_only_offered_for_an_interrupted_change() {
        for dutch in [true, false] {
            let pending = Words::new(dutch, "details", true);
            assert!(pending.text.ends_with("details"));
            assert_eq!(pending.choice(MessageDialogResult::Custom(pending.retry.into())), Choice::Retry);
            assert_eq!(pending.choice(MessageDialogResult::Custom(pending.anyway.unwrap().into())), Choice::OpenAnyway);
            assert_eq!(pending.choice(MessageDialogResult::Custom(pending.quit.into())), Choice::Quit);
            assert_eq!(pending.choice(MessageDialogResult::Cancel), Choice::Quit);
            let other = Words::new(dutch, "details", false);
            assert!(other.anyway.is_none());
            assert_eq!(other.choice(MessageDialogResult::No), Choice::Quit);
        }
    }
}
