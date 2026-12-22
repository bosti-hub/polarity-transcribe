//! Sharing interviews between researchers: one ZIP file with a whole study or a single interview.
//!
//! The archive holds what the editor needs (the transcript, the editor's extras, the diagnostics
//! and the playback audio), not the decoded audio caches: those are large and can be rebuilt from
//! the original recordings. An imported interview can therefore be read, corrected and exported,
//! but not transcribed again.
//!
//! Layout:
//! ```text
//! polarity-transcribe.json      manifest (format, app version, the study, the interview folders)
//! interviews/1/project.json
//! interviews/1/transcript.json
//! interviews/1/extras.json      (when present)
//! interviews/1/report.json      (when present)
//! interviews/1/manual.json      (only while a typed text waits to be linked to the recording)
//! interviews/1/playback.m4a
//! ```
//! Import reads only these names, so nothing in an archive can be written outside the app's own
//! folders.

use crate::fsutil::now_ms;
use crate::pipeline::{PLAYBACK_FILE, REPORT_FILE};
use crate::project::{files, Project, Status, Store};
use crate::study::{codebook_changes, log_codebook, new_id, stamp_codes, Pseudonym, Study, StudyStore, MAX_CODES};
use anyhow::{bail, Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{BufReader, BufWriter, Read, Write};
use std::path::Path;
use std::sync::{Mutex, PoisonError};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

pub const MANIFEST: &str = "polarity-transcribe.json";
/// Raised when the layout changes in a way older versions cannot read.
pub const FORMAT: u32 = 1;

/// The researcher's own text waiting to be linked to the recording (src-tauri/src/manual.rs).
const MANUAL: &str = "manual.json";
/// Files of an interview folder that go into the archive. The first two are required.
const SHARED: [&str; 6] = [files::PROJECT, files::TRANSCRIPT, files::EXTRAS, REPORT_FILE, MANUAL, PLAYBACK_FILE];
/// Most a single file may unpack to: guards against damaged or hostile archives.
const MAX_JSON: u64 = 256 << 20;
const MAX_AUDIO: u64 = 8 << 30;
/// Cap on unique interviews in one archive to guard against manifest amplification.
const MAX_INTERVIEWS: usize = 500;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    /// A whole study: imported as a study of its own.
    Study,
    /// One or more interviews: they join their study when it is already there.
    Interviews,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub format: u32,
    pub app_version: String,
    pub exported_at: u64,
    pub kind: Kind,
    pub study: Option<Study>,
    /// Folders inside the archive, one per interview.
    pub interviews: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Imported {
    /// The study the interviews are in now, if any.
    pub study_id: Option<String>,
    /// The study was new on this computer (created by the import).
    pub new_study: bool,
    pub interviews: usize,
}

fn transcribed(store: &Store, p: &Project) -> bool {
    p.status == Status::Ready && store.dir(&p.id).is_ok_and(|d| d.join(files::TRANSCRIPT).is_file())
}

/// Write `projects` (with their `study`) to a ZIP file at `dest`. Interviews that have no
/// transcript yet are left out. Returns how many interviews were written.
pub fn export(store: &Store, kind: Kind, study: Option<&Study>, projects: &[Project], dest: &Path) -> Result<usize> {
    let projects: Vec<&Project> = projects.iter().filter(|p| transcribed(store, p)).collect();
    if projects.is_empty() {
        bail!("there is no transcribed interview to export");
    }
    // A single interview takes along only the participants it refers to, not the whole list.
    let study = study.map(|s| {
        let mut s = s.clone();
        // Voice prints never travel with a study, and a colleague's copy does not start making
        // them on its own: that is their own choice.
        s.voice_recognition = false;
        if kind == Kind::Interviews {
            s.participants.retain(|x| projects.iter().any(|p| p.participant_ids.contains(&x.id)));
            // The codebook's history goes with the whole study only: it names other interviews.
            s.codebook_log.clear();
        }
        s
    });
    let manifest = Manifest {
        format: FORMAT,
        app_version: env!("CARGO_PKG_VERSION").into(),
        exported_at: now_ms(),
        kind,
        study,
        interviews: (1..=projects.len()).map(|i| format!("interviews/{i}")).collect(),
    };

    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).with_context(|| format!("could not create {}", parent.display()))?;
    }
    let part = dest.with_extension("zip.part");
    let written = (|| -> Result<()> {
        let file = File::create(&part).with_context(|| format!("could not write {}", part.display()))?;
        let mut zip = ZipWriter::new(BufWriter::new(file));
        let deflated = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        // Audio is compressed already: stored as it is, which is much faster.
        let stored = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        zip.start_file(MANIFEST, deflated)?;
        zip.write_all(&serde_json::to_vec_pretty(&manifest)?)?;
        for (p, folder) in projects.iter().zip(&manifest.interviews) {
            let dir = store.dir(&p.id)?;
            // Strip local filesystem paths before packing project.json so sender folders and
            // usernames never leak to a colleague.
            let mut clean_project = (*p).clone();
            for s in clean_project.sources.iter_mut().flatten() {
                s.original_path.clear();
            }
            zip.start_file(format!("{folder}/{}", files::PROJECT), deflated)?;
            zip.write_all(&serde_json::to_vec_pretty(&clean_project)?)?;
            for name in SHARED.iter().filter(|n| **n != files::PROJECT) {
                let path = dir.join(name);
                if !path.is_file() {
                    continue;
                }
                // Once linked, the researcher's text is in the transcript: an older copy of it
                // (from before a passage was deleted or a name replaced) never goes along.
                if *name == MANUAL && !fs::read(&path).is_ok_and(|b| waiting_text(&b)) {
                    continue;
                }
                let size = fs::metadata(&path)?.len();
                let options = if *name == PLAYBACK_FILE { stored } else { deflated };
                zip.start_file(format!("{folder}/{name}"), options.large_file(size >= u32::MAX as u64))?;
                let mut f = File::open(&path).with_context(|| format!("could not read {}", path.display()))?;
                std::io::copy(&mut f, &mut zip)?;
            }
        }
        zip.finish()?.flush()?;
        Ok(())
    })();
    // The unfinished file holds every interview's audio: never leave it in the user's folder.
    if let Err(e) = written.and_then(|()| fs::rename(&part, dest).with_context(|| format!("could not replace {}", dest.display()))) {
        let _ = fs::remove_file(&part);
        return Err(e);
    }
    Ok(projects.len())
}

/// Read the manifest of an archive (to check what it holds before importing).
pub fn read_manifest(src: &Path) -> Result<Manifest> {
    let mut zip = open(src)?;
    manifest(&mut zip)
}

fn open(src: &Path) -> Result<ZipArchive<BufReader<File>>> {
    let f = File::open(src).with_context(|| format!("could not open {}", src.display()))?;
    ZipArchive::new(BufReader::new(f)).context("this is not a ZIP file, or it is damaged")
}

fn manifest(zip: &mut ZipArchive<BufReader<File>>) -> Result<Manifest> {
    let bytes = match zip.by_name(MANIFEST) {
        Ok(entry) => read_limited(entry, MAX_JSON)?,
        Err(_) => bail!("this ZIP file was not exported by Polarity Transcribe"),
    };
    let m: Manifest = serde_json::from_slice(&bytes).context("the export's description is damaged")?;
    if m.format > FORMAT {
        bail!("this export was made by a newer version of Polarity Transcribe ({}); update the app first", m.app_version);
    }
    Ok(m)
}

