//! Studies: a set of interviews with shared settings and a list of participants.
//!
//! A study is one JSON file in the `studies` folder. Interviews stay in the projects folder and
//! point to their study (`Project::study_id`), so an interview can also exist on its own and
//! can be moved between studies. Participants belong to a study; interviews refer to them by id.

use crate::asr::{Language, TagLanguage};
use crate::fsutil::{now_ms, read_json, write_json};
use anyhow::{bail, Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Study {
    pub id: String,
    pub name: String,
    pub created_at: u64,
    pub updated_at: u64,
    /// Interview language for new interviews.
    pub language: Language,
    /// The language of the app's own words in new interviews, when it is not the interview
    /// language's default: see [`TagLanguage`].
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tag_language: Option<TagLanguage>,
    /// Names and terms the recogniser should know about in every interview of the study.
    pub glossary: Vec<String>,
    /// Pause threshold for new interviews (seconds).
    pub pause_threshold: f64,
    /// Default interviewer for new interviews.
    pub interviewer: String,
    /// Speaker label of the interviewer in transcripts ("Interviewer", "I").
    pub interviewer_label: String,
    /// Prefix of participant codes ("R" gives R01, R02, …).
    pub participant_prefix: String,
    /// Names of the participant attributes (columns), in display order.
    pub attributes: Vec<String>,
    /// Tags known in this study, in display order.
    pub tags: Vec<String>,
    pub participants: Vec<Participant>,
    pub notes: String,
    /// Replacements applied to every interview of the study when exporting.
    pub pseudonyms: Vec<Pseudonym>,
    /// Terms checked and left as they are in every interview (not identifying).
    pub keep_terms: Vec<String>,
    /// Recognise the interviewer by voice (proof of concept, off by default). The voice prints
    /// themselves are kept apart from the study, in the `voices` folder (see [`crate::voices`]).
    pub voice_recognition: bool,
    /// Coding with a language model is offered in this study. Off until the researcher switches it
    /// on; `None` = a study from before there was a choice (settled when the app starts).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub language_model: Option<bool>,
    /// The study's codebook: the codes passages are coded with, in their order.
    pub codes: Vec<Code>,
    /// What happened to the codebook, oldest first (see [`log_codebook`]).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub codebook_log: Vec<CodebookEvent>,
    /// Custom annotation tags (e.g. `"[kucht]"`) shared across interviews of the study.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub custom_tags: Vec<String>,
    /// Built-in annotation tags hidden for interviews of the study (`None` = default behaviour).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hidden_tags: Option<Vec<String>>,
}

/// One change to the codebook, kept in the study's log. Which fields are set depends on `kind`:
/// added and removed (`names`), renamed (`from`, `to`), moved (`names`, `from` and `to`: the old
/// and new main code, "" for none), described (`names`, `text`: the new description), and the
/// steps the app takes as one change: merged (`names` into `to`), built (`model`, the model's
/// answer in `text`, the `package`, `before` and `n` codes), descriptions (taken from an answer:
/// `model`, `text`, `n`), imported (`n` codes added), cleared (`n` codes), undone (`from`: the
/// kind of change undone).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct CodebookEvent {
    /// Milliseconds since the epoch.
    pub at: u64,
    pub kind: String,
    /// The code it is about, by id.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub code: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub names: Vec<String>,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub from: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub to: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub model: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub text: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub package: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub before: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub n: Option<u32>,
}

/// Most codes in a codebook, and most pseudonym rules in a study: far more than anyone makes, so
/// nothing a researcher made is ever left out.
pub const MAX_CODES: usize = 5000;
pub const MAX_PSEUDONYMS: usize = 5000;

/// How many events a codebook log keeps (the oldest go first), and how long a text in one may be.
pub const CODEBOOK_LOG_MAX: usize = 2000;
const CODEBOOK_LOG_TEXT_MAX: usize = 200_000;

impl CodebookEvent {
    fn of(kind: &str, at: u64) -> Self {
        Self { kind: kind.into(), at, ..Default::default() }
    }
}

