import { describe, expect, it } from "vitest";
import { alignWords, clockMap, timesFor, wordKey } from "./align";

/** A repeatable random number generator. */
function rng(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    return x / 0x7fffffff;
  };
}

/** Words drawn like speech: a few very common words, many rare ones. */
function speech(n: number, seed: number): string[] {
  const r = rng(seed);
  const common = ["ik", "de", "het", "en", "dat", "ja", "je", "een", "is", "niet", "maar", "wel", "dus", "die", "van", "op"];
  return Array.from({ length: n }, () => (r() < 0.55 ? common[Math.floor(r() * common.length)] : `woord${Math.floor(r() * 4000)}`));
}

describe("aligning words", () => {
  it("compares words without case, accents or punctuation", () => {
    expect(wordKey("Café,")).toBe("cafe");
    expect(wordKey("[uhm]")).toBe("uhm");
    expect(wordKey("don't")).toBe("dont");
    expect(wordKey("—")).toBe("");
  });

  it("matches a hand-corrected text to the recogniser's words", () => {
    const asr = "nou ik werk zeg maar met heel veel verschillende disciplines samen en over het algemeen gaat het goed".split(" ");
    const typed = "Nou, [uhm], ik werk met heel veel verschillende disciplines samen, en over het algemeen gaat het wel goed.".split(" ");
    const m = Array.from(alignWords(typed, asr));
    const pairs = m.map((j, i) => (j >= 0 ? `${typed[i]}=${asr[j]}` : `${typed[i]}=-`));
    expect(pairs).toEqual([
      "Nou,=nou",
      "[uhm],=-",
      "ik=ik",
      "werk=werk",
      "met=met",
      "heel=heel",
      "veel=veel",
      "verschillende=verschillende",
      "disciplines=disciplines",
      "samen,=samen",
      "en=en",
      "over=over",
      "het=het",
      "algemeen=algemeen",
      "gaat=gaat",
      "het=het",
      "wel=-",
      "goed.=goed",
    ]);
  });

  it("matches words a letter or two apart", () => {
    const m = alignWords(["the", "pornography", "industry"], ["the", "pornografy", "industrie"]);
    expect(Array.from(m)).toEqual([0, 1, 2]);
  });

  it("aligns an hour of speech with edits and a passage left out, quickly and correctly", () => {
    const r = rng(7);
    const asr = speech(10_000, 3);
    // The typed version: an opening the recogniser did not hear, then the text with 5% of the
    // words changed, 5% dropped, a filler now and then, and 300 words left out in the middle.
    const typed: string[] = [];
    const truth: number[] = [];
    for (let k = 0; k < 40; k++) {
      typed.push(`intro${k}`);
      truth.push(-1);
    }
    for (let j = 0; j < asr.length; j++) {
      if (j >= 5000 && j < 5300) continue;
      const x = r();
      if (x < 0.05) continue;
      if (x < 0.1) {
        typed.push(`anders${j}`);
        truth.push(-1);
        continue;
      }
      if (x < 0.13) {
        typed.push("[uhm]");
        truth.push(-1);
      }
      typed.push(asr[j]);
      truth.push(j);
    }
    const started = performance.now();
    const m = alignWords(typed, asr);
    const ms = performance.now() - started;
    expect(ms).toBeLessThan(3000);
    let same = 0;
    let right = 0;
    let wrong = 0;
    for (let i = 0; i < typed.length; i++) {
      if (truth[i] < 0) {
        if (m[i] >= 0 && !typed[i].startsWith("anders")) wrong++;
        continue;
      }
      same++;
      if (m[i] === truth[i]) right++;
      else if (m[i] >= 0) wrong++;
    }
    expect(right / same).toBeGreaterThan(0.97);
    expect(wrong / typed.length).toBeLessThan(0.01);
  });
});

describe("repetitive text", () => {
  it("still matches two versions of a text that repeats itself", () => {
    const block = "ja ik denk dat het goed gaat maar soms is het druk op het werk".split(" ");
    const b = Array.from({ length: 60 }, () => block).flat();
    // The other version: the same, with a word left out now and then and labels in between.
    const a: string[] = [];
    b.forEach((word, j) => {
      if (j % 97 === 5) return;
      if (j % 40 === 0) a.push("Spreker", "1:");
      a.push(word);
    });
    const m = alignWords(a, b);
    let words = 0;
    let found = 0;
    a.forEach((x, i) => {
      if (x === "Spreker" || x === "1:") return;
      words++;
      if (m[i] >= 0 && b[m[i]] === x) found++;
    });
    expect(found / words).toBeGreaterThan(0.95);
  });
});