/// Whether a manual.json holds a text still waiting to be linked to the recording. Linked, it is
/// only a marker (older versions kept the text in it as it was when linked).
fn waiting_text(bytes: &[u8]) -> bool {
    serde_json::from_slice::<serde_json::Value>(bytes).is_ok_and(|v| v["pending"] == true && v["transcript"].is_object())
}

/// Whether a text of the researcher's own waits in this interview's folder to be linked.
pub(crate) fn text_waits(dir: &Path) -> bool {
    fs::read(dir.join(MANUAL)).is_ok_and(|b| waiting_text(&b))
}

fn read_limited(entry: impl Read, max: u64) -> Result<Vec<u8>> {
    let mut out = Vec::new();
    entry.take(max + 1).read_to_end(&mut out)?;
    if out.len() as u64 > max {
        bail!("a file in the export is too large");
    }
    Ok(out)
}

/// Import an archive. A whole study becomes a study of its own (a copy, named with
/// `copy_suffix`, when this computer already has it). Single interviews join their study when it
/// is here, adding the participants and pseudonym rules they need, and bring it along otherwise.
/// An interview that is already here is imported as a copy, also named with `copy_suffix`.
///
/// `study_lock` is held while the study is read and written, not while the interviews are
/// unpacked. An import either succeeds or leaves nothing: on an error the interviews it made and
/// a study it created are removed again. A study it merged into keeps what was added to it
/// (merging only adds what is missing, so a retry adds nothing twice).
pub fn import(store: &Store, studies: &StudyStore, src: &Path, copy_suffix: &str, study_lock: &Mutex<()>) -> Result<Imported> {
    let mut zip = open(src)?;
    let m = manifest(&mut zip)?;

    // Read and check every unique interview folder before anything is written.
    let mut seen_folders = std::collections::HashSet::new();
    let mut interviews: Vec<(String, Project)> = Vec::new();
    for folder in &m.interviews {
        if !seen_folders.insert(folder.as_str()) {
            continue;
        }
        if interviews.len() >= MAX_INTERVIEWS {
            bail!("the export holds too many interviews");
        }
        let project: Project = match zip.by_name(&format!("{folder}/{}", files::PROJECT)) {
            Ok(entry) => serde_json::from_slice(&read_limited(entry, MAX_JSON)?).context("an interview in the export is damaged")?,
            Err(_) => bail!("an interview in the export is incomplete"),
        };
        if zip.by_name(&format!("{folder}/{}", files::TRANSCRIPT)).is_err() {
            bail!("the interview \"{}\" in the export has no transcript", project.name);
        }
        interviews.push((folder.clone(), project));
    }
    if interviews.is_empty() {
        bail!("the export holds no interviews");
    }

    // A study that arrives as a copy gets participants of its own (old id -> new id), so deleting
    // a participant in one of the two studies never touches the other's interviews.
    let mut renamed_participants: HashMap<String, String> = HashMap::new();
    // Interviews joining a study here: how their own pseudonym rules are made to fit it.
    let mut fit: Option<Fit> = None;
    let (study_id, new_study) = match m.study.clone() {
        None => (None, false),
        Some(mut s) => {
            let _guard = study_lock.lock().unwrap_or_else(PoisonError::into_inner);
            // A study here that cannot be read (damaged, or held by another program for a moment)
            // is here all the same: never write over it.
            let taken = studies.path(&s.id).is_ok_and(|p| p.exists());
            let existing = if taken && m.kind == Kind::Interviews {
                Some(studies.load(&s.id).context("the study these interviews belong to is on this computer, but it cannot be read")?)
            } else {
                None
            };
            match (m.kind, existing) {
                (Kind::Interviews, Some(mut here)) => {
                    let Merged { pseudonyms, codes, participants } = merge_study(&mut here, &s);
                    studies.save(&mut here)?;
                    fit = Some(Fit { study: pseudonyms, here: here.pseudonyms.clone(), codes, participants });
                    (Some(here.id), false)
                }
                _ => {
                    // Never accept biometric opt-in from an external archive.
                    s.voice_recognition = false;
                    if taken || s.id.is_empty() {
                        s.id = new_id();
                        s.name = format!("{}{copy_suffix}", s.name);
                        s.created_at = now_ms();
                        for x in &mut s.participants {
                            let id = new_id();
                            renamed_participants.insert(std::mem::replace(&mut x.id, id.clone()), id);
                        }
                    }
                    studies.save(&mut s)?;
                    (Some(s.id), true)
                }
            }
        }
    };

    // The interviews made so far, removed again when a later one fails.
    let mut made: Vec<String> = Vec::new();
    let unpacked = (|| -> Result<()> {
        for (folder, mut p) in interviews {
            if store.dir(&p.id).map(|d| d.exists()).unwrap_or(true) {
                p.id = uuid::Uuid::new_v4().to_string();
                p.name = format!("{}{copy_suffix}", p.name);
            }
            p.study_id = study_id.clone();
            if study_id.is_none() {
                p.participant_ids.clear();
            }
            for x in &mut p.participant_ids {
                if let Some(id) = renamed_participants.get(x) {
                    x.clone_from(id);
                }
            }
            p.status = Status::Ready;
            p.error = None;
            p.batch = false;
            for s in p.sources.iter_mut().flatten() {
                s.original_path.clear();
            }
            let dir = store.dir(&p.id)?;
            // create_dir, not create_dir_all: a folder that appeared meanwhile is someone else's.
            fs::create_dir(&dir).with_context(|| format!("could not create {}", dir.display()))?;
            made.push(p.id.clone());
            // project.json last: a folder without it is an unfinished import that is swept away.
            for name in SHARED.iter().filter(|n| **n != files::PROJECT) {
                let Ok(entry) = zip.by_name(&format!("{folder}/{name}")) else { continue };
                let max = if *name == PLAYBACK_FILE { MAX_AUDIO } else { MAX_JSON };
                let part = dir.join(format!("{name}.part"));
                if *name == MANUAL {
                    // Only a text still waiting to be linked: an archive made by an older version
                    // may hold the text as it was when it was linked.
                    let bytes = read_limited(entry, max)?;
                    if !waiting_text(&bytes) {
                        continue;
                    }
                    fs::write(&part, bytes)?;
                } else if let (true, Some(fit)) = (*name == files::EXTRAS, fit.as_mut()) {
                    let bytes = read_limited(entry, max)?;
                    fs::write(&part, fit_extras(bytes, fit))?;
                } else if let (true, Some(codes)) = (*name == files::TRANSCRIPT, renamed_codes(fit.as_ref(), &p)) {
                    let bytes = read_limited(entry, max)?;
                    fs::write(&part, rename_speakers(bytes, &codes))?;
                } else {
                    let mut out = BufWriter::new(File::create(&part)?);
                    let copied = std::io::copy(&mut entry.take(max + 1), &mut out)?;
                    if copied > max {
                        bail!("a file in the export is too large");
                    }
                    out.flush()?;
                }
                fs::rename(&part, dir.join(name))?;
            }
            store.save(&mut p)?;
        }
        Ok(())
    })();
    if let Err(e) = unpacked {
        for id in &made {
            let _ = store.delete(id);
        }
        if let (true, Some(id)) = (new_study, &study_id) {
            let _guard = study_lock.lock().unwrap_or_else(PoisonError::into_inner);
            // Unless an interview was put in it meanwhile.
            if !store.list().iter().any(|p| p.study_id.as_deref() == Some(id.as_str())) {
                let _ = studies.delete(id);
            }
        }
        return Err(e);
    }
    Ok(Imported { study_id, new_study, interviews: made.len() })
}