/// What changed from one version of a codebook to the next, as log events: the codes added and
/// the codes removed (an event each), and per code a new name, main code or description. Colours
/// and memos are not logged.
pub fn codebook_changes(old: &[Code], new: &[Code], at: u64) -> Vec<CodebookEvent> {
    let label = |codes: &[Code], c: &Code| match codes.iter().find(|p| !c.parent.is_empty() && p.id == c.parent) {
        Some(p) => format!("{} / {}", p.name, c.name),
        None => c.name.clone(),
    };
    let name_of = |codes: &[Code], id: &str| codes.iter().find(|c| !id.is_empty() && c.id == id).map(|c| c.name.clone()).unwrap_or_default();
    let mut out = Vec::new();
    let added: Vec<String> = new.iter().filter(|c| !old.iter().any(|o| o.id == c.id)).map(|c| label(new, c)).collect();
    if !added.is_empty() {
        out.push(CodebookEvent { names: added, ..CodebookEvent::of("added", at) });
    }
    let removed: Vec<String> = old.iter().filter(|c| !new.iter().any(|n| n.id == c.id)).map(|c| label(old, c)).collect();
    if !removed.is_empty() {
        out.push(CodebookEvent { names: removed, ..CodebookEvent::of("removed", at) });
    }
    for c in new {
        let Some(o) = old.iter().find(|o| o.id == c.id) else { continue };
        if o.name != c.name {
            out.push(CodebookEvent { code: c.id.clone(), from: o.name.clone(), to: c.name.clone(), ..CodebookEvent::of("renamed", at) });
        }
        if o.parent != c.parent {
            out.push(CodebookEvent {
                code: c.id.clone(),
                names: vec![c.name.clone()],
                from: name_of(old, &o.parent),
                to: name_of(new, &c.parent),
                ..CodebookEvent::of("moved", at)
            });
        }
        if o.description.trim() != c.description.trim() {
            out.push(CodebookEvent { code: c.id.clone(), names: vec![c.name.clone()], text: c.description.trim().into(), ..CodebookEvent::of("described", at) });
        }
    }
    out
}

/// Add events to a codebook log. A new description of the code described last, within half an
/// hour, replaces that event (typing a description is not a history). Long texts are cut, and the
/// log keeps the newest [`CODEBOOK_LOG_MAX`] events.
pub fn log_codebook(log: &mut Vec<CodebookEvent>, events: Vec<CodebookEvent>) {
    let clip = |s: &mut String| {
        if s.len() > CODEBOOK_LOG_TEXT_MAX {
            *s = s.chars().take(CODEBOOK_LOG_TEXT_MAX).collect();
        }
    };
    for mut e in events {
        clip(&mut e.text);
        clip(&mut e.package);
        if e.kind == "described" {
            if let Some(last) = log.last_mut() {
                if last.kind == "described" && last.code == e.code && e.at.saturating_sub(last.at) < 30 * 60 * 1000 {
                    *last = e;
                    continue;
                }
            }
        }
        log.push(e);
    }
    if log.len() > CODEBOOK_LOG_MAX {
        let cut = log.len() - CODEBOOK_LOG_MAX;
        log.drain(..cut);
    }
}

/// A code of the codebook. Codings refer to it by id, so renaming a code keeps its passages.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Code {
    pub id: String,
    pub name: String,
    /// When the code applies, in the researcher's words (also given to a language model).
    pub description: String,
    /// Index into the app's palette of code colours.
    pub color: u32,
    /// Notes about the code made while analysing (a memo).
    pub memo: String,
    /// Id of the main code this is a subcode of; "" for a main code.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub parent: String,
    /// When the code came into the study's codebook (milliseconds since the epoch), set when the
    /// study saves it; 0 for a code from before.
    #[serde(skip_serializing_if = "is_zero")]
    pub created_at: u64,
}

fn is_zero(n: &u64) -> bool {
    *n == 0
}

/// When each code came into the codebook: kept for a code already there (also when the interface
/// sent it without), `now` for a new one. A code put back (an undo) keeps the time it has.
pub fn stamp_codes(old: &[Code], codes: &mut [Code], now: u64) {
    for c in codes.iter_mut().filter(|c| c.created_at == 0) {
        c.created_at = old.iter().find(|o| o.id == c.id).map_or(now, |o| o.created_at);
    }
}

/// One replacement: `find` (a name or other identifying detail) becomes `replace`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Pseudonym {
    pub find: String,
    pub replace: String,
}

