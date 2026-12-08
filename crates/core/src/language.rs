//! The languages an interview can be transcribed in.
//!
//! Whisper knows about 99 languages. The app offers the ones that are written with spaces
//! between words and from left to right, because the transcript is built from words (pauses,
//! fillers, speaker turns, word timings) and the editor and exports assume that direction.
//! Chinese, Japanese and Thai (no spaces) and Arabic, Persian, Hebrew and Urdu (right to left)
//! are left out for now.
//!
//! The list in `src/lib/languages.ts` must name the same codes; a test checks that.

use serde::{Deserialize, Deserializer, Serialize, Serializer};
use std::fmt;

/// What the app knows about one interview language.
pub struct LanguageInfo {
    /// Whisper's language code (ISO 639-1).
    pub code: &'static str,
    /// English name, for logs and the command line.
    pub name: &'static str,
    /// Whisper large-v3 makes few mistakes in this language (a word error rate of about 10% or
    /// less on the FLEURS benchmark). The others work, with clearly more to correct.
    pub reliable: bool,
    /// Hesitation sounds this language writes, next to the common ones ("uhm", "hm").
    pub fillers: &'static [&'static str],
    /// Single words a listener says ("ja", "oui"): an utterance of only these goes inline.
    pub listening: &'static [&'static str],
    /// Short reactions of several words ("dat snap ik", "I see"), with single spaces.
    pub phrases: &'static [&'static str],
    /// A transcript in which hesitations are written out, shown to the model as its style.
    /// Without one the model leaves out more fillers.
    pub primer: Option<&'static str>,
}

const fn lang(code: &'static str, name: &'static str, reliable: bool) -> LanguageInfo {
    LanguageInfo { code, name, reliable, fillers: &[], listening: &[], phrases: &[], primer: None }
}

/// Every interview language. Dutch and English come first: their indices are fixed.
pub static LANGUAGES: &[LanguageInfo] = &[
    LanguageInfo {
        fillers: crate::lexicon::FILLERS_NL,
        listening: crate::lexicon::BACKCHANNEL_NL,
        phrases: crate::lexicon::PHRASES_NL,
        primer: Some("Uhm, ja, ik eh... ik denk dat het, uh, hmm, best wel lastig was. Mm-hm. Nou, ehm, weet je, ik, ik weet het niet. Oké."),
        ..lang("nl", "Dutch", true)
    },
    LanguageInfo {
        fillers: crate::lexicon::FILLERS_EN,
        listening: crate::lexicon::BACKCHANNEL_EN,
        phrases: crate::lexicon::PHRASES_EN,
        primer: Some("Um, yeah, I, uh... I think it was, hmm, kind of hard, you know. Mm-hmm. Well, erm, I mean, I, I don't know. Okay."),
        ..lang("en", "English", true)
    },
    LanguageInfo {
        fillers: &["äh", "ähm", "öh", "öhm", "ähh"],
        listening: &["ja", "jaja", "genau", "stimmt", "okay", "ok", "klar", "richtig", "achso"],
        phrases: &["ach so", "ja genau", "ich verstehe", "das stimmt", "ach ja"],
        primer: Some("Ähm, ja, ich äh... ich glaube, das war, hm, schon ziemlich schwierig. Mhm. Naja, ähm, weißt du, ich, ich weiß es nicht. Okay."),
        ..lang("de", "German", true)
    },
    LanguageInfo {
        fillers: &["euh", "heu", "euhm", "hum"],
        listening: &["oui", "ouais", "d'accord", "ok", "okay", "voilà", "exactement", "bien", "mmh"],
        phrases: &["ah bon", "ah oui", "je vois", "c'est ça", "tout à fait"],
        primer: Some("Euh, oui, je euh... je pense que c'était, hum, assez difficile. Mmh. Bon, euh, tu sais, je, je sais pas. D'accord."),
        ..lang("fr", "French", true)
    },
    LanguageInfo {
        fillers: &["em", "eh", "mmm"],
        listening: &["sí", "vale", "claro", "ok", "okay", "exacto", "ya"],
        phrases: &["ya veo", "claro que sí", "ah vale"],
        primer: Some("Eh, sí, yo eh... creo que fue, mmm, bastante difícil. Mhm. Pues, eh, ya sabes, yo, yo no sé. Vale."),
        ..lang("es", "Spanish", true)
    },
    LanguageInfo {
        fillers: &["ehm", "ehh", "mmm"],
        listening: &["sì", "certo", "esatto", "ok", "okay", "giusto", "già", "infatti"],
        phrases: &["ho capito", "ah sì", "va bene"],
        primer: Some("Ehm, sì, io eh... penso che sia stato, mmm, abbastanza difficile. Mhm. Beh, ehm, sai, io, io non lo so. Va bene."),
        ..lang("it", "Italian", true)
    },
    lang("pt", "Portuguese", true),
    lang("pl", "Polish", true),
    lang("tr", "Turkish", true),
    lang("ro", "Romanian", true),
    lang("uk", "Ukrainian", true),
    lang("ru", "Russian", true),
    lang("cs", "Czech", true),
    lang("sv", "Swedish", true),
    lang("da", "Danish", true),
    lang("no", "Norwegian", true),
    lang("fi", "Finnish", true),
    lang("ca", "Catalan", true),
    lang("id", "Indonesian", true),
    lang("bg", "Bulgarian", false),
    lang("el", "Greek", false),
    lang("hu", "Hungarian", false),
    lang("sk", "Slovak", false),
    lang("hr", "Croatian", false),
    lang("sl", "Slovenian", false),
    lang("lt", "Lithuanian", false),
    lang("lv", "Latvian", false),
    lang("et", "Estonian", false),
    lang("vi", "Vietnamese", false),
    lang("hi", "Hindi", false),
];