/// A numbered placeholder as the app suggests them ("[naam 3]", "[name 12]"): its word and number.
fn numbered(replace: &str) -> Option<(&str, u32)> {
    let inner = replace.trim().strip_prefix('[')?.strip_suffix(']')?;
    let (word, n) = inner.trim_end().rsplit_once(' ')?;
    let word = word.trim();
    if word.is_empty() || word.contains(['[', ']']) || n.is_empty() || !n.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    Some((word, n.parse().ok()?))
}

fn placeholder_key(replace: &str) -> String {
    replace.trim().to_lowercase()
}

/// The same term, as the editor compares them (src/lib/anonymize.ts mergeRules).
fn same_term(a: &str, b: &str) -> bool {
    a.trim().to_lowercase() == b.trim().to_lowercase()
}

/// What the numbered placeholders of rules from elsewhere (`incoming`) become here, so that one
/// placeholder never stands for two people: the placeholder `here` already gives one of their
/// terms or, when `here` uses it for someone else, the next free number of its kind ("[naam 3]"
/// becomes "[naam 4]"). Terms that share a placeholder (spelling variants) stay together.
/// Placeholders without a number ("[datum]") are shared on purpose and stay as they are. Only
/// placeholders that change are in the map, keyed by `placeholder_key`.
fn renumbering(here: &[Pseudonym], incoming: &[Pseudonym]) -> HashMap<String, String> {
    let mut last: HashMap<String, u32> = HashMap::new();
    for r in here.iter().chain(incoming) {
        if let Some((word, n)) = numbered(&r.replace) {
            let top = last.entry(word.to_lowercase()).or_default();
            *top = (*top).max(n);
        }
    }
    let mut out = HashMap::new();
    let mut done = std::collections::HashSet::new();
    for r in incoming {
        let Some((word, _)) = numbered(&r.replace) else { continue };
        let key = placeholder_key(&r.replace);
        if !done.insert(key.clone()) {
            continue;
        }
        let terms: Vec<&str> = incoming
            .iter()
            .filter(|x| placeholder_key(&x.replace) == key && !x.find.trim().is_empty())
            .map(|x| x.find.as_str())
            .collect();
        let known = here.iter().find(|h| terms.iter().any(|t| same_term(&h.find, t)));
        let to = match known {
            Some(h) => h.replace.clone(),
            None if here.iter().any(|h| placeholder_key(&h.replace) == key) => {
                let top = last.entry(word.to_lowercase()).or_default();
                *top += 1;
                format!("[{word} {top}]")
            }
            None => continue,
        };
        if placeholder_key(&to) != key {
            out.insert(key, to);
        }
    }
    out
}

/// How the own pseudonym rules and code ids of interviews that join a study here are made to fit it.
struct Fit {
    /// What the colleague's study placeholders became here (see `renumbering`).
    study: HashMap<String, String>,
    /// The rules here: the study's, and those of the interviews joined so far.
    here: Vec<Pseudonym>,
    /// Colleague code ids that matched an existing code here by name + parent (old id -> existing id).
    codes: HashMap<String, String>,
    /// Participants whose code is another one here: id -> (code there, code here).
    participants: HashMap<String, (String, String)>,
}

/// The participant codes that are different here in interview `p` (code there -> code here), if any.
fn renamed_codes(fit: Option<&Fit>, p: &Project) -> Option<HashMap<String, String>> {
    let codes: HashMap<String, String> = p.participant_ids.iter().filter_map(|id| fit?.participants.get(id).cloned()).collect();
    (!codes.is_empty()).then_some(codes)
}

/// A transcript.json whose speakers named by a participant code in `codes` have the code used here.
fn rename_speakers(bytes: Vec<u8>, codes: &HashMap<String, String>) -> Vec<u8> {
    let Ok(mut transcript) = serde_json::from_slice::<serde_json::Value>(&bytes) else { return bytes };
    let Some(speakers) = transcript.get_mut("speakers").and_then(|v| v.as_array_mut()) else { return bytes };
    for s in speakers {
        if let Some(to) = s.get("name").and_then(|v| v.as_str()).and_then(|name| codes.get(name.trim())) {
            s["name"] = to.clone().into();
        }
    }
    serde_json::to_vec_pretty(&transcript).unwrap_or(bytes)
}

/// An interview's extras.json with its own pseudonym rules and code references fitted to the study
/// here: placeholders follow `renumbering`, and codes merged by name point at the existing code id.
fn fit_extras(bytes: Vec<u8>, fit: &mut Fit) -> Vec<u8> {
    let Ok(mut extras) = serde_json::from_slice::<serde_json::Value>(&bytes) else { return bytes };
    let mut changed = false;
    if let Some(list) = extras.get_mut("anonymize").and_then(|v| v.as_array_mut()) {
        let rules: Vec<Pseudonym> = list.iter().filter_map(|r| serde_json::from_value(r.clone()).ok()).collect();
        let own = renumbering(&fit.here, &rules);
        for r in list.iter_mut() {
            let Some(replace) = r.get("replace").and_then(|v| v.as_str()) else { continue };
            let key = placeholder_key(replace);
            if let Some(to) = fit.study.get(&key).or_else(|| own.get(&key)) {
                r["replace"] = to.clone().into();
                changed = true;
            }
        }
        fit.here.extend(list.iter().filter_map(|r| serde_json::from_value::<Pseudonym>(r.clone()).ok()));
    }
    if !fit.codes.is_empty() {
        for field in ["codings", "proposals"] {
            if let Some(list) = extras.get_mut(field).and_then(|v| v.as_array_mut()) {
                for item in list.iter_mut() {
                    if let Some(to) = item.get("code").and_then(|v| v.as_str()).and_then(|id| fit.codes.get(id)) {
                        item["code"] = to.clone().into();
                        changed = true;
                    }
                }
            }
        }
        if let Some(rounds) = extras.get_mut("rounds").and_then(|v| v.as_array_mut()) {
            for round in rounds.iter_mut() {
                if let Some(created) = round.get_mut("createdCodes").and_then(|v| v.as_array_mut()) {
                    for entry in created.iter_mut() {
                        if let Some(to) = entry.as_str().and_then(|id| fit.codes.get(id)) {
                            *entry = to.clone().into();
                            changed = true;
                        }
                    }
                }
            }
        }
    }
    if !changed {
        return bytes;
    }
    serde_json::to_vec_pretty(&extras).unwrap_or(bytes)
}