impl Default for Study {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            created_at: 0,
            updated_at: 0,
            language: Language::Nl,
            tag_language: None,
            glossary: Vec::new(),
            pause_threshold: 3.0,
            interviewer: String::new(),
            interviewer_label: "Interviewer".into(),
            participant_prefix: "R".into(),
            attributes: Vec::new(),
            tags: Vec::new(),
            participants: Vec::new(),
            notes: String::new(),
            pseudonyms: Vec::new(),
            keep_terms: Vec::new(),
            voice_recognition: false,
            language_model: None,
            codes: Vec::new(),
            codebook_log: Vec::new(),
            custom_tags: Vec::new(),
            hidden_tags: None,
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Participant {
    pub id: String,
    /// Pseudonymous code used in transcripts and exports ("R03").
    pub code: String,
    /// Attribute values by attribute name.
    pub attributes: BTreeMap<String, String>,
    pub notes: String,
}

impl Participant {
    /// Nothing but a code: safe to remove when no interview refers to it any more.
    pub fn is_blank(&self) -> bool {
        self.notes.trim().is_empty() && self.attributes.values().all(|v| v.trim().is_empty())
    }
}

/// A new random id for a study or participant.
pub fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

impl Study {
    /// The language of the app's own words: tags, annotations and default speaker names.
    pub fn tags(&self) -> TagLanguage {
        self.tag_language.unwrap_or(self.language.default_tags())
    }

    pub fn participant(&self, id: &str) -> Option<&Participant> {
        self.participants.iter().find(|p| p.id == id)
    }

    /// The next free code: the prefix and the lowest number above all existing ones (R01, R02…).
    pub fn next_code(&self) -> String {
        let prefix = self.participant_prefix.trim();
        let highest = self
            .participants
            .iter()
            .filter_map(|p| p.code.trim().strip_prefix(prefix).and_then(|n| n.trim().parse::<u32>().ok()))
            .max()
            .unwrap_or(0);
        format!("{prefix}{:02}", highest + 1)
    }

    /// Add a participant with the next free code and return its id.
    pub fn add_participant(&mut self) -> String {
        let p = Participant { id: new_id(), code: self.next_code(), ..Default::default() };
        let id = p.id.clone();
        self.participants.push(p);
        id
    }

    /// Remember a tag in the study's list (keeps the first spelling).
    pub fn learn_tag(&mut self, tag: &str) {
        let tag = tag.trim();
        if !tag.is_empty() && !self.tags.iter().any(|t| t.eq_ignore_ascii_case(tag)) {
            self.tags.push(tag.to_string());
        }
    }
}

#[derive(Debug, Clone)]
pub struct StudyStore {
    root: PathBuf,
}

impl StudyStore {
    pub fn new(root: impl Into<PathBuf>) -> Result<Self> {
        let root = root.into();
        fs::create_dir_all(&root).with_context(|| format!("could not create {}", root.display()))?;
        Ok(Self { root })
    }

    pub fn path(&self, id: &str) -> Result<PathBuf> {
        if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
            bail!("invalid study id");
        }
        Ok(self.root.join(format!("{id}.json")))
    }

    pub fn create(&self, name: &str, language: Language) -> Result<Study> {
        self.create_with_tags(name, language, None)
    }

    /// A new study whose tags and default labels are in `tag_language` (see [`TagLanguage`]).
    pub fn create_with_tags(&self, name: &str, language: Language, tag_language: Option<TagLanguage>) -> Result<Study> {
        let now = now_ms();
        let mut s = Study {
            id: new_id(),
            name: name.trim().to_string(),
            created_at: now,
            updated_at: now,
            language,
            tag_language,
            language_model: Some(false),
            ..Default::default()
        };
        if s.tags() == TagLanguage::En {
            s.participant_prefix = "P".into();
        }
        write_json(&self.path(&s.id)?, &s)?;
        Ok(s)
    }

    pub fn load(&self, id: &str) -> Result<Study> {
        read_json(&self.path(id)?)
    }

    pub fn save(&self, study: &mut Study) -> Result<()> {
        study.updated_at = now_ms();
        write_json(&self.path(&study.id)?, study)
    }

    /// All readable studies, by name.
    pub fn list(&self) -> Vec<Study> {
        let mut out: Vec<Study> = fs::read_dir(&self.root)
            .into_iter()
            .flatten()
            .flatten()
            .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
            .filter_map(|e| read_json::<Study>(&e.path()).ok())
            .filter(|s| !s.id.is_empty())
            .collect();
        out.sort_by_key(|s| s.name.to_lowercase());
        out
    }