/// An interview language: one entry of [`LANGUAGES`], stored as its code ("nl", "de").
#[derive(Clone, Copy, PartialEq, Eq, Hash)]
pub struct Language(u8);

#[allow(non_upper_case_globals)]
impl Language {
    pub const Nl: Language = Language(0);
    pub const En: Language = Language(1);

    pub fn all() -> impl Iterator<Item = Language> {
        (0..LANGUAGES.len() as u8).map(Language)
    }

    pub fn info(self) -> &'static LanguageInfo {
        &LANGUAGES[self.0 as usize]
    }

    pub fn code(self) -> &'static str {
        self.info().code
    }

    pub fn from_code(code: &str) -> Option<Self> {
        let code = code.trim().to_ascii_lowercase();
        LANGUAGES.iter().position(|l| l.code == code).map(|i| Language(i as u8))
    }

    /// A code or an English name; Dutch and English also by their Dutch names.
    pub fn parse(s: &str) -> Option<Self> {
        let s = s.trim().to_lowercase();
        match s.as_str() {
            "nederlands" => return Some(Language::Nl),
            "engels" => return Some(Language::En),
            _ => {}
        }
        Self::from_code(&s).or_else(|| LANGUAGES.iter().position(|l| l.name.to_lowercase() == s).map(|i| Language(i as u8)))
    }

    /// The language of the app's own words when nobody chose one: Dutch for a Dutch
    /// interview, English otherwise.
    pub fn default_tags(self) -> TagLanguage {
        if self == Language::Nl {
            TagLanguage::Nl
        } else {
            TagLanguage::En
        }
    }

    /// The language the app's own words would be in if the interface language decides: `None`
    /// for Dutch and English (they follow the interview), the interface language otherwise.
    pub fn tags_for_interface(self, interface: TagLanguage) -> Option<TagLanguage> {
        (self != Language::Nl && self != Language::En).then_some(interface)
    }
}

impl fmt::Debug for Language {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.code())
    }
}

impl fmt::Display for Language {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.code())
    }
}

impl Serialize for Language {
    fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(self.code())
    }
}

impl<'de> Deserialize<'de> for Language {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        let code = String::deserialize(d)?;
        Language::from_code(&code).ok_or_else(|| serde::de::Error::custom(format!("unsupported interview language '{code}'")))
    }
}

/// The language of the words the app itself writes into a transcript: pause and overlap tags,
/// annotations and default speaker names. Dutch or English, also for an interview in another
/// language, where it follows the interface language at the time the language was chosen.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TagLanguage {
    Nl,
    En,
}

impl TagLanguage {
    /// From the interface language setting ("nl" or "en").
    pub fn from_interface(ui: &str) -> Self {
        if ui.eq_ignore_ascii_case("nl") {
            TagLanguage::Nl
        } else {
            TagLanguage::En
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn dutch_and_english_keep_their_codes_and_indices() {
        assert_eq!(Language::Nl.code(), "nl");
        assert_eq!(Language::En.code(), "en");
        assert_eq!(Language::from_code("NL"), Some(Language::Nl));
        assert_eq!(Language::parse("Engels"), Some(Language::En));
        assert_eq!(Language::parse("german").map(Language::code), Some("de"));
        assert_eq!(Language::parse("tlh"), None);
    }

    #[test]
    fn codes_are_unique_and_known_to_whisper() {
        let mut seen = HashSet::new();
        for l in LANGUAGES {
            assert!(seen.insert(l.code), "{} twice", l.code);
            assert!(whisper_rs::get_lang_id(l.code).is_some(), "whisper does not know {}", l.code);
        }
    }

    #[test]
    fn stored_as_its_code() {
        let de = Language::from_code("de").unwrap();
        assert_eq!(serde_json::to_string(&de).unwrap(), "\"de\"");
        assert_eq!(serde_json::from_str::<Language>("\"nl\"").unwrap(), Language::Nl);
        assert!(serde_json::from_str::<Language>("\"xx\"").is_err());
    }

    #[test]
    fn tags_follow_the_interview_for_dutch_and_english() {
        let tr = Language::from_code("tr").unwrap();
        assert_eq!(Language::Nl.default_tags(), TagLanguage::Nl);
        assert_eq!(tr.default_tags(), TagLanguage::En);
        assert_eq!(Language::Nl.tags_for_interface(TagLanguage::En), None);
        assert_eq!(tr.tags_for_interface(TagLanguage::Nl), Some(TagLanguage::Nl));
    }

    #[test]
    fn the_interface_lists_the_same_languages() {
        let ts = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../../src/lib/languages.ts")).unwrap();
        let listed: Vec<&str> = ts
            .lines()
            .filter_map(|l| l.trim().strip_prefix("{ code: \""))
            .filter_map(|l| l.split('"').next())
            .collect();
        let ours: Vec<&str> = LANGUAGES.iter().map(|l| l.code).collect();
        assert_eq!(listed, ours);
    }
}
