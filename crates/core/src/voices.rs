//! Recognising a known voice in the interviews of a study ("voiceprints"). Proof of concept.
//!
//! A print is one person's average speaker embedding in one interview: the 256 numbers the
//! WeSpeaker model gives for telling voices apart within a recording (see [`crate::diarize`]),
//! averaged over the stretches where that person talks alone. Prints are only made and kept for
//! a study where the researcher switched voice recognition on, and only of the interviewer.
//! They are kept in `voices/<study id>.json`, apart from the study file, so sharing a study
//! never takes them along.
//!
//! Measured in December 2026 on eight recordings (docs/DEVLOG.md): the same person in different
//! recordings scored 0.61 to 0.90, other people at most 0.36. Short stretches are less certain,
//! hence the amounts of speech required below.

use crate::asr::TagLanguage;
use crate::diarize::Embedder;
use crate::fsutil::{now_ms, read_json, write_json};
use crate::pipeline::{JobReport, Method, SourceReader, REPORT_FILE};
use crate::project::{files, Layout, Project};
use crate::transcript::{default_speaker_name, Item, Transcript};
use anyhow::{bail, Context, Result};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

const RATE: f64 = 16_000.0;
/// Embedding window and hop, as in diarize.rs.
const WINDOW_SEC: f64 = 1.5;
const HOP_SEC: f64 = 0.75;
const WINDOW: usize = 24_000;
/// Words closer together than this belong to one stretch of speech.
const JOIN_GAP: f64 = 0.5;
/// A window may overlap someone else's speech by this much.
const MAX_OVERLAP: f64 = 0.2;
/// At most this many windows per speaker (three minutes of speech), spread over the interview.
const MAX_WINDOWS: usize = 240;
/// Fewer windows than this (six seconds) give no print at all.
const MIN_WINDOWS: usize = 8;
/// Share of a speaker's windows kept for the print: the ones least like the rest (another voice,
/// laughter, noise) are left out.
const KEEP: f32 = 0.85;

/// Name a speaker without asking: the score, the amount of speech and the lead over the other
/// speakers must all be clear.
pub const AUTO_SCORE: f32 = 0.60;
pub const AUTO_SECONDS: f32 = 30.0;
pub const AUTO_MARGIN: f32 = 0.15;
/// From here the speaker is suggested and the researcher confirms.
pub const ASK_SCORE: f32 = 0.45;
/// A print is learned only from enough clean speech whose two halves sound alike. Halves of one
/// voice scored 0.87 to 0.98 in the measurement; a mix of two voices 0.67 to 0.79.
pub const LEARN_SECONDS: f32 = 20.0;
pub const LEARN_CONSISTENCY: f32 = 0.80;
/// Prints kept per person (the newest).
const MAX_PRINTS: usize = 30;

/// The person whose prints are kept. Only the interviewer for now.
pub const INTERVIEWER: &str = "interviewer";

/// The speaker model prints are made with. Prints of another model cannot be compared.
pub fn model_id() -> &'static str {
    crate::models::VOICE_MODEL.file
}

fn dot(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}

/// Mean of unit vectors, scaled to unit length.
fn mean_unit<'a>(vs: impl Iterator<Item = &'a Vec<f32>>) -> Vec<f32> {
    let mut sum: Vec<f32> = Vec::new();
    for v in vs {
        if sum.is_empty() {
            sum = vec![0.0; v.len()];
        }
        for (s, x) in sum.iter_mut().zip(v) {
            *s += x;
        }
    }
    let norm = sum.iter().map(|x| x * x).sum::<f32>().sqrt().max(1e-9);
    sum.iter_mut().for_each(|x| *x /= norm);
    sum
}

fn round3(x: f32) -> f32 {
    (x * 1000.0).round() / 1000.0
}

// ------------------------------------------------------------------ prints of an interview

/// One speaker's voice in one interview.
#[derive(Debug, Clone, PartialEq)]
pub struct SpeakerPrint {
    /// Speaker id in the transcript ("S1").
    pub speaker: String,
    /// Unit-length average embedding.
    pub vector: Vec<f32>,
    /// Seconds of clean speech it was made from (windows times the hop).
    pub seconds: f32,
    /// How alike the prints of the first and second half of that speech are (1 = identical).
    pub consistency: f32,
}

