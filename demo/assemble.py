"""Join the generated chunks into one interview recording and write its timeline.

Reads demo/out/final/*, writes interview.wav, interview.m4a and timeline.json there. Costs nothing:
it only uses ffmpeg and the files already generated.
"""
import json
import re
import subprocess
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE / "out" / "final"
FFMPEG = "C:/Program Files/ffmpeg/bin/ffmpeg.exe"
SR = 44100
GAP_BETWEEN_CHUNKS = 0.35  # seconds of room between two generated chunks
PAUSE_AFTER_TURN = {18: 4.0}  # the long silence in the script: P01 goes quiet, then "Take your time."
LISTEN_GAIN = 0.4  # about -8 dB: a listening sound under the speaker
TAIL = 0.25  # keep this much after the last word of a chunk


def decode(path: Path) -> np.ndarray:
    raw = subprocess.run(
        [FFMPEG, "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        check=True, capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype="<f4").copy()


def rms(x: np.ndarray) -> float:
    return float(np.sqrt(np.mean(np.square(x[np.abs(x) > 1e-4])))) if x.size else 0.0


def words_of(text: str):
    """(word, first char, last char) for every whitespace-separated word of `text`."""
    return [(m.group(0), m.start(), m.end() - 1) for m in re.finditer(r"\S+", text)]


def main() -> None:
    chunks = []
    for i in (1, 2, 3):
        meta = json.loads((OUT / f"chunk{i}.json").read_text(encoding="utf-8"))
        audio = decode(OUT / f"chunk{i}.mp3")
        chunks.append((meta, audio))
    target = np.mean([rms(a) for _, a in chunks])

    timeline = {"turns": [], "listening": [], "pauses": []}
    pieces: list[np.ndarray] = []
    cursor = 0.0  # seconds on the final timeline where the next piece starts
    placed = []  # (start second, samples) of listening sounds

    for idx, (meta, audio) in enumerate(chunks):
        audio = audio * min(2.0, target / max(rms(audio), 1e-6))
        segments = meta["voice_segments"]
        alignment = meta["alignment"]
        chars = "".join(alignment["characters"])
        starts, ends = alignment["character_start_times_seconds"], alignment["character_end_times_seconds"]
        keep = int(min(len(audio), (segments[-1]["end_time_seconds"] + TAIL) * SR))
        audio = audio[:keep]

        for seg in segments:
            turn = meta["turns"][seg["dialogue_input_index"]]
            a, b = seg["character_start_index"], seg["character_end_index"]
            spoken = chars[a:b]
            offset = spoken.find(turn["text"][:12])
            if offset < 0:
                raise SystemExit(f"turn {turn['n']}: could not find its words in the alignment")
            words = []
            for w, c0, c1 in words_of(turn["text"]):
                i0, i1 = a + offset + c0, a + offset + c1
                words.append({"t": w, "s": round(cursor + starts[i0], 3), "e": round(cursor + ends[i1], 3)})
            timeline["turns"].append({
                "n": turn["n"], "speaker": turn["speaker"], "text": turn["text"],
                "s": words[0]["s"], "e": words[-1]["e"], "words": words,
            })

            # A listening sound goes over the first sentence break after the marked word.
            mp3 = OUT / f"listen{turn['n']:02d}.mp3"
            if mp3.exists():
                said = turn["text"]
                marks = {6: "discharges.", 16: "in the system."}
                end_char = said.find(marks[turn["n"]]) + len(marks[turn["n"]]) - 1
                at = cursor + ends[a + offset + end_char] - 0.05
                sound = decode(mp3)
                timeline["listening"].append({"after_turn": turn["n"], "s": round(at, 3), "e": round(at + len(sound) / SR, 3)})
                placed.append((at, sound * LISTEN_GAIN))

        pieces.append(audio)
        cursor += len(audio) / SR
        last_turn = meta["range"][1]
        gap = PAUSE_AFTER_TURN.get(last_turn, GAP_BETWEEN_CHUNKS)
        if idx < len(chunks) - 1:
            if last_turn in PAUSE_AFTER_TURN:
                timeline["pauses"].append({"s": round(cursor, 3), "e": round(cursor + gap, 3)})
            pieces.append(np.zeros(int(gap * SR), dtype="<f4"))
            cursor += gap
            # Words of the next chunk are placed from `cursor`, which now includes the gap.

    mix = np.concatenate(pieces)
    for at, sound in placed:
        i = int(at * SR)
        mix[i : i + len(sound)] += sound[: len(mix) - i]
    peak = float(np.max(np.abs(mix)))
    mix = mix * min(1.0, 0.89 / peak)

    pcm = (np.clip(mix, -1, 1) * 32767).astype("<i2")
    wav = OUT / "interview.wav"
    subprocess.run(
        [FFMPEG, "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", str(wav)],
        input=pcm.tobytes(), check=True,
    )
    subprocess.run(
        [FFMPEG, "-v", "error", "-y", "-i", str(wav), "-c:a", "aac", "-b:a", "96k", str(OUT / "interview.m4a")],
        check=True,
    )
    timeline["duration"] = round(len(mix) / SR, 3)
    (OUT / "timeline.json").write_text(json.dumps(timeline, indent=1), encoding="utf-8")
    print(f"duration {timeline['duration']:.1f} s, {len(timeline['turns'])} turns, "
          f"{sum(len(t['words']) for t in timeline['turns'])} words")
    print("listening sounds:", timeline["listening"])
    print("pauses:", timeline["pauses"])


main()
