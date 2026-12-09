"""Generate the demo interview with ElevenLabs: three dialogue chunks and two listening sounds.

Every successful request is billed, so each result is written to demo/out/final/ at once and a
chunk that is already there is never requested again. Re-running only asks for what is missing.
The API key is read from demo/.env and is never printed.
"""
import base64
import json
import re
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "out" / "final"
BASE = "https://api.elevenlabs.io/v1"

DANIEL = "onwK4e9ZLuTAKqWW03F9"  # interviewer, British, male
LILY = "pFZP5JQG7iQjIQuC4Bku"  # P01, British, female
VOICES = {"I": DANIEL, "P": LILY}
TAGS = {"I": "[casual, relaxed, friendly] ", "P": "[casual, relaxed, a little tired] "}
# Chunks end on an answer, so each next one starts with a question. Each stays under the
# 2,000 characters ElevenLabs advises per request.
CHUNKS = [(1, 8), (9, 18), (19, 29)]


def api_key() -> str:
    for line in (HERE / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith("ELEVENLABS_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("ELEVENLABS_API_KEY not found in demo/.env")


def read_script():
    text = (HERE / "interview-script.md").read_text(encoding="utf-8")
    script = text.split("## Script")[1].split("## Codebook")[0]
    turns, listening, last = {}, {}, None
    for line in script.splitlines():
        m = re.match(r"\*\*(\d\d) ([IP]):\*\* (.*)", line)
        if m:
            last = int(m.group(1))
            turns[last] = {"n": last, "speaker": m.group(2), "text": m.group(3).strip()}
            continue
        m = re.match(r"> \[.*?\] \*\*I:\*\* (.*)", line)
        if m and last:
            listening[last] = m.group(1).strip()
    return turns, listening


def post(url: str, body: dict) -> tuple[bytes, dict]:
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"xi-api-key": api_key(), "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as resp:
            return resp.read(), dict(resp.headers)
    except urllib.error.HTTPError as e:
        print("HTTP", e.code, e.read().decode("utf-8", "replace")[:1500])
        raise SystemExit(1)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    turns, listening = read_script()
    assert len(turns) == 29, len(turns)
    billed = 0

    for i, (a, b) in enumerate(CHUNKS, start=1):
        done = OUT / f"chunk{i}.json"
        items = [turns[n] for n in range(a, b + 1)]
        if done.exists():
            print(f"chunk {i}: already there, skipped")
            continue
        body = {
            "model_id": "eleven_v4",
            "inputs": [{"text": TAGS[t["speaker"]] + t["text"], "voice_id": VOICES[t["speaker"]]} for t in items],
            "settings": {"stability": 0.4},
            "seed": 7,
        }
        if a > 1:
            body["previous_text"] = turns[a - 1]["text"][-100:]
        if b < 29:
            body["future_text"] = turns[b + 1]["text"][:100]
        chars = sum(len(x["text"]) for x in body["inputs"])
        print(f"chunk {i}: turns {a}-{b}, {chars} characters ...", flush=True)
        raw, headers = post(f"{BASE}/text-to-dialogue/with-timestamps?output_format=mp3_44100_128", body)
        data = json.loads(raw)
        (OUT / f"chunk{i}.mp3").write_bytes(base64.b64decode(data["audio_base64"]))
        slim = {k: v for k, v in data.items() if k != "audio_base64"}
        slim.update({"turns": items, "range": [a, b], "characters": chars})
        done.write_text(json.dumps(slim, indent=1), encoding="utf-8")  # written last: marks the chunk as done
        billed += chars
        end = data["voice_segments"][-1]["end_time_seconds"]
        print(f"  saved chunk{i}.mp3, {end:.1f} s")

    for n, said in listening.items():
        mp3 = OUT / f"listen{n:02d}.mp3"
        if mp3.exists():
            print(f"listening sound after turn {n}: already there, skipped")
            continue
        text = f"[softly] {said}"
        print(f"listening sound for turn {n}: {text!r}")
        raw, _ = post(f"{BASE}/text-to-speech/{DANIEL}?output_format=mp3_44100_128", {"text": text, "model_id": "eleven_v4"})
        mp3.write_bytes(raw)
        billed += len(text)
    print(f"requested this run: about {billed} characters")


main()