/// A stretch of speech on the transcript timeline.
struct Stretch<'a> {
    speaker: &'a str,
    start: f64,
    end: f64,
    /// A short listening sound inside someone else's turn.
    inline: bool,
}

/// Stretches of speech from the word times: words less than [`JOIN_GAP`] apart are one stretch.
fn stretches(t: &Transcript) -> Vec<Stretch<'_>> {
    let mut out = Vec::new();
    for p in &t.paragraphs {
        let mut current: Option<(f64, f64)> = None;
        for item in &p.items {
            match item {
                Item::Word { s, e, .. } if e > s => {
                    current = match current {
                        Some((a, b)) if *s - b < JOIN_GAP => Some((a, b.max(*e))),
                        Some((a, b)) => {
                            out.push(Stretch { speaker: &p.speaker, start: a, end: b, inline: false });
                            Some((*s, *e))
                        }
                        None => Some((*s, *e)),
                    };
                }
                Item::Backchannel { sp, s, e, .. } => out.push(Stretch { speaker: sp, start: *s, end: *e, inline: true }),
                _ => {}
            }
        }
        if let Some((start, end)) = current {
            out.push(Stretch { speaker: &p.speaker, start, end, inline: false });
        }
    }
    out
}

/// Start times of windows that lie inside `speaker`'s own stretches and overlap other speech by
/// at most [`MAX_OVERLAP`]; spread evenly over the interview when there are many.
fn window_starts(all: &[Stretch<'_>], speaker: &str) -> Vec<f64> {
    let mut others: Vec<(f64, f64)> = all.iter().filter(|s| s.inline || s.speaker != speaker).map(|s| (s.start, s.end)).collect();
    others.sort_by(|a, b| a.0.total_cmp(&b.0));
    let longest = others.iter().map(|o| o.1 - o.0).fold(0.0, f64::max);
    let mut own: Vec<(f64, f64)> = all.iter().filter(|s| !s.inline && s.speaker == speaker).map(|s| (s.start, s.end)).collect();
    own.sort_by(|a, b| a.0.total_cmp(&b.0));

    let mut starts = Vec::new();
    for (a, b) in own {
        if b - a < WINDOW_SEC {
            continue;
        }
        let mut positions = Vec::new();
        let mut t = a;
        while t + WINDOW_SEC <= b + 1e-9 {
            positions.push(t);
            t += HOP_SEC;
        }
        if positions.last().is_some_and(|&p| p + WINDOW_SEC < b - 0.2) {
            positions.push(b - WINDOW_SEC);
        }
        for s in positions {
            let e = s + WINDOW_SEC;
            let first = others.partition_point(|o| o.0 < s - longest);
            let overlap: f64 = others[first..].iter().take_while(|o| o.0 < e).filter(|o| o.1 > s).map(|o| o.1.min(e) - o.0.max(s)).sum();
            if overlap <= MAX_OVERLAP {
                starts.push(s);
            }
        }
    }
    if starts.len() > MAX_WINDOWS {
        let step = starts.len() as f64 / MAX_WINDOWS as f64;
        starts = (0..MAX_WINDOWS).map(|i| starts[(i as f64 * step) as usize]).collect();
    }
    starts
}

/// Where a speaker's voice is read: a source channel, and how transcript time maps onto that
/// source's own clock (`a + b * t` seconds).
struct Listener {
    reader: SourceReader,
    a: f64,
    b: f64,
}

impl Listener {
    fn read(&self, t: f64) -> Result<Vec<f32>> {
        self.reader.read(((self.a + self.b * t) * RATE).round() as i64, WINDOW)
    }
}

/// With a microphone per speaker each speaker is read from their own track; otherwise everyone
/// is read from the recording the transcript was made from.
fn listener(dir: &Path, project: &Project, report: Option<&JobReport>, speaker: &str) -> Option<Listener> {
    let tracks = project.tracks();
    let channels = |slot: usize| project.source(slot).map(|s| s.channels).unwrap_or(1);
    let master = *tracks.first()?;
    let own_mic = report.is_some_and(|r| r.method == Method::OwnMic);
    if own_mic && speaker == "S2" && tracks.len() == 2 {
        let second = tracks[1];
        let clock = match project.layout() {
            Layout::SplitStereo => Some((second.start, 1.0)),
            // The second recorder runs on its own clock: the sync found during the job maps it.
            Layout::DualFile => report.and_then(|r| r.sync.as_ref()).map(|s| (s.offset, 1.0 + s.drift_ppm * 1e-6)),
            Layout::Single => None,
        };
        if let Some((a, b)) = clock {
            return Some(Listener { reader: SourceReader::new(dir, &second, channels(second.source)), a, b });
        }
    }
    Some(Listener { reader: SourceReader::new(dir, &master, channels(master.source)), a: master.start, b: 1.0 })
}

/// A print from window embeddings in time order, and how well its two halves agree.
fn summarise(embs: &[Vec<f32>]) -> (Vec<f32>, f32) {
    let all = mean_unit(embs.iter());
    let mut order: Vec<usize> = (0..embs.len()).collect();
    order.sort_by(|&a, &b| dot(&embs[b], &all).total_cmp(&dot(&embs[a], &all)));
    let keep = ((embs.len() as f32 * KEEP).ceil() as usize).clamp(1, embs.len().max(1));
    let vector = mean_unit(order[..keep.min(order.len())].iter().map(|&i| &embs[i]));
    // Judged on all windows: leaving out the odd ones would hide a mix of two voices.
    let half = embs.len() / 2;
    let consistency = if half == 0 { 1.0 } else { dot(&mean_unit(embs[..half].iter()), &mean_unit(embs[half..].iter())) };
    (vector, consistency)
}

/// Prints of the speakers of an interview (with `only`, of that speaker alone), from the word
/// times in the transcript and the decoded recordings in `dir`. Speakers with too little clean
/// speech get none.
pub fn speaker_prints(
    dir: &Path,
    project: &Project,
    transcript: &Transcript,
    report: Option<&JobReport>,
    embedder: &mut Embedder,
    only: Option<&str>,
) -> Result<Vec<SpeakerPrint>> {
    let all = stretches(transcript);
    let mut out = Vec::new();
    for speaker in &transcript.speakers {
        if only.is_some_and(|o| o != speaker.id) {
            continue;
        }
        let starts = window_starts(&all, &speaker.id);
        if starts.len() < MIN_WINDOWS {
            continue;
        }
        let Some(listener) = listener(dir, project, report, &speaker.id) else { continue };
        let mut embs = Vec::with_capacity(starts.len());
        for batch in starts.chunks(16) {
            let audio: Vec<Vec<f32>> = batch.iter().map(|&t| listener.read(t)).collect::<Result<_>>()?;
            let refs: Vec<&[f32]> = audio.iter().map(|a| a.as_slice()).collect();
            embs.extend(embedder.embed(&refs)?);
        }
        let (vector, consistency) = summarise(&embs);
        out.push(SpeakerPrint { speaker: speaker.id.clone(), vector, seconds: embs.len() as f32 * HOP_SEC as f32, consistency });
    }
    Ok(out)
}

/// [`speaker_prints`] for the interview in folder `dir`, reading its files there.
pub fn project_prints(dir: &Path, voice_model: &Path, threads: usize, only: Option<&str>) -> Result<Vec<SpeakerPrint>> {
    let project: Project = read_json(&dir.join(files::PROJECT))?;
    let transcript: Transcript = read_json(&dir.join(files::TRANSCRIPT))?;
    let report: Option<JobReport> = read_json(&dir.join(REPORT_FILE)).ok();
    let mut embedder = Embedder::load(voice_model, threads)?;
    speaker_prints(dir, &project, &transcript, report.as_ref(), &mut embedder, only)
}

/// Why a print cannot be learned.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Refusal {
    /// Less than [`LEARN_SECONDS`] of clean speech.
    TooLittle,
    /// The two halves sound too different: probably two voices under one name.
    Mixed,
}

