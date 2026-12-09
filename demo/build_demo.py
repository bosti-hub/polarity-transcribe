"""Build the demo project as a study export (.zip) that the app can import.

Reads interview-script.md (the approved text, codebook, codings, quotes and details) and the
generated audio and timeline in out/final/, and writes out/Polarity Transcribe demo project.zip in
the app's own share format (see crates/core/src/share.rs). It costs nothing: no ElevenLabs request.
"""
import datetime
import json
import re
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
FINAL = HERE / "out" / "final"
ZIP = HERE / "out" / "Polarity Transcribe demo project.zip"

# Fixed ids: the app can tell whether the demo is already there (ids may only hold letters, digits, hyphens).
STUDY_ID = "polarity-demo-study"
PROJECT_ID = "polarity-demo-interview-p01"
PARTICIPANT_ID = "polarity-demo-participant-p01"

FILLERS = {"um", "uh", "uhm", "hm", "mm"}
MAIN_FAMILIES = [7, 3, 4, 5, 2]  # colour families of the main codes, in order (see src/lib/coding.ts)
N_FAMILIES = 10  # CODE_COLORS.length: a subcode's colour number is family + N_FAMILIES * shade


def ms(day: str, hour: int = 10) -> int:
    d = datetime.datetime.fromisoformat(day).replace(hour=hour, tzinfo=datetime.timezone.utc)
    return int(d.timestamp() * 1000)


def slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def norm(word: str) -> str:
    return re.sub(r"[^a-z0-9']+", "", word.lower().replace("[", "").replace("]", ""))


# ------------------------------------------------------------------ the markdown source


def section(text: str, start: str, end: str | None = None) -> str:
    part = text.split(start, 1)[1]
    return part.split(end, 1)[0] if end else part


def table_rows(block: str) -> list[list[str]]:
    rows = []
    for line in block.splitlines():
        if line.startswith("|") and not re.match(r"^\|[-| ]+\|$", line):
            rows.append([c.strip() for c in line.strip().strip("|").split("|")])
    return rows[1:]  # without the header row


def read_source():
    text = (HERE / "interview-script.md").read_text(encoding="utf-8")
    meta = {
        "study": re.search(r"\*\*Study:\*\* (.+)", text).group(1).strip(),
        "question": " ".join(section(text, "**Research question:**", "**Speakers:**").split()),
    }
    # Codebook.
    codes, main = [], None
    for name_main, name_sub, when in table_rows(section(text, "## Codebook", "## Coded passages")):
        if name_main:
            main = {"id": "c-" + slug(name_main), "name": name_main, "description": when, "memo": "", "parent": ""}
            codes.append(main)
        else:
            codes.append({"id": "c-" + slug(name_sub), "name": name_sub, "description": when, "memo": "", "parent": main["id"]})
    # Coded passages.
    passages = []
    for turn, passage, names in table_rows(section(text, "## Coded passages", "**Memo")):
        start, end = [p.strip() for p in passage.strip('"').split("…")]
        passages.append({"turn": int(turn), "start": start, "end": end, "codes": [n.strip() for n in names.split(",")]})
    memos = section(text, "**Memo on the code", "## Saved quotes")
    code_memo = " ".join(re.search(r'"Care left undone":\*\*(.*?)\n\n', memos, re.S).group(1).split())
    passage_memo = " ".join(re.search(r"turn 12:\*\*(.*?)(?:\n\n|$)", memos, re.S).group(1).split())
    quotes = [{"text": m.group(1), "turn": int(m.group(2))}
              for m in re.finditer(r'^\d\. "(.+?)" \(turn (\d\d)\)', section(text, "## Saved quotes", "## Project details"), re.M)]
    # Project details.
    details = {r[0]: r[1] for r in table_rows(section(text, "## Project details"))}
    return meta, codes, passages, code_memo, passage_memo, quotes, details


# ------------------------------------------------------------------ transcript


def find_span(words: list[dict], start: str, end: str) -> tuple[int, int]:
    """Indices of the first and last word of the passage that begins with `start` and ends with `end`."""
    toks = [norm(w["t"]) for w in words]
    first = [norm(w) for w in start.split() if norm(w)]
    last = [norm(w) for w in end.split() if norm(w)]

    def at(seq: list[str], frm: int) -> int:
        for i in range(frm, len(toks) - len(seq) + 1):
            if toks[i : i + len(seq)] == seq:
                return i
        raise SystemExit(f"passage not found: {start!r} … {end!r}")

    i = at(first, 0)
    j = at(last, i) + len(last) - 1
    return i, j