    pub fn delete(&self, id: &str) -> Result<()> {
        let path = self.path(id)?;
        if path.exists() {
            fs::remove_file(&path).with_context(|| format!("could not delete {}", path.display()))?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Every field the interface writes into a study comes back from a save (see the same test
    /// for an interview's extras in src-tauri, and src/lib/stored.test.ts, which ties the shared
    /// file to the TypeScript types).
    #[test]
    fn a_code_keeps_the_time_it_came_into_the_codebook() {
        let code = |id: &str, at: u64| Code { id: id.into(), name: id.into(), created_at: at, ..Default::default() };
        let old = vec![code("a", 5), code("b", 0)];
        // "a" sent without its time, "b" from before the mark, "c" new, "d" put back with its own time.
        let mut new = vec![code("a", 0), code("b", 0), code("c", 0), code("d", 3)];
        stamp_codes(&old, &mut new, 99);
        assert_eq!(new.iter().map(|c| c.created_at).collect::<Vec<_>>(), vec![5, 0, 99, 3]);
    }

    #[test]
    fn a_study_keeps_every_field_the_interface_writes() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!("../../../src/lib/fixtures/stored.json")).unwrap();
        let full = fixture["study"].clone();
        let study: Study = serde_json::from_value(full.clone()).unwrap();
        assert_eq!(serde_json::to_value(&study).unwrap(), full);
    }

    #[test]
    fn participant_codes_count_up_from_the_highest() {
        let mut s = Study::default();
        assert_eq!(s.next_code(), "R01");
        s.add_participant();
        s.add_participant();
        assert_eq!(s.participants[1].code, "R02");
        s.participants[0].code = "R07".into();
        assert_eq!(s.next_code(), "R08");
        s.participant_prefix = "P".into();
        assert_eq!(s.next_code(), "P01");
    }

    fn code(id: &str, name: &str, parent: &str, description: &str) -> Code {
        Code { id: id.into(), name: name.into(), parent: parent.into(), description: description.into(), ..Default::default() }
    }

    #[test]
    fn codebook_changes_are_logged_per_kind() {
        let old = vec![code("a", "Moraal", "", ""), code("b", "Afkeuring", "a", ""), code("c", "Gevolgen", "", ""), code("d", "Oud", "", "")];
        let new = vec![
            code("a", "Opvattingen", "", ""),
            code("b", "Normen", "c", "Houding tegenover gebruik."),
            code("c", "Gevolgen", "", ""),
            code("e", "Partner", "c", ""),
        ];
        let events = codebook_changes(&old, &new, 5);
        let kinds: Vec<&str> = events.iter().map(|e| e.kind.as_str()).collect();
        assert_eq!(kinds, ["added", "removed", "renamed", "renamed", "moved", "described"]);
        assert_eq!(events[0].names, ["Gevolgen / Partner"]);
        assert_eq!(events[1].names, ["Oud"]);
        assert_eq!((events[2].from.as_str(), events[2].to.as_str()), ("Moraal", "Opvattingen"));
        assert_eq!((events[4].from.as_str(), events[4].to.as_str()), ("Moraal", "Gevolgen"));
        assert_eq!(events[5].text, "Houding tegenover gebruik.");
        assert!(codebook_changes(&new, &new, 6).is_empty());
    }

    #[test]
    fn typing_a_description_is_one_event_and_the_log_keeps_the_newest() {
        let mut log = Vec::new();
        let described = |at: u64, text: &str| CodebookEvent { code: "b".into(), text: text.into(), ..CodebookEvent::of("described", at) };
        log_codebook(&mut log, vec![described(1_000, "Hou"), described(60_000, "Houding.")]);
        assert_eq!(log.len(), 1);
        assert_eq!(log[0].text, "Houding.");
        // Later than half an hour: a new event.
        log_codebook(&mut log, vec![described(60_000 + 31 * 60 * 1000, "Houding tegenover.")]);
        assert_eq!(log.len(), 2);
        log_codebook(&mut log, (0..CODEBOOK_LOG_MAX as u64).map(|i| CodebookEvent::of("added", 10_000_000 + i)).collect());
        assert_eq!(log.len(), CODEBOOK_LOG_MAX);
        assert_eq!(log[0].at, 10_000_000);
    }

    #[test]
    fn tags_are_learned_once() {
        let mut s = Study::default();
        s.learn_tag("Pilot");
        s.learn_tag("pilot");
        s.learn_tag(" ");
        assert_eq!(s.tags, ["Pilot"]);
    }

    #[test]
    fn create_list_delete() {
        let dir = std::env::temp_dir().join(format!("pt-study-{}", uuid::Uuid::new_v4()));
        let store = StudyStore::new(&dir).unwrap();
        let mut s = store.create(" Werkdruk ", Language::Nl).unwrap();
        assert_eq!(s.name, "Werkdruk");
        s.add_participant();
        store.save(&mut s).unwrap();
        let list = store.list();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].participants.len(), 1);
        assert!(store.load("../x").is_err());
        store.delete(&s.id).unwrap();
        assert!(store.list().is_empty());
        let _ = fs::remove_dir_all(dir);
    }
}