pub fn refusal(p: &SpeakerPrint) -> Option<Refusal> {
    if p.seconds < LEARN_SECONDS {
        Some(Refusal::TooLittle)
    } else if p.consistency < LEARN_CONSISTENCY {
        Some(Refusal::Mixed)
    } else {
        None
    }
}

// ------------------------------------------------------------------ matching

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Decision {
    /// Named without asking.
    Auto,
    /// Probably this speaker: the researcher is asked.
    Ask,
    /// No speaker sounds enough like the person.
    Unknown,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeakerScore {
    pub speaker: String,
    /// Best similarity to the person's prints.
    pub score: f32,
    /// Seconds of clean speech the speaker's print was made from.
    pub seconds: f32,
}

/// The outcome of looking for a known person among the speakers of an interview.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceNaming {
    pub person: String,
    /// The speaker who sounds most like the person.
    pub speaker: String,
    pub score: f32,
    pub decision: Decision,
    /// How many of the person's prints the speakers were compared with.
    pub prints: usize,
    pub scores: Vec<SpeakerScore>,
}

/// Look for `person` among `speakers`. `None` when there is nothing to compare.
pub fn find_person(person: &str, speakers: &[SpeakerPrint], book: &VoiceBook) -> Option<VoiceNaming> {
    let known: Vec<&StoredPrint> = book.prints.iter().filter(|p| p.person == person).collect();
    if known.is_empty() || speakers.is_empty() {
        return None;
    }
    let scores: Vec<SpeakerScore> = speakers
        .iter()
        .map(|s| SpeakerScore {
            speaker: s.speaker.clone(),
            score: round3(known.iter().map(|p| dot(&s.vector, &p.vector)).fold(f32::MIN, f32::max)),
            seconds: round3(s.seconds),
        })
        .collect();
    let best = scores.iter().max_by(|a, b| a.score.total_cmp(&b.score))?.clone();
    let runner_up = scores.iter().filter(|s| s.speaker != best.speaker).map(|s| s.score).fold(f32::MIN, f32::max);
    let lead = if runner_up == f32::MIN { best.score } else { best.score - runner_up };
    let decision = if best.score >= AUTO_SCORE && best.seconds >= AUTO_SECONDS && lead >= AUTO_MARGIN {
        Decision::Auto
    } else if best.score >= ASK_SCORE {
        Decision::Ask
    } else {
        Decision::Unknown
    };
    Some(VoiceNaming { person: person.to_string(), speaker: best.speaker, score: best.score, decision, prints: known.len(), scores })
}