def build_transcript(timeline: dict):
    paragraphs, by_turn = [], {}
    for k, turn in enumerate(timeline["turns"], start=1):
        sid = "S1" if turn["speaker"] == "I" else "S2"
        items = []
        for w in turn["words"]:
            core = norm(w["t"])
            if re.fullmatch(r"\[[a-z ]+\]", w["t"]):  # an audio tag that was performed: [laughs], [sighs]
                items.append({"k": "n", "t": w["t"], "s": w["s"]})
            elif core in FILLERS:
                tail = re.sub(r"^\[?[A-Za-z]+\]?", "", w["t"])
                lead = re.match(r"\[?([A-Za-z]+)", w["t"]).group(1)
                items.append({"k": "w", "t": f"[{lead}]{tail}", "s": w["s"], "e": w["e"], "c": 1.0, "f": True})
            else:
                items.append({"k": "w", "t": w["t"], "s": w["s"], "e": w["e"], "c": 1.0})
        by_turn[turn["n"]] = {"paragraph": k - 1, "words": turn["words"], "speaker": sid}
        paragraphs.append({"id": f"p{k}", "speaker": sid, "start": items[0]["s"], "end": turn["e"], "items": items})

    # Listening sounds go inside the paragraph of the speaker they are laid over.
    sounds = {6: "mm-hm", 16: "right"}
    for sound in timeline["listening"]:
        para = paragraphs[by_turn[sound["after_turn"]]["paragraph"]]
        item = {"k": "b", "sp": "S1", "t": sounds[sound["after_turn"]], "s": sound["s"], "e": round(sound["s"] + 0.8, 3)}
        pos = sum(1 for it in para["items"] if (it.get("s") if it.get("s") is not None else 0) <= item["s"])
        para["items"].insert(pos, item)
    # The silence is written at the start of the turn that follows it.
    for pause in timeline["pauses"]:
        nxt = next(p for p in paragraphs if p["start"] >= pause["e"] - 0.3)
        nxt["items"].insert(0, {"k": "p", "s": pause["s"], "e": pause["e"]})
        nxt["start"] = pause["s"]

    transcript = {
        "version": 1,
        "language": "en",
        "tagLanguage": "en",
        "duration": timeline["duration"],
        "speakers": [{"id": "S1", "name": "Interviewer"}, {"id": "S2", "name": "P01"}],
        "paragraphs": paragraphs,
    }
    return transcript, by_turn


# ------------------------------------------------------------------ the project