/// Loose code-name key for avoiding duplicate names under the same parent when merging a colleague's
/// codebook: lowercase, punctuation collapsed to single spaces. A plus or minus at the end and a sign
/// in front stay ("Vertrouwen +" is not "Vertrouwen -"), as in `normalizeName` (src/lib/coding.ts).
fn code_name_key(name: &str) -> String {
    let words = code_words(name);
    if words.is_empty() {
        return words;
    }
    let around = |c: char| c.is_alphanumeric();
    let front: String = name.split(around).next().unwrap_or("").chars().filter(|c| "+<>≤≥=±".contains(*c)).collect();
    let end: String = name.rsplit(around).next().unwrap_or("").chars().filter(|c| "+-−–±".contains(*c)).map(|c| if "−–".contains(c) { '-' } else { c }).collect();
    [front, words, end].into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" ")
}

fn code_words(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    let mut sep = false;
    for ch in name.chars() {
        if ch.is_alphanumeric() {
            if sep && !out.is_empty() {
                out.push(' ');
            }
            for lc in ch.to_lowercase() {
                out.push(lc);
            }
            sep = false;
        } else {
            sep = true;
        }
    }
    out
}

/// Add to `here` what an interview from `theirs` (the same study elsewhere) needs: its
/// participants, and pseudonym rules, tags, terms, attributes and codes not known here yet.
/// Nothing that is already here is changed; a numbered pseudonym that stands for someone else here
/// is renumbered (see `renumbering`), a participant whose code is someone else's here gets the next
/// free code, and codes with the same name & parent reuse the existing id so the "one name per
/// place" invariant holds.
fn merge_study(here: &mut Study, theirs: &Study) -> Merged {
    let mut participants = HashMap::new();
    for p in &theirs.participants {
        let code = match here.participant(&p.id) {
            Some(known) => known.code.clone(),
            None => {
                let mut new = p.clone();
                if !new.code.trim().is_empty() && here.participants.iter().any(|x| same_term(&x.code, &new.code)) {
                    new.code = here.next_code();
                }
                here.participants.push(new.clone());
                new.code
            }
        };
        if code != p.code && !p.code.trim().is_empty() && !code.trim().is_empty() {
            participants.insert(p.id.clone(), (p.code.trim().to_string(), code));
        }
    }
    let renumbered = renumbering(&here.pseudonyms, &theirs.pseudonyms);
    for r in &theirs.pseudonyms {
        if !here.pseudonyms.iter().any(|x| same_term(&x.find, &r.find)) {
            let mut r = r.clone();
            if let Some(to) = renumbered.get(&placeholder_key(&r.replace)) {
                r.replace.clone_from(to);
            }
            here.pseudonyms.push(r);
        }
    }
    for t in &theirs.tags {
        here.learn_tag(t);
    }
    let add = |list: &mut Vec<String>, from: &[String]| {
        for x in from {
            if !list.iter().any(|y| y.eq_ignore_ascii_case(x)) {
                list.push(x.clone());
            }
        }
    };
    add(&mut here.keep_terms, &theirs.keep_terms);
    add(&mut here.attributes, &theirs.attributes);
    add(&mut here.glossary, &theirs.glossary);
    add(&mut here.custom_tags, &theirs.custom_tags);
    // Merge codes added by the colleague (main codes first so subcode parents resolve cleanly).
    let before_codes = here.codes.clone();
    let mut remapped_codes: HashMap<String, String> = HashMap::new();
    for c in theirs.codes.iter().filter(|c| c.parent.is_empty()) {
        let key = code_name_key(&c.name);
        if c.id.is_empty() || key.is_empty() || here.codes.iter().any(|x| x.id == c.id) {
            continue;
        }
        if let Some(same) = here.codes.iter().find(|x| x.parent.is_empty() && code_name_key(&x.name) == key) {
            remapped_codes.insert(c.id.clone(), same.id.clone());
            continue;
        }
        if here.codes.len() < MAX_CODES {
            here.codes.push(c.clone());
        }
    }
    for c in theirs.codes.iter().filter(|c| !c.parent.is_empty()) {
        let key = code_name_key(&c.name);
        if c.id.is_empty() || key.is_empty() || here.codes.iter().any(|x| x.id == c.id) {
            continue;
        }
        let mut copy = c.clone();
        if let Some(mapped_parent) = remapped_codes.get(&copy.parent) {
            copy.parent.clone_from(mapped_parent);
        }
        if !here.codes.iter().any(|x| x.id == copy.parent && x.parent.is_empty()) {
            copy.parent.clear();
        }
        if let Some(same) = here.codes.iter().find(|x| x.parent == copy.parent && code_name_key(&x.name) == key) {
            remapped_codes.insert(c.id.clone(), same.id.clone());
            continue;
        }
        if here.codes.len() < MAX_CODES {
            here.codes.push(copy);
        }
    }
    let now = now_ms();
    stamp_codes(&before_codes, &mut here.codes, now);
    log_codebook(&mut here.codebook_log, codebook_changes(&before_codes, &here.codes, now));
    Merged { pseudonyms: renumbered, codes: remapped_codes, participants }
}

/// What of the colleague's study is called differently here (see `Fit`).
struct Merged {
    pseudonyms: HashMap<String, String>,
    codes: HashMap<String, String>,
    participants: HashMap<String, (String, String)>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::asr::Language;
    use crate::study::CodebookEvent;
    use std::path::PathBuf;

    static LOCK: Mutex<()> = Mutex::new(());

    struct Place {
        root: PathBuf,
        store: Store,
        studies: StudyStore,
    }

    fn place() -> Place {
        let root = std::env::temp_dir().join(format!("pt-share-{}", uuid::Uuid::new_v4()));
        Place { store: Store::new(root.join("projects")).unwrap(), studies: StudyStore::new(root.join("studies")).unwrap(), root }
    }

    fn interview(at: &Place, name: &str, study: Option<&Study>) -> Project {
        let mut p = at.store.create(name, Language::Nl).unwrap();
        p.status = Status::Ready;
        p.study_id = study.map(|s| s.id.clone());
        if let Some(s) = study {
            p.participant_ids = vec![s.participants[0].id.clone()];
        }
        at.store.save(&mut p).unwrap();
        let dir = at.store.dir(&p.id).unwrap();
        fs::write(dir.join(files::TRANSCRIPT), br#"{"words":[]}"#).unwrap();
        fs::write(dir.join(PLAYBACK_FILE), vec![7u8; 4096]).unwrap();
        fs::write(dir.join(files::pcm(0, false)), b"cache").unwrap();
        p
    }

    #[test]
    fn a_study_goes_across_and_comes_back_as_a_copy() {
        let (a, b) = (place(), place());
        let mut study = a.studies.create("Werkdruk", Language::Nl).unwrap();
        study.add_participant();
        study.add_participant();
        study.pseudonyms.push(Pseudonym { find: "Jan".into(), replace: "[collega]".into() });
        study.voice_recognition = true;
        a.studies.save(&mut study).unwrap();
        let one = interview(&a, "Interview 1", Some(&study));
        let mut waiting = a.store.create("Not transcribed", Language::Nl).unwrap();
        waiting.study_id = Some(study.id.clone());
        a.store.save(&mut waiting).unwrap();

        let zip = a.root.join("out/Werkdruk.zip");
        let n = export(&a.store, Kind::Study, Some(&study), &[one.clone(), waiting], &zip).unwrap();
        assert_eq!(n, 1, "only transcribed interviews are exported");
        assert!(!a.root.join("out/Werkdruk.zip.part").exists());

        let got = import(&b.store, &b.studies, &zip, " (copy)", &LOCK).unwrap();
        assert!(got.new_study);
        assert_eq!(got.study_id.as_deref(), Some(study.id.as_str()), "a new study keeps its id");
        let there = b.studies.load(&study.id).unwrap();
        assert_eq!(there.participants.len(), 2);
        assert_eq!(there.pseudonyms.len(), 1);
        assert!(!there.voice_recognition, "voice recognition is the recipient's own choice");
        let list = b.store.list();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].id, one.id);
        assert_eq!(list[0].participant_ids, one.participant_ids);
        let dir = b.store.dir(&one.id).unwrap();
        assert_eq!(fs::read(dir.join(PLAYBACK_FILE)).unwrap().len(), 4096);
        assert!(dir.join(files::TRANSCRIPT).is_file());
        assert!(!dir.join(files::pcm(0, false)).exists(), "audio caches stay behind");

