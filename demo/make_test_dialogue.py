"""One test request: turns 1 to 9 of interview-script.md as a single ElevenLabs dialogue.

Sends ONE request (never retried: every success is billed) and writes the audio and the timing
data to demo/out/. The API key is read from demo/.env and is never printed.
"""
import base64
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
LAST_TURN = int(ARGS[0]) if len(ARGS) > 0 else 9
NAME = ARGS[1] if len(ARGS) > 1 else "test-dialogue"
# --casual: a relaxed-delivery tag at the start of every turn and a lower stability (more variation).
CASUAL = "--casual" in sys.argv
TAGS = {"I": "[casual, relaxed, friendly] ", "P": "[casual, relaxed, a little tired] "}
# --daniel: Daniel (British, male) as the interviewer. --loose: slightly looser wording (test only).
DANIEL = "--daniel" in sys.argv
LOOSE = "--loose" in sys.argv
LOOSER = {
    1: "Hi, thanks for making time for this. I'm recording now, if that's still okay with you?",
    2: "Yeah, that's fine.",
    3: "Great. So, to start, what do you do, and how long have you been doing it?",
    4: "I'm a staff nurse on Cedar Ward, a general medical ward, twenty-eight beds. I qualified about, um, fourteen months ago, and I've been there ever since.",
    5: "And what's a normal shift like for you?",
}

VOICES = {
    "I": "JBFqnCBsd6RMkjVDRZzb",  # George, British, male
    "P": "pFZP5JQG7iQjIQuC4Bku",  # Lily, British, female
}


def api_key() -> str:
    for line in (HERE / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith("ELEVENLABS_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("ELEVENLABS_API_KEY not found in demo/.env")


def turns() -> list[dict]:
    text = (HERE / "interview-script.md").read_text(encoding="utf-8")
    script = text.split("## Script")[1].split("## Codebook")[0]
    out = []
    for line in script.splitlines():
        m = re.match(r"\*\*(\d\d) ([IP]):\*\* (.*)", line)
        if m and int(m.group(1)) <= LAST_TURN:
            out.append({"n": int(m.group(1)), "speaker": m.group(2), "text": m.group(3).strip()})
    return out


def main() -> None:
    items = turns()
    if DANIEL:
        VOICES["I"] = "onwK4e9ZLuTAKqWW03F9"
    if LOOSE:
        for t in items:
            t["text"] = LOOSER.get(t["n"], t["text"])
    chars = sum(len(t["text"]) for t in items)
    print(f"{len(items)} turns, {chars} characters")
    body = {
        "model_id": "eleven_v4",
        "inputs": [{"text": (TAGS[t["speaker"]] if CASUAL else "") + t["text"], "voice_id": VOICES[t["speaker"]]} for t in items],
        "seed": 7,
    }
    if CASUAL:
        body["settings"] = {"stability": 0.4}
    chars = sum(len(i["text"]) for i in body["inputs"])
    print(f"sending {chars} characters (tags included)")
    req = urllib.request.Request(
        "https://api.elevenlabs.io/v1/text-to-dialogue/with-timestamps?output_format=mp3_44100_128",
        data=json.dumps(body).encode("utf-8"),
        headers={"xi-api-key": api_key(), "Content-Type": "application/json"},
        method="POST",
    )
    out_dir = HERE / "out"
    out_dir.mkdir(exist_ok=True)
    try:
        with urllib.request.urlopen(req, timeout=300) as resp:
            raw = resp.read()
            request_id = resp.headers.get("request-id", "")
            charged = resp.headers.get("x-character-count", "")
    except urllib.error.HTTPError as e:
        print("HTTP", e.code, e.read().decode("utf-8", "replace")[:1500])
        raise SystemExit(1)

    # Keep the raw answer first, so a parsing mistake can never cost a second request.
    (out_dir / f"{NAME}.raw.json").write_bytes(raw)
    data = json.loads(raw)
    (out_dir / f"{NAME}.mp3").write_bytes(base64.b64decode(data["audio_base64"]))
    slim = {k: v for k, v in data.items() if k != "audio_base64"}
    slim["turns"] = items
    slim["request_id"] = request_id
    (out_dir / f"{NAME}.json").write_text(json.dumps(slim, indent=1), encoding="utf-8")
    (out_dir / f"{NAME}.raw.json").unlink()
    print("request-id:", request_id, "| x-character-count:", charged)
    for s in data["voice_segments"]:
        print(f"turn {items[s['dialogue_input_index']]['n']:02d}  {s['start_time_seconds']:7.2f} - {s['end_time_seconds']:7.2f}")
    print("saved", out_dir / f"{NAME}.mp3")


main()