// ------------------------------------------------------------------ naming

/// A name the app gave, not the researcher: a default "Speaker n", the interviewer's label or
/// the participant's code.
fn generic_name(name: &str, index: usize, label: &str, respondent: &str) -> bool {
    let n = name.trim();
    n.eq_ignore_ascii_case(label)
        || (!respondent.is_empty() && n.eq_ignore_ascii_case(respondent))
        || n == default_speaker_name(index, TagLanguage::Nl)
        || n == default_speaker_name(index, TagLanguage::En)
}

/// Give `speaker` the interviewer's `label`. With two speakers the other one gets `respondent`;
/// with more, another speaker that carried the label gets its default name back. Names the
/// researcher typed are left alone. Returns whether a name changed.
pub fn name_interviewer(t: &mut Transcript, speaker: &str, label: &str, respondent: &str) -> bool {
    let (label, respondent) = (label.trim(), respondent.trim());
    let Some(k) = t.speakers.iter().position(|s| s.id == speaker) else { return false };
    if label.is_empty() || !generic_name(&t.speakers[k].name, k, label, respondent) {
        return false;
    }
    let two = t.speakers.len() == 2;
    let mut changed = false;
    for i in 0..t.speakers.len() {
        let name = t.speakers[i].name.clone();
        let new = if i == k {
            Some(label.to_string())
        } else if !generic_name(&name, i, label, respondent) {
            None
        } else if two && !respondent.is_empty() {
            Some(respondent.to_string())
        } else if name.trim().eq_ignore_ascii_case(label) {
            Some(default_speaker_name(i, t.tags()))
        } else {
            None
        };
        if let Some(new) = new.filter(|n| *n != name) {
            t.speakers[i].name = new;
            changed = true;
        }
    }
    changed
}

/// The speaker whose name is one of `names` (compared without case), if exactly one is.
pub fn speaker_named(t: &Transcript, names: &[&str]) -> Option<String> {
    let names: Vec<String> = names.iter().map(|n| n.trim().to_lowercase()).filter(|n| !n.is_empty()).collect();
    let mut hits = t.speakers.iter().filter(|s| names.contains(&s.name.trim().to_lowercase()));
    let first = hits.next()?;
    hits.next().is_none().then(|| first.id.clone())
}