def main() -> None:
    meta, codes, passages, code_memo, passage_memo, quotes, details = read_source()
    timeline = json.loads((FINAL / "timeline.json").read_text(encoding="utf-8"))
    transcript, by_turn = build_transcript(timeline)
    duration = timeline["duration"]

    # Colours: a main code gets a family of its own, its subcodes shades of that family.
    shade_of_parent: dict[str, int] = {}
    mains = [c for c in codes if not c["parent"]]
    family = {c["id"]: MAIN_FAMILIES[i] for i, c in enumerate(mains)}
    for c in codes:
        if not c["parent"]:
            c["color"] = family[c["id"]]
        else:
            shade_of_parent[c["parent"]] = shade_of_parent.get(c["parent"], 0) + 1
            c["color"] = family[c["parent"]] + N_FAMILIES * shade_of_parent[c["parent"]]
        if c["name"] == "Care left undone":
            c["memo"] = code_memo
        if not c["parent"]:
            c.pop("parent")
    code_id = {c["name"]: c["id"] for c in codes}

    coded_at = ms("2026-11-25")
    codings = []
    for p in passages:
        turn = by_turn[p["turn"]]
        i, j = find_span(turn["words"], p["start"], p["end"])
        for name in p["codes"]:
            memo = passage_memo if (p["turn"] == 12 and name == "Support from colleagues") else ""
            codings.append({
                "id": f"coding-{len(codings) + 1:02d}", "code": code_id[name],
                "s": turn["words"][i]["s"], "e": turn["words"][j]["e"], "speaker": turn["speaker"],
                "memo": memo, "createdAt": coded_at,
            })

    saved = []
    for n, q in enumerate(quotes, start=1):
        turn = by_turn[q["turn"]]
        i, j = find_span(turn["words"], q["text"], q["text"])
        saved.append({
            "id": f"quote-{n:02d}", "text": q["text"], "s": turn["words"][i]["s"], "e": turn["words"][j]["e"],
            "speaker": turn["speaker"], "note": "", "createdAt": coded_at,
        })

    attributes = [a.split(":", 1) for a in details["Participant attributes"].split("·")]
    attributes = {k.strip(): v.strip() for k, v in attributes}
    pseudonyms = [dict(zip(("find", "replace"), (x.strip() for x in r.split("→")))) for r in details["Pseudonyms"].split("·")]
    interview_date = details["Interview date"]
    created = ms(interview_date, 12)

    study = {
        "id": STUDY_ID, "name": meta["study"], "createdAt": ms("2026-11-10"), "updatedAt": coded_at,
        "language": "en", "tagLanguage": "en",
        "glossary": [w.strip() for w in details["Word list"].split(",")],
        "pauseThreshold": 3.0, "interviewer": "Researcher", "interviewerLabel": "Interviewer",
        "participantPrefix": "P", "attributes": list(attributes), "tags": ["demo"],
        "participants": [{"id": PARTICIPANT_ID, "code": "P01", "attributes": attributes, "notes": ""}],
        "notes": f"Research question: {meta['question']}\n\n{details['Study notes']}",
        "pseudonyms": pseudonyms, "keepTerms": [], "voiceRecognition": False, "codes": codes,
    }
    stereo = {"kind": "mono", "confidence": 1.0, "correlation": 1.0, "levelDiffDb": 0.0, "leftDominant": 0.0,
              "rightDominant": 0.0, "clippedLeft": 0.0, "clippedRight": 0.0, "monoChannel": "mix"}
    project = {
        "id": PROJECT_ID, "name": details["Interview name"], "createdAt": created, "updatedAt": created,
        "language": "en", "tagLanguage": "en",
        "sources": [{"fileName": "Interview P01.m4a", "originalPath": "", "duration": duration, "channels": 1,
                     "gain": 1.0, "previewGain": 1.0, "stereo": stereo, "trimStart": 0.0, "trimEnd": duration,
                     "modifiedMs": created}, None],
        "splitStereo": None, "speakerCount": 2, "pauseThreshold": 3.0, "verbatim": True,
        "glossary": study["glossary"], "model": None, "status": "ready", "duration": duration, "error": None,
        "studyId": STUDY_ID, "participantIds": [PARTICIPANT_ID], "interviewDate": interview_date,
        "interviewer": "Researcher", "tags": ["demo"], "notes": details["Field notes"], "review": "done",
    }
    extras = {
        "anonymize": [], "customTags": [], "hiddenTags": [], "reviewedUntil": duration, "quotes": saved,
        "keepTerms": [], "codes": [], "codings": codings, "proposals": [], "rounds": [], "modelLog": [],
    }
    manifest = {"format": 1, "appVersion": "0.1.4", "exportedAt": coded_at, "kind": "study", "study": study,
                "interviews": ["interviews/1"]}

    def dump(obj) -> bytes:
        return json.dumps(obj, indent=1, ensure_ascii=False).encode("utf-8")

    ZIP.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(ZIP, "w") as z:
        z.writestr(zipfile.ZipInfo("polarity-transcribe.json", (2026, 12, 9, 12, 0, 0)), dump(manifest), zipfile.ZIP_DEFLATED)
        for name, obj in (("project.json", project), ("transcript.json", transcript), ("extras.json", extras)):
            z.writestr(zipfile.ZipInfo(f"interviews/1/{name}", (2026, 12, 9, 12, 0, 0)), dump(obj), zipfile.ZIP_DEFLATED)
        z.write(FINAL / "interview.m4a", "interviews/1/playback.m4a", compress_type=zipfile.ZIP_STORED)

    words = sum(1 for p in transcript["paragraphs"] for it in p["items"] if it["k"] == "w")
    print(f"{ZIP.name}: {ZIP.stat().st_size / 1e6:.2f} MB")
    print(f"{len(transcript['paragraphs'])} paragraphs, {words} words, {duration:.1f} s")
    print(f"{len(codes)} codes ({len(mains)} main), {len(codings)} codings, {len(saved)} quotes")
    for c in codings:
        print(f"  {c['s']:7.2f}-{c['e']:7.2f}  {next(x['name'] for x in codes if x['id'] == c['code'])}")


main()