        // Back to the first computer: both already exist there, so they arrive as copies.
        let back = b.root.join("Werkdruk terug.zip");
        export(&b.store, Kind::Study, Some(&there), &list, &back).unwrap();
        let got = import(&a.store, &a.studies, &back, " (copy)", &LOCK).unwrap();
        let copy = a.studies.load(got.study_id.as_deref().unwrap()).unwrap();
        assert_ne!(copy.id, study.id);
        assert_eq!(copy.name, "Werkdruk (copy)");
        let copied: Vec<Project> = a.store.list().into_iter().filter(|p| p.study_id.as_deref() == Some(copy.id.as_str())).collect();
        assert_eq!(copied.len(), 1);
        assert_ne!(copied[0].id, one.id);
        assert_eq!(copied[0].name, "Interview 1 (copy)");
        // The copy has participants of its own (same codes), and its interview points to them.
        let codes = |s: &Study| s.participants.iter().map(|x| x.code.clone()).collect::<Vec<_>>();
        assert_eq!(codes(&copy), codes(&study));
        assert!(copy.participants.iter().all(|x| study.participants.iter().all(|y| y.id != x.id)));
        assert_eq!(copied[0].participant_ids, vec![copy.participants[0].id.clone()]);

        let _ = fs::remove_dir_all(&a.root);
        let _ = fs::remove_dir_all(&b.root);
    }

    /// One interview took the study's codebook log along, which names the study's other interviews.
    #[test]
    fn one_interview_does_not_take_the_names_of_the_others() {
        let a = place();
        let mut study = a.studies.create("Werkdruk", Language::Nl).unwrap();
        study.add_participant();
        study.codebook_log.push(CodebookEvent { kind: "checked".into(), names: vec!["Stress".into(), "Interview Piet Kuipers".into()], ..Default::default() });
        a.studies.save(&mut study).unwrap();
        let one = interview(&a, "Interview 1", Some(&study));
        let log = |kind: Kind| {
            let zip = a.root.join("uit.zip");
            export(&a.store, kind, Some(&study), std::slice::from_ref(&one), &zip).unwrap();
            read_manifest(&zip).unwrap().study.unwrap().codebook_log
        };
        assert!(log(Kind::Interviews).is_empty());
        assert_eq!(log(Kind::Study), study.codebook_log);
        let _ = fs::remove_dir_all(&a.root);
    }

    /// A damaged archive (here: the second interview's audio) used to leave the study and the
    /// first interview behind, so trying again made "(copy)" duplicates.
    #[test]
    fn a_failed_import_leaves_nothing_behind() {
        let (a, b) = (place(), place());
        let mut study = a.studies.create("Werkdruk", Language::Nl).unwrap();
        study.add_participant();
        a.studies.save(&mut study).unwrap();
        let one = interview(&a, "Interview 1", Some(&study));
        let two = interview(&a, "Interview 2", Some(&study));
        fs::write(a.store.dir(&two.id).unwrap().join(PLAYBACK_FILE), vec![9u8; 4096]).unwrap();
        let zip = a.root.join("Werkdruk.zip");
        export(&a.store, Kind::Study, Some(&study), &[one.clone(), two.clone()], &zip).unwrap();

        // The audio is stored uncompressed: change one byte of the second interview's.
        let mut bytes = fs::read(&zip).unwrap();
        let at = bytes.windows(64).position(|w| w.iter().all(|&x| x == 9)).unwrap();
        bytes[at + 100] = 8;
        let damaged = a.root.join("damaged.zip");
        fs::write(&damaged, bytes).unwrap();

        assert!(import(&b.store, &b.studies, &damaged, " (copy)", &LOCK).is_err());
        assert!(b.store.list().is_empty());
        assert_eq!(fs::read_dir(b.store.root()).unwrap().count(), 0, "no unfinished folders");
        assert!(b.studies.list().is_empty());

        // Trying again with a good file: no copies.
        let got = import(&b.store, &b.studies, &zip, " (copy)", &LOCK).unwrap();
        assert_eq!(got.study_id.as_deref(), Some(study.id.as_str()));
        assert_eq!(b.studies.load(&study.id).unwrap().name, "Werkdruk");
        let mut names: Vec<String> = b.store.list().into_iter().map(|p| p.name).collect();
        names.sort();
        assert_eq!(names, ["Interview 1", "Interview 2"]);

        // Interviews joining a study that is already here: the study is kept, the interview goes.
        let later = interview(&a, "Interview 3", Some(&study));
        fs::write(a.store.dir(&later.id).unwrap().join(PLAYBACK_FILE), vec![9u8; 4096]).unwrap();
        let single = a.root.join("Interview 3.zip");
        export(&a.store, Kind::Interviews, Some(&study), &[later], &single).unwrap();
        let mut bytes = fs::read(&single).unwrap();
        let at = bytes.windows(64).position(|w| w.iter().all(|&x| x == 9)).unwrap();
        bytes[at + 100] = 8;
        fs::write(&single, bytes).unwrap();
        assert!(import(&b.store, &b.studies, &single, " (copy)", &LOCK).is_err());
        assert_eq!(b.store.list().len(), 2);
        assert!(b.studies.load(&study.id).is_ok());

        let _ = fs::remove_dir_all(&a.root);
        let _ = fs::remove_dir_all(&b.root);
    }

    /// The unfinished archive holds every interview's audio: it must not stay in the user's folder
    /// when it cannot be given its name.
    #[test]
    fn a_failed_export_leaves_no_part_file() {
        let a = place();
        let mut study = a.studies.create("Werkdruk", Language::Nl).unwrap();
        study.add_participant();
        a.studies.save(&mut study).unwrap();
        let one = interview(&a, "Interview 1", Some(&study));
        // A folder by the name of the archive: the final rename fails.
        let dest = a.root.join("out/Werkdruk.zip");
        fs::create_dir_all(&dest).unwrap();
        assert!(export(&a.store, Kind::Study, Some(&study), &[one], &dest).is_err());
        assert!(!a.root.join("out/Werkdruk.zip.part").exists());
        let _ = fs::remove_dir_all(&a.root);
    }

    #[test]
    fn a_single_interview_joins_its_study() {
        let (a, b) = (place(), place());
        let mut study = a.studies.create("Werkdruk", Language::Nl).unwrap();
        study.add_participant();
        study.add_participant();
        a.studies.save(&mut study).unwrap();
        // The other computer has the study, without the second participant and with a rule of its own.
        let mut theirs = study.clone();
        theirs.participants.truncate(0);
        theirs.pseudonyms.push(Pseudonym { find: "Piet".into(), replace: "[P]".into() });
        b.studies.save(&mut theirs).unwrap();

        let mut p = interview(&a, "R02", Some(&study));
        p.participant_ids = vec![study.participants[1].id.clone()];
        a.store.save(&mut p).unwrap();
        let zip = a.root.join("R02.zip");
        export(&a.store, Kind::Interviews, Some(&study), &[p.clone()], &zip).unwrap();
        let m = read_manifest(&zip).unwrap();
        assert_eq!(m.study.as_ref().unwrap().participants.len(), 1, "only the participant it refers to");

        let got = import(&b.store, &b.studies, &zip, " (copy)", &LOCK).unwrap();
        assert!(!got.new_study);
        assert_eq!(got.study_id.as_deref(), Some(study.id.as_str()));
        let merged = b.studies.load(&study.id).unwrap();
        assert_eq!(merged.participants.len(), 1);
        assert_eq!(merged.participants[0].id, study.participants[1].id);
        assert_eq!(merged.pseudonyms.len(), 1, "rules already there are kept");
        assert_eq!(b.store.load(&p.id).unwrap().participant_ids, p.participant_ids);

        let _ = fs::remove_dir_all(&a.root);
        let _ = fs::remove_dir_all(&b.root);
    }

    /// Here Petra is "[naam 3]"; the colleague's copy of the study gave that to Jan. Merging only
    /// by term made both "[naam 3]" in every export.
    #[test]
    fn a_pseudonym_taken_here_is_renumbered() {
        let (a, b) = (place(), place());
        let rule = |find: &str, replace: &str| Pseudonym { find: find.into(), replace: replace.into() };
        let mut study = a.studies.create("Werkdruk", Language::Nl).unwrap();
        study.add_participant();
        study.pseudonyms = vec![rule("Ans", "[naam 1]"), rule("Jan", "[naam 3]"), rule("Jantje", "[naam 3]"), rule("2 mei", "[datum]")];
        a.studies.save(&mut study).unwrap();
        let mut here = study.clone();
        here.pseudonyms = vec![rule("Ans", "[naam 1]"), rule("Lies", "[naam 2]"), rule("Petra", "[naam 3]"), rule("3 juni", "[datum]")];
        b.studies.save(&mut here).unwrap();

        let p = interview(&a, "R04", Some(&study));
        // The interview's own rules: Jan as in the study, and Kees, numbered in the colleague's interview only.
        let extras = serde_json::json!({ "anonymize": [{ "find": "Jan", "replace": "[naam 3]" }, { "find": "Kees", "replace": "[naam 2]" }], "customTags": ["x"] });
        fs::write(a.store.dir(&p.id).unwrap().join(files::EXTRAS), serde_json::to_vec(&extras).unwrap()).unwrap();
        let zip = a.root.join("R04.zip");
        export(&a.store, Kind::Interviews, Some(&study), &[p.clone()], &zip).unwrap();
        import(&b.store, &b.studies, &zip, " (copy)", &LOCK).unwrap();

        let merged = b.studies.load(&study.id).unwrap();
        let get = |find: &str| merged.pseudonyms.iter().find(|r| r.find == find).map(|r| r.replace.clone()).unwrap();
        assert_eq!(get("Petra"), "[naam 3]", "rules already here are kept");
        assert_eq!(get("Lies"), "[naam 2]");
        assert_eq!(get("Jan"), "[naam 4]", "the next free number");
        assert_eq!(get("Jantje"), "[naam 4]", "spelling variants stay one person");
        assert_eq!(get("2 mei"), "[datum]", "unnumbered placeholders are shared on purpose");
        assert_eq!(merged.pseudonyms.len(), 7);

        let got: serde_json::Value = serde_json::from_slice(&fs::read(b.store.dir(&p.id).unwrap().join(files::EXTRAS)).unwrap()).unwrap();
        assert_eq!(got["anonymize"][0], serde_json::json!({ "find": "Jan", "replace": "[naam 4]" }), "the interview's own rule follows the study's");
        assert_eq!(got["anonymize"][1]["replace"], "[naam 5]", "Lies is [naam 2] here");
        assert_eq!(got["customTags"], serde_json::json!(["x"]), "the rest of the extras is kept");

        // The same interview again: nothing is added twice, and the numbers hold.
        import(&b.store, &b.studies, &zip, " (copy)", &LOCK).unwrap();
        assert_eq!(b.studies.load(&study.id).unwrap().pseudonyms, merged.pseudonyms);

        let _ = fs::remove_dir_all(&a.root);
        let _ = fs::remove_dir_all(&b.root);
    }

    #[test]
    fn share_merges_codes_strips_paths_and_resets_untrusted_flags() {
        use crate::project::Source;
        use crate::stereo::{StereoKind, StereoVerdict};
        use crate::study::Code;

        let (a, b) = (place(), place());
        let mut study = a.studies.create("Studie", Language::Nl).unwrap();
        study.add_participant();
        study.codes.push(Code { id: "m1".into(), name: "Emoties".into(), ..Default::default() });
        study.codes.push(Code { id: "s1".into(), name: "Boosheid".into(), parent: "m1".into(), ..Default::default() });
        a.studies.save(&mut study).unwrap();

        // Recipient already has the study without the new codes.
        let mut existing = study.clone();
        existing.codes.clear();
        b.studies.save(&mut existing).unwrap();

        let mut p = interview(&a, "R01", Some(&study));
        p.sources = vec![Some(Source {
            original_path: "/Users/secret/PatientRealName/rec.m4a".into(),
            file_name: "rec.m4a".into(),
            duration: 60.0,
            channels: 1,
            gain: 1.0,
            preview_gain: 1.0,
            stereo: StereoVerdict {
                kind: StereoKind::Mono,
                confidence: 1.0,
                correlation: 1.0,
                level_diff_db: 0.0,
                left_dominant: 0.0,
                right_dominant: 0.0,
                clipped_left: 0.0,
                clipped_right: 0.0,
                mono_channel: crate::ffmpeg::Channel::Mix,
            },
            trim_start: 0.0,
            trim_end: 60.0,
            modified_ms: None,
        })];
        a.store.save(&mut p).unwrap();

        let zip_path = a.root.join("R01.zip");
        export(&a.store, Kind::Interviews, Some(&study), &[p.clone()], &zip_path).unwrap();

        // Export must not contain the sender's local filesystem path.
        let mut archive = open(&zip_path).unwrap();
        let exported_proj: Project = serde_json::from_slice(&read_limited(archive.by_name("interviews/1/project.json").unwrap(), MAX_JSON).unwrap()).unwrap();
        assert_eq!(exported_proj.sources[0].as_ref().unwrap().original_path, "");

        // Single-interview import merges the colleague's codes (main + subcode) into the existing study.
        import(&b.store, &b.studies, &zip_path, " (copy)", &LOCK).unwrap();
        let merged = b.studies.load(&study.id).unwrap();
        assert_eq!(merged.codes.len(), 2);
        assert_eq!(merged.codes[1].parent, "m1");

        // Untrusted archive with voice_recognition = true, batch = true, original_path, and duplicate folders.
        let hostile = a.root.join("hostile.zip");
        {
            let mut z = ZipWriter::new(File::create(&hostile).unwrap());
            let opts = SimpleFileOptions::default();
            let mut hs = study.clone();
            hs.id = "new-study-id".into();
            hs.voice_recognition = true;
            let hm = Manifest {
                format: FORMAT,
                app_version: "0.1.4".into(),
                exported_at: 1,
                kind: Kind::Study,
                study: Some(hs),
                interviews: vec!["interviews/1".into(), "interviews/1".into()],
            };
            z.start_file(MANIFEST, opts).unwrap();
            z.write_all(&serde_json::to_vec(&hm).unwrap()).unwrap();
            let mut hp = p.clone();
            hp.id = "new-project-id".into();
            hp.batch = true;
            z.start_file("interviews/1/project.json", opts).unwrap();
            z.write_all(&serde_json::to_vec(&hp).unwrap()).unwrap();
            z.start_file("interviews/1/transcript.json", opts).unwrap();
            z.write_all(br#"{"words":[]}"#).unwrap();
            z.finish().unwrap();
        }
        let got = import(&b.store, &b.studies, &hostile, " (copy)", &LOCK).unwrap();
        assert_eq!(got.interviews, 1, "duplicate manifest folders are deduplicated");
        assert!(!b.studies.load("new-study-id").unwrap().voice_recognition);
        let imported_p = b.store.load("new-project-id").unwrap();
        assert!(!imported_p.batch);
        assert_eq!(imported_p.sources[0].as_ref().unwrap().original_path, "");

        let _ = fs::remove_dir_all(&a.root);
        let _ = fs::remove_dir_all(&b.root);
    }

    /// After linking, manual.json used to keep the typed text as it was then. A passage deleted
    /// or a name replaced afterwards still went along in a shared interview.
    #[test]
    fn a_linked_text_stays_home() {
        let (a, b) = (place(), place());
        let linked = interview(&a, "Linked", None);
        let waiting = interview(&a, "Waiting", None);
        let old = br#"{"transcript":{"words":["Petra","withdrawn"]},"pending":false}"#;
        fs::write(a.store.dir(&linked.id).unwrap().join(MANUAL), old).unwrap();
        fs::write(a.store.dir(&waiting.id).unwrap().join(MANUAL), br#"{"transcript":{"words":["typed"]},"pending":true}"#).unwrap();
        let zip = a.root.join("two.zip");
        export(&a.store, Kind::Interviews, None, &[linked.clone(), waiting.clone()], &zip).unwrap();
        let mut archive = open(&zip).unwrap();
        assert!(archive.by_name(&format!("interviews/1/{MANUAL}")).is_err(), "a linked text is not shared");
        let bytes = read_limited(archive.by_name(&format!("interviews/2/{MANUAL}")).unwrap(), MAX_JSON).unwrap();
        assert!(String::from_utf8(bytes).unwrap().contains("typed"));

        // An archive from an older version that has one: it is not unpacked.
        let older = a.root.join("older.zip");
        {
            let mut z = ZipWriter::new(File::create(&older).unwrap());
            let opts = SimpleFileOptions::default();
            let hm = Manifest { format: FORMAT, app_version: "0.9.0".into(), exported_at: 1, kind: Kind::Interviews, study: None, interviews: vec!["interviews/1".into()] };
            z.start_file(MANIFEST, opts).unwrap();
            z.write_all(&serde_json::to_vec(&hm).unwrap()).unwrap();
            z.start_file("interviews/1/project.json", opts).unwrap();
            z.write_all(&serde_json::to_vec(&linked).unwrap()).unwrap();
            z.start_file("interviews/1/transcript.json", opts).unwrap();
            z.write_all(br#"{"words":[]}"#).unwrap();
            z.start_file(format!("interviews/1/{MANUAL}"), opts).unwrap();
            z.write_all(old).unwrap();
            z.finish().unwrap();
        }
        import(&b.store, &b.studies, &older, " (copy)", &LOCK).unwrap();
        let dir = b.store.dir(&linked.id).unwrap();
        assert!(dir.join(files::TRANSCRIPT).is_file());
        assert!(!dir.join(MANUAL).exists());

        let _ = fs::remove_dir_all(&a.root);
        let _ = fs::remove_dir_all(&b.root);
    }

    #[test]
    fn other_zip_files_are_refused() {
        let a = place();
        let path = a.root.join("other.zip");
        {
            let mut zip = ZipWriter::new(File::create(&path).unwrap());
            zip.start_file("hello.txt", SimpleFileOptions::default()).unwrap();
            zip.write_all(b"hi").unwrap();
            zip.finish().unwrap();
        }
        let e = import(&a.store, &a.studies, &path, "", &LOCK).unwrap_err();
        assert!(format!("{e:#}").contains("not exported by Polarity Transcribe"));
        fs::write(a.root.join("plain.zip"), b"not a zip").unwrap();
        assert!(import(&a.store, &a.studies, &a.root.join("plain.zip"), "", &LOCK).is_err());
        assert!(a.store.list().is_empty());
        let _ = fs::remove_dir_all(&a.root);
    }

    /// The example study bundled with the app still imports with the current structures (if a
    /// change breaks this, rebuild it with `python -I demo/build_demo.py`).
    #[test]
    fn the_bundled_example_study_imports() {
        let zip = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../src-tauri/resources/demo/polarity-demo.zip");
        if !zip.is_file() {
            return;
        }
        let a = place();
        let got = import(&a.store, &a.studies, &zip, " (2)", &LOCK).unwrap();
        assert_eq!(got.study_id.as_deref(), Some("polarity-demo-study"));
        assert!(got.new_study);
        assert_eq!(got.interviews, 1);
        let study = a.studies.load("polarity-demo-study").unwrap();
        assert!(!study.codes.is_empty());
        let p = &a.store.list()[0];
        let dir = a.store.dir(&p.id).unwrap();
        assert!(dir.join(files::TRANSCRIPT).is_file() && dir.join(PLAYBACK_FILE).is_file());
        let _ = fs::remove_dir_all(&a.root);
    }

    /// A study file here that cannot be read (damaged, or held by another program for a moment)
    /// counted as "not here": the study in the ZIP was written over it, with one interview's
    /// participants and a colleague's older codebook.
    #[test]
    fn an_import_never_replaces_a_study_here_that_cannot_be_read() {
        let (a, b) = (place(), place());
        let mut study = a.studies.create("Werkdruk", Language::Nl).unwrap();
        study.add_participant();
        a.studies.save(&mut study).unwrap();
        let p = interview(&a, "R01", Some(&study));
        let here = b.studies.path(&study.id).unwrap();
        fs::write(&here, "{ my whole codebook").unwrap();

        let single = a.root.join("R01.zip");
        export(&a.store, Kind::Interviews, Some(&study), &[p.clone()], &single).unwrap();
        assert!(import(&b.store, &b.studies, &single, " (copy)", &LOCK).is_err());
        assert_eq!(fs::read_to_string(&here).unwrap(), "{ my whole codebook");
        assert!(b.store.list().is_empty());

        // A whole study arrives as a copy next to it, as when the study here can be read.
        let whole = a.root.join("Werkdruk.zip");
        export(&a.store, Kind::Study, Some(&study), &[p], &whole).unwrap();
        let got = import(&b.store, &b.studies, &whole, " (copy)", &LOCK).unwrap();
        assert_ne!(got.study_id.as_deref(), Some(study.id.as_str()));
        assert_eq!(fs::read_to_string(&here).unwrap(), "{ my whole codebook");

        let _ = fs::remove_dir_all(&a.root);
        let _ = fs::remove_dir_all(&b.root);
    }

    /// Two students each go on with their own copy of a study: both give their next participant
    /// the next code, R02. Joined, the study had two people called R02, and quotes, the matrix and
    /// the participants table could not tell them apart.
    #[test]
    fn a_participant_code_taken_here_is_renumbered() {
        let (a, b) = (place(), place());
        let mut study = a.studies.create("Werkdruk", Language::Nl).unwrap();
        study.add_participant();
        a.studies.save(&mut study).unwrap();
        let mut here = study.clone();
        let mine = here.add_participant();
        b.studies.save(&mut here).unwrap();
        let theirs = study.add_participant();
        a.studies.save(&mut study).unwrap();

        let mut p = interview(&a, "Interview R02", Some(&study));
        p.participant_ids = vec![theirs.clone()];
        a.store.save(&mut p).unwrap();
        let transcript = serde_json::json!({ "speakers": [{ "id": "S1", "name": "Interviewer" }, { "id": "S2", "name": "R02" }], "paragraphs": [] });
        fs::write(a.store.dir(&p.id).unwrap().join(files::TRANSCRIPT), transcript.to_string()).unwrap();
        let zip = a.root.join("R02.zip");
        export(&a.store, Kind::Interviews, Some(&study), &[p.clone()], &zip).unwrap();
        import(&b.store, &b.studies, &zip, " (copy)", &LOCK).unwrap();

        let joined = b.studies.load(&study.id).unwrap();
        let code = |id: &str| joined.participant(id).unwrap().code.clone();
        assert_eq!(joined.participants.len(), 3);
        assert_eq!(code(&mine), "R02", "a code already here stays");
        assert_eq!(code(&theirs), "R03");
        // The speaker is named by the code, so the transcript follows.
        let read = |id: &str| -> serde_json::Value { serde_json::from_slice(&fs::read(b.store.dir(id).unwrap().join(files::TRANSCRIPT)).unwrap()).unwrap() };
        assert_eq!(read(&p.id)["speakers"], serde_json::json!([{ "id": "S1", "name": "Interviewer" }, { "id": "S2", "name": "R03" }]));

        // The same interview again: the participant is here by now, and its copy says R03 too.
        import(&b.store, &b.studies, &zip, " (copy)", &LOCK).unwrap();
        assert_eq!(b.studies.load(&study.id).unwrap().participants, joined.participants);
        let copy = b.store.list().into_iter().find(|x| x.id != p.id).unwrap();
        assert_eq!(read(&copy.id)["speakers"][1]["name"], "R03");

        let _ = fs::remove_dir_all(&a.root);
        let _ = fs::remove_dir_all(&b.root);
    }

    #[test]
    fn opposite_code_names_are_not_one_name() {
        assert_ne!(code_name_key("Vertrouwen +"), code_name_key("Vertrouwen -"));
        assert_ne!(code_name_key("<18 jaar"), code_name_key(">18 jaar"));
        assert_eq!(code_name_key("Vertrouwen –"), code_name_key(" vertrouwen (-) "));
        assert_eq!(code_name_key("Werk/privé"), code_name_key("werk - privé"));
        assert_eq!(code_name_key("+"), "");
    }

    #[test]
    fn merging_colleague_interview_deduplicates_codes_by_name_and_remaps_codings() {
        use crate::study::Code;
        let (a, b) = (place(), place());
        let mut s_a = a.studies.create("Werkdruk", Language::Nl).unwrap();
        s_a.add_participant();
        s_a.codes.push(Code { id: "c-main-a".into(), name: "Werkdruk".into(), ..Default::default() });
        s_a.codes.push(Code { id: "c-sub-a".into(), name: "Tijdgebrek".into(), parent: "c-main-a".into(), ..Default::default() });
        a.studies.save(&mut s_a).unwrap();

        // Colleague has the same study id, same code names under different UUIDs, plus one genuinely new subcode.
        let mut s_b = s_a.clone();
        s_b.codes = vec![
            Code { id: "c-main-b".into(), name: "werkdruk".into(), ..Default::default() },
            Code { id: "c-sub-b".into(), name: "Tijdgebrek".into(), parent: "c-main-b".into(), ..Default::default() },
            Code { id: "c-extra-b".into(), name: "Steun".into(), parent: "c-main-b".into(), ..Default::default() },
        ];
        b.studies.save(&mut s_b).unwrap();
        let iv_b = interview(&b, "Interview 2", Some(&s_b));
        let extras = serde_json::json!({
            "codings": [
                { "id": "x1", "code": "c-sub-b", "s": 1.0, "e": 4.0, "speaker": "S1", "memo": "", "createdAt": 1 },
                { "id": "x2", "code": "c-extra-b", "s": 5.0, "e": 8.0, "speaker": "S1", "memo": "", "createdAt": 2 }
            ],
            "proposals": [
                { "id": "p1", "round": "r1", "n": 1, "code": "c-main-b", "reason": "ok", "s": 1.0, "e": 2.0, "speaker": "S1" }
            ],
            "rounds": [
                { "id": "r1", "createdAt": 1, "fragments": [], "parts": [], "speakers": [], "createdCodes": ["c-sub-b", "c-extra-b"] }
            ]
        });
        fs::write(b.store.dir(&iv_b.id).unwrap().join(files::EXTRAS), serde_json::to_vec(&extras).unwrap()).unwrap();

        let zip = b.root.join("iv2.zip");
        export(&b.store, Kind::Interviews, Some(&s_b), &[iv_b.clone()], &zip).unwrap();
        import(&a.store, &a.studies, &zip, " (copy)", &LOCK).unwrap();

        let merged = a.studies.load(&s_a.id).unwrap();
        // No duplicate main code or duplicate "Tijdgebrek" subcode; only "Steun" was added under "c-main-a".
        assert_eq!(merged.codes.len(), 3);
        let steun = merged.codes.iter().find(|c| c.id == "c-extra-b").unwrap();
        assert_eq!(steun.parent, "c-main-a");
        assert!(steun.created_at > 0);
        assert!(merged.codebook_log.iter().any(|e| e.kind == "added" && e.names.iter().any(|n| n.contains("Steun"))));

        // Imported interview's codings, proposals and round createdCodes were remapped to A's existing ids.
        let imported_extras: serde_json::Value =
            serde_json::from_slice(&fs::read(a.store.dir(&iv_b.id).unwrap().join(files::EXTRAS)).unwrap()).unwrap();
        assert_eq!(imported_extras["codings"][0]["code"], "c-sub-a");
        assert_eq!(imported_extras["codings"][1]["code"], "c-extra-b");
        assert_eq!(imported_extras["proposals"][0]["code"], "c-main-a");
        assert_eq!(imported_extras["rounds"][0]["createdCodes"][0], "c-sub-a");

        let _ = fs::remove_dir_all(&a.root);
        let _ = fs::remove_dir_all(&b.root);
    }
}