// ------------------------------------------------------------------ storage

/// A learned print, kept with the study.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredPrint {
    pub person: String,
    /// The interview it was learned from. Deleting that interview deletes the print.
    pub project_id: String,
    pub seconds: f32,
    pub consistency: f32,
    pub created_at: u64,
    pub vector: Vec<f32>,
}

/// The prints of one study.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct VoiceBook {
    /// The speaker model the prints were made with.
    pub model: String,
    pub prints: Vec<StoredPrint>,
}

impl VoiceBook {
    /// Keep `print` as `person`'s print from interview `project_id`, replacing an earlier one from
    /// the same interview. The newest [`MAX_PRINTS`] per person stay.
    pub fn learn(&mut self, person: &str, project_id: &str, print: &SpeakerPrint) {
        self.prints.retain(|p| !(p.person == person && p.project_id == project_id));
        self.prints.push(StoredPrint {
            person: person.to_string(),
            project_id: project_id.to_string(),
            seconds: round3(print.seconds),
            consistency: round3(print.consistency),
            created_at: now_ms(),
            vector: print.vector.clone(),
        });
        while self.prints.iter().filter(|p| p.person == person).count() > MAX_PRINTS {
            let oldest = self.prints.iter().enumerate().filter(|(_, p)| p.person == person).min_by_key(|(_, p)| p.created_at).map(|(i, _)| i);
            match oldest {
                Some(i) => {
                    self.prints.remove(i);
                }
                None => break,
            }
        }
    }

    /// Remove what was learned from an interview. Returns whether anything was removed.
    pub fn forget_project(&mut self, project_id: &str) -> bool {
        let before = self.prints.len();
        self.prints.retain(|p| p.project_id != project_id);
        before != self.prints.len()
    }
}

/// The `voices` folder: one file per study that has prints.
#[derive(Debug, Clone)]
pub struct VoiceStore {
    root: PathBuf,
}

impl VoiceStore {
    /// Nothing is created until the first print is saved.
    pub fn new(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }

