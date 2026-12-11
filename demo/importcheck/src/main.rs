//! Imports the demo zip with the app's own code, into a temporary folder, and prints what arrived.

use pt_core::fsutil::read_json;
use pt_core::project::{files, Store};
use pt_core::share;
use pt_core::study::StudyStore;
use pt_core::transcript::{Item, Transcript};
use std::path::Path;

fn main() {
    let zip = std::env::args().nth(1).expect("path of the zip");
    let root = std::env::temp_dir().join(format!("pt-demo-check-{}", std::process::id()));
    let store = Store::new(root.join("projects")).unwrap();
    let studies = StudyStore::new(root.join("studies")).unwrap();

    let manifest = share::read_manifest(Path::new(&zip)).unwrap();
    println!("manifest: format {}, kind {:?}, {} interview(s)", manifest.format, manifest.kind, manifest.interviews.len());

    let got = share::import(&store, &studies, Path::new(&zip), " (copy)", &std::sync::Mutex::new(())).unwrap();
    println!("imported: {got:?}");
    let study = studies.load(got.study_id.as_deref().unwrap()).unwrap();
    println!(
        "study {:?}: {} codes, {} participants, {} pseudonyms, language {}",
        study.name,
        study.codes.len(),
        study.participants.len(),
        study.pseudonyms.len(),
        study.language
    );
    let projects = store.list();
    assert_eq!(projects.len(), 1);
    let p = &projects[0];
    println!("interview {:?}: status {:?}, layout {:?}, {:.1} s, review {:?}", p.name, p.status, p.layout(), p.duration, p.review);

    let dir = store.dir(&p.id).unwrap();
    let t: Transcript = read_json(&dir.join(files::TRANSCRIPT)).unwrap();
    let (mut words, mut notes, mut pauses, mut backchannels) = (0, 0, 0, 0);
    for para in &t.paragraphs {
        for item in &para.items {
            match item {
                Item::Word { .. } => words += 1,
                Item::Note { .. } => notes += 1,
                Item::Pause { .. } => pauses += 1,
                Item::Backchannel { .. } => backchannels += 1,
            }
        }
    }
    println!(
        "transcript: {} paragraphs, {words} words, {notes} notes, {pauses} pauses, {backchannels} listening sounds, speakers {:?}",
        t.paragraphs.len(),
        t.speakers.iter().map(|s| s.name.as_str()).collect::<Vec<_>>()
    );
    // Times must run forwards through the whole transcript.
    let mut last = 0.0;
    for para in &t.paragraphs {
        assert!(para.start + 1e-6 >= last - 0.5, "paragraph {} starts before the previous one ended", para.id);
        last = para.end;
        for item in &para.items {
            if let (Some(s), Some(e)) = (item.start(), item.end()) {
                assert!(e + 1e-9 >= s, "an item of {} ends before it starts", para.id);
            }
        }
    }
    println!("playback.m4a: {} bytes", std::fs::metadata(dir.join("playback.m4a")).unwrap().len());

    let extras: serde_json::Value = read_json(&dir.join(files::EXTRAS)).unwrap();
    let ids: Vec<&str> = study.codes.iter().map(|c| c.id.as_str()).collect();
    let codings = extras["codings"].as_array().unwrap();
    for c in codings {
        assert!(ids.contains(&c["code"].as_str().unwrap()), "a coding points to a code that does not exist");
    }
    println!("extras: {} codings, {} quotes, all codings point to codes of the study", codings.len(), extras["quotes"].as_array().unwrap().len());

    // The second import must not clash: it arrives as a copy.
    let again = share::import(&store, &studies, Path::new(&zip), " (copy)", &std::sync::Mutex::new(())).unwrap();
    let copy = studies.load(again.study_id.as_deref().unwrap()).unwrap();
    println!("second import: study {:?}, {} interviews in the library", copy.name, store.list().len());
    let _ = std::fs::remove_dir_all(root);
}