describe("times", () => {
  const times = [
    { s: 1, e: 1.4 },
    { s: 1.5, e: 2 },
    { s: 4, e: 4.5 },
  ];

  it("takes matched words' times and shares the gaps between the others", () => {
    const words = ["a", "bb", "cc", "dddd", "e"];
    const match = Int32Array.from([0, -1, -1, 1, 2]);
    const t = timesFor(words, match, [times[0], times[1], times[2]]);
    expect(t[0]).toEqual({ s: 1, e: 1.4 });
    // "bb" and "cc" share 1.4 to 1.5, by length.
    expect(t[1].s).toBeCloseTo(1.4);
    expect(t[1].e).toBeCloseTo(1.45);
    expect(t[2].e).toBeCloseTo(1.5);
    expect(t[3]).toEqual({ s: 1.5, e: 2 });
  });

  it("gives words before the first and after the last match a usual pace", () => {
    const t = timesFor(["x", "y", "a", "z"], Int32Array.from([-1, -1, 1, -1]), times, 0.3);
    expect(t[0].s).toBeCloseTo(0.9);
    expect(t[1].e).toBeCloseTo(1.5);
    expect(t[3]).toEqual({ s: 2, e: 2.3 });
  });

  it("never goes below zero at the start", () => {
    const t = timesFor(["x", "y", "a"], Int32Array.from([-1, -1, 0]), [{ s: 0.2, e: 0.5 }], 0.35);
    expect(t[0].s).toBeGreaterThanOrEqual(0);
  });

  it("moves times from one clock to the other through known words", () => {
    const f = clockMap(
      [
        { s: 0, e: 0.4 },
        { s: 0.4, e: 0.8 },
        { s: 10, e: 10.4 },
      ],
      [
        { s: 5, e: 5.3 },
        { s: 5.3, e: 5.9 },
        { s: 20, e: 20.5 },
      ],
    );
    expect(f(0)).toBe(5);
    expect(f(0.4)).toBeCloseTo(5.3);
    expect(f(5.4)).toBeCloseTo(5.9 + ((5.4 - 0.8) / (10 - 0.8)) * (20 - 5.9));
    expect(f(11)).toBeCloseTo(21.1);
    // Extrapolating before the first anchor never yields a negative timestamp.
    const clamped = clockMap([{ s: 10, e: 11 }], [{ s: 2, e: 3 }]);
    expect(clamped(0)).toBe(0);
  });
});

describe("times around a passage the typed text leaves out", () => {
  it("keeps unmatched words next to their side of a long gap", () => {
    const times = [
      { s: 10, e: 10.3 },
      { s: 200, e: 200.3 },
    ];
    // "a x | y b": x ends the turn of a, y starts the turn of b, 190 seconds apart.
    const t = timesFor(["a", "x", "y", "b"], Int32Array.from([0, -1, -1, 1]), times, 0.35, [true, false, true, false]);
    expect(t[1].s).toBeCloseTo(10.3);
    expect(t[2].s).toBeCloseTo(200 - 0.35);
    // Without turns, both follow the word before.
    const u = timesFor(["a", "x", "y", "b"], Int32Array.from([0, -1, -1, 1]), times, 0.35);
    expect(u[2].s).toBeCloseTo(10.65);
  });

  it("reserves written silences so unmatched words next to them stay on the right side", () => {
    const times = [
      { s: 10, e: 10.4 },
      { s: 13.4, e: 13.8 },
    ];
    // Short bounded gap: "a [silence 2.5s] x b" keeps x right before b instead of swallowing the silence.
    const afterPause = timesFor(["a", "x", "b"], Int32Array.from([0, -1, 1]), times, 0.35, undefined, [0, 2.5, 0]);
    expect(afterPause[1].s).toBeCloseTo(12.9);
    expect(afterPause[1].e).toBeCloseTo(13.4);
    // Symmetric: "a x [silence 2.5s] b" keeps x right after a.
    const beforePause = timesFor(["a", "x", "b"], Int32Array.from([0, -1, 1]), times, 0.35, undefined, [0, 0, 2.5]);
    expect(beforePause[1].s).toBeCloseTo(10.4);
    expect(beforePause[1].e).toBeCloseTo(10.9);
    // Long gap with a mid-turn silence: "a [silence 4.5s] x b" puts x after the silence, next to b.
    const longTimes = [
      { s: 10, e: 10.4 },
      { s: 25, e: 25.4 },
    ];
    const longAfter = timesFor(["a", "x", "b"], Int32Array.from([0, -1, 1]), longTimes, 0.35, undefined, [0, 4.5, 0]);
    expect(longAfter[1].s).toBeCloseTo(25 - 0.35);
  });
});