    fn path(&self, study_id: &str) -> Result<PathBuf> {
        if study_id.is_empty() || !study_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
            bail!("invalid study id");
        }
        Ok(self.root.join(format!("{study_id}.json")))
    }

    /// The prints of a study made with the current speaker model (older ones are dropped).
    pub fn load(&self, study_id: &str) -> Result<VoiceBook> {
        let path = self.path(study_id)?;
        let mut book: VoiceBook = if path.exists() { read_json(&path)? } else { VoiceBook::default() };
        if book.model != model_id() {
            book.prints.clear();
            book.model = model_id().to_string();
        }
        Ok(book)
    }

    /// Write a study's prints; without any, its file is removed.
    pub fn save(&self, study_id: &str, book: &VoiceBook) -> Result<()> {
        if book.prints.is_empty() {
            return self.delete(study_id);
        }
        let path = self.path(study_id)?;
        fs::create_dir_all(&self.root).with_context(|| format!("could not create {}", self.root.display()))?;
        write_json(&path, book)
    }

    pub fn delete(&self, study_id: &str) -> Result<()> {
        let path = self.path(study_id)?;
        if path.exists() {
            fs::remove_file(&path).with_context(|| format!("could not delete {}", path.display()))?;
        }
        Ok(())
    }

    /// Study ids that currently have a voice-print file on disk.
    pub fn study_ids(&self) -> Vec<String> {
        let Ok(entries) = fs::read_dir(&self.root) else { return Vec::new() };
        entries
            .flatten()
            .filter_map(|e| {
                let p = e.path();
                (p.extension().and_then(|x| x.to_str()) == Some("json"))
                    .then(|| p.file_stem().and_then(|s| s.to_str()).map(str::to_string))
                    .flatten()
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::asr::Language;
    use crate::transcript::{Paragraph, Speaker};

    fn word(t: &str, s: f64, e: f64) -> Item {
        Item::Word { t: t.into(), s, e, c: 1.0, f: false }
    }

    /// A turn of `n` words of 0.3 s, 0.1 s apart, from `start`.
    fn turn(speaker: &str, start: f64, n: usize) -> Paragraph {
        let items = (0..n).map(|i| word("woord", start + i as f64 * 0.4, start + i as f64 * 0.4 + 0.3)).collect();
        Paragraph { id: String::new(), speaker: speaker.into(), start, end: start + n as f64 * 0.4, items }
    }

    fn transcript(paragraphs: Vec<Paragraph>, names: [&str; 2]) -> Transcript {
        Transcript {
            version: 1,
            language: Language::Nl,
            tag_language: None,
            duration: 600.0,
            speakers: vec![Speaker { id: "S1".into(), name: names[0].into() }, Speaker { id: "S2".into(), name: names[1].into() }],
            paragraphs,
        }
    }

    fn unit(v: Vec<f32>) -> Vec<f32> {
        let n = v.iter().map(|x| x * x).sum::<f32>().sqrt();
        v.into_iter().map(|x| x / n).collect()
    }

    fn print(speaker: &str, v: Vec<f32>, seconds: f32) -> SpeakerPrint {
        SpeakerPrint { speaker: speaker.into(), vector: unit(v), seconds, consistency: 0.95 }
    }

    #[test]
    fn windows_stay_inside_one_speaker_and_clear_of_others() {
        // S1 talks 0-8 s, S2 answers 8.2-16 s with a listening sound by S1 at 12 s.
        let mut answer = turn("S2", 8.2, 20);
        answer.items.push(Item::Backchannel { sp: "S1".into(), t: "ja".into(), s: 12.0, e: 12.5 });
        let t = transcript(vec![turn("S1", 0.0, 20), answer, turn("S1", 20.0, 2)], ["Spreker 1", "Spreker 2"]);
        let all = stretches(&t);
        let s1 = window_starts(&all, "S1");
        let s2 = window_starts(&all, "S2");
        // S1's first turn (7.9 s) gives windows; its two-word turn is too short.
        assert!(!s1.is_empty() && s1.iter().all(|&s| s + WINDOW_SEC <= 8.0));
        // No S2 window covers more than 0.2 s of the listening sound.
        for &s in &s2 {
            let overlap = (s + WINDOW_SEC).min(12.5) - s.max(12.0);
            assert!(overlap <= MAX_OVERLAP + 1e-9, "window at {s} overlaps {overlap}");
        }
        assert!(s2.len() >= 6);
    }

    #[test]
    fn a_mix_of_two_voices_is_not_consistent() {
        let a = unit(vec![1.0, 0.1, 0.0]);
        let b = unit(vec![0.1, 1.0, 0.0]);
        let one: Vec<Vec<f32>> = (0..40).map(|i| unit(vec![1.0, 0.1 + (i % 3) as f32 * 0.05, 0.02])).collect();
        let (v, c) = summarise(&one);
        assert!(c > 0.99 && dot(&v, &a) > 0.99);
        // First half one voice, second half the other: what a wrong speaker label looks like.
        let mixed: Vec<Vec<f32>> = (0..40).map(|i| if i < 20 { a.clone() } else { b.clone() }).collect();
        let (_, c) = summarise(&mixed);
        assert!(c < LEARN_CONSISTENCY);
    }

    #[test]
    fn the_known_voice_is_named_asked_or_left_alone() {
        let mut book = VoiceBook { model: model_id().into(), prints: Vec::new() };
        book.learn(INTERVIEWER, "p1", &print("S2", vec![1.0, 0.0, 0.0, 0.0], 60.0));
        // A clear match with enough speech: named without asking.
        let speakers = [print("S1", vec![0.1, 1.0, 0.0, 0.0], 300.0), print("S2", vec![1.0, 0.6, 0.0, 0.0], 80.0)];
        let n = find_person(INTERVIEWER, &speakers, &book).unwrap();
        assert_eq!((n.speaker.as_str(), n.decision), ("S2", Decision::Auto));
        // The same match with only 15 s of speech: asked.
        let short = [speakers[0].clone(), print("S2", vec![1.0, 0.6, 0.0, 0.0], 15.0)];
        assert_eq!(find_person(INTERVIEWER, &short, &book).unwrap().decision, Decision::Ask);
        // Two speakers that both resemble the interviewer: asked, not guessed.
        let close = [print("S1", vec![1.0, 0.7, 0.0, 0.0], 100.0), print("S2", vec![1.0, 0.6, 0.0, 0.0], 100.0)];
        assert_eq!(find_person(INTERVIEWER, &close, &book).unwrap().decision, Decision::Ask);
        // Nobody like the interviewer.
        let strangers = [print("S1", vec![0.0, 1.0, 0.0, 0.0], 100.0), print("S2", vec![0.0, 0.0, 1.0, 0.0], 100.0)];
        assert_eq!(find_person(INTERVIEWER, &strangers, &book).unwrap().decision, Decision::Unknown);
        // Nothing learned yet: nothing to say.
        assert!(find_person(INTERVIEWER, &strangers, &VoiceBook::default()).is_none());
    }

    #[test]
    fn learning_replaces_the_print_of_the_same_interview_and_keeps_the_newest() {
        let mut book = VoiceBook::default();
        let p = print("S1", vec![1.0, 0.0], 40.0);
        book.learn(INTERVIEWER, "p1", &p);
        book.learn(INTERVIEWER, "p1", &p);
        assert_eq!(book.prints.len(), 1);
        for i in 0..40 {
            book.learn(INTERVIEWER, &format!("q{i}"), &p);
        }
        assert_eq!(book.prints.len(), MAX_PRINTS);
        assert!(book.forget_project("q39"));
        assert!(!book.forget_project("q39"));
    }

    #[test]
    fn prints_are_stored_per_study_and_removed_when_empty() {
        let dir = std::env::temp_dir().join(format!("pt-voices-{}", uuid::Uuid::new_v4()));
        let store = VoiceStore::new(&dir);
        assert!(!dir.exists(), "nothing is created before the first print");
        let mut book = store.load("abc-1").unwrap();
        assert!(book.prints.is_empty());
        book.learn(INTERVIEWER, "p1", &print("S1", vec![1.0, 0.0], 40.0));
        store.save("abc-1", &book).unwrap();
        assert_eq!(store.load("abc-1").unwrap(), book);
        assert!(store.load("../x").is_err());
        // Prints of another speaker model are not used.
        let mut other = book.clone();
        other.model = "another-model.onnx".into();
        write_json(&dir.join("abc-1.json"), &other).unwrap();
        assert!(store.load("abc-1").unwrap().prints.is_empty());
        // Saving an empty book removes the file.
        book.forget_project("p1");
        store.save("abc-1", &book).unwrap();
        assert!(!dir.join("abc-1.json").exists());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn naming_swaps_the_role_names_but_keeps_typed_ones() {
        // The question rule called S1 the interviewer; the voice says S2.
        let mut t = transcript(Vec::new(), ["Interviewer", "R01"]);
        assert!(name_interviewer(&mut t, "S2", "Interviewer", "R01"));
        assert_eq!((t.speakers[0].name.as_str(), t.speakers[1].name.as_str()), ("R01", "Interviewer"));
        assert!(!name_interviewer(&mut t, "S2", "Interviewer", "R01"));
        // Default names become role names.
        let mut t = transcript(Vec::new(), ["Spreker 1", "Spreker 2"]);
        assert!(name_interviewer(&mut t, "S1", "Interviewer", "R03"));
        assert_eq!((t.speakers[0].name.as_str(), t.speakers[1].name.as_str()), ("Interviewer", "R03"));
        // A name the researcher typed stays.
        let mut t = transcript(Vec::new(), ["Floris", "Spreker 2"]);
        assert!(!name_interviewer(&mut t, "S1", "Interviewer", "R03"));
        assert_eq!(t.speakers[0].name, "Floris");
    }

    #[test]
    fn the_interviewer_is_found_by_name_only_when_unambiguous() {
        let t = transcript(Vec::new(), ["R01", "Floris"]);
        assert_eq!(speaker_named(&t, &["Interviewer", "floris "]), Some("S2".into()));
        let t = transcript(Vec::new(), ["Interviewer", "interviewer"]);
        assert_eq!(speaker_named(&t, &["Interviewer"]), None);
        assert_eq!(speaker_named(&t, &["", " "]), None);
    }
}
