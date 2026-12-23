//! Making a voice unrecognisable in a quote fragment.
//!
//! For the first two the recording is taken apart into what speech is made of (after the WORLD vocoder, Morise et
//! al. 2016): the pitch, the shape of the mouth (the smoothed spectrum, "envelope") and how much
//! of it is breath. A new voice is then built from the envelope; nothing of the recording itself
//! is copied into the result.
//!
//! - [`Disguise::Whisper`]: built from noise only. The pitch and the intonation are not in the
//!   result in any form, so they cannot be brought back.
//! - [`Disguise::Neutral`]: built on a made-up pitch, the same for everyone. As irreversible as
//!   the whisper, and easier to follow.
//! - [`Disguise::Tv`]: the processed voice of television: the recording itself, higher or lower in
//!   pitch and mouth together, with a second voice softly under it. By far the clearest where there
//!   is a room around the speaker, because nothing has to be recognised to rebuild it. It can be
//!   shifted back by who tries.
//!
//! In the first two the speaker's average sound (the timbre, and the microphone) is replaced by
//! that of average speech, what moves along with the pitch is taken out of the sound, and the vocal
//! tract gets another length, so voices end up closer together. What always stays: the words, the
//! pronunciation, the loudness, the tempo and the pauses. Someone who knows the speaker can still
//! recognise those: "cannot be turned back" is not "cannot be recognised".
//!
//! Clear speech comes first: a voice nobody can follow is not used. What was tried and cost too much
//! of it (few bands, a flat bottom, long averaging) is in docs/DEVLOG.md.

use anyhow::{bail, Result};
use rustfft::{num_complex::Complex, Fft, FftPlanner};
use std::sync::Arc;

/// The sample rate the disguise works at (the app's playback audio has it too).
pub const RATE: u32 = 16_000;
const FS: f64 = RATE as f64;
/// Analysis step: 5 ms.
const HOP: usize = 80;
const FFT: usize = 1024;
const BINS: usize = FFT / 2 + 1;
/// The pitch range that is looked for.
const F0_MIN: f64 = 60.0;
const F0_MAX: f64 = 480.0;
/// Pitch that stands in for "none": sets the (short) analysis window and the noise steps.
const F0_NONE: f64 = 500.0;
/// Between a low voice (most men) and a high one (most women).
const MIDDLE: f64 = 160.0;
/// On television a voice below this goes up. A little higher than the middle: going up is followed
/// more easily than going down.
const TV_UP: f64 = 175.0;
/// The envelope keeps this many cepstral numbers in the irreversible voices: no ripple of the
/// harmonics of a voice below 300 Hz fits in it.
const SMOOTH_QUEFRENCY: usize = 52;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Disguise {
    Tv(Direction),
    Neutral,
    Whisper,
}

/// Which way the television voice goes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Direction {
    /// A low voice goes up and a high voice goes down: neither ends up as an ordinary voice of
    /// the other sex, or lower than it can be followed.
    Auto,
    Lower,
    Higher,
}

impl std::str::FromStr for Disguise {
    type Err = anyhow::Error;
    fn from_str(s: &str) -> Result<Self> {
        Ok(match s {
            "tv" => Disguise::Tv(Direction::Auto),
            "tv-low" => Disguise::Tv(Direction::Lower),
            "tv-high" => Disguise::Tv(Direction::Higher),
            "neutral" => Disguise::Neutral,
            "whisper" => Disguise::Whisper,
            _ => bail!("unknown voice: {s}"),
        })
    }
}

// ------------------------------------------------------------------ chance

/// SplitMix64: small, and good enough for noise and for choosing the shifts.
struct Rng(u64);

impl Rng {
    fn new(seed: [u8; 16]) -> Self {
        let half = |b: &[u8]| u64::from_le_bytes(b.try_into().unwrap());
        Rng(half(&seed[..8]) ^ half(&seed[8..]).rotate_left(29))
    }
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
    /// 0..1
    fn unit(&mut self) -> f64 {
        (self.next() >> 11) as f64 / (1u64 << 53) as f64
    }
    fn between(&mut self, a: f64, b: f64) -> f64 {
        a + (b - a) * self.unit()
    }
    fn gauss(&mut self) -> f64 {
        (-2.0 * (1.0 - self.unit()).ln()).sqrt() * (std::f64::consts::TAU * self.unit()).cos()
    }
}

/// A slow, never repeating movement around 0 (about -1..1), one value per analysis step.
fn wander(rng: &mut Rng, frames: usize, period_s: f64) -> Vec<f64> {
    let step = (period_s * FS / HOP as f64).max(1.0);
    let knots: Vec<f64> = (0..(frames as f64 / step) as usize + 3).map(|_| rng.between(-1.0, 1.0)).collect();
    (0..frames)
        .map(|i| {
            let at = i as f64 / step;
            let (k, t) = (at as usize, at.fract());
            let smooth = 0.5 - 0.5 * (std::f64::consts::PI * t).cos();
            knots[k] + (knots[k + 1] - knots[k]) * smooth
        })
        .collect()
}

// ------------------------------------------------------------------ taking apart

struct Spectra {
    fwd: Arc<dyn Fft<f64>>,
    inv: Arc<dyn Fft<f64>>,
    buf: Vec<Complex<f64>>,
}

impl Spectra {
    fn new() -> Self {
        let mut p = FftPlanner::new();
        Spectra { fwd: p.plan_fft_forward(FFT), inv: p.plan_fft_inverse(FFT), buf: vec![Complex::default(); FFT] }
    }

    /// The cepstrum of a (natural) log spectrum of `BINS` values.
    fn cepstrum(&mut self, log: &[f64]) -> Vec<f64> {
        for i in 0..FFT {
            self.buf[i] = Complex::new(log[if i < BINS { i } else { FFT - i }], 0.0);
        }
        self.inv.process(&mut self.buf);
        self.buf.iter().map(|c| c.re / FFT as f64).collect()
    }

    /// Back to a log spectrum.
    fn log_spectrum(&mut self, cepstrum: &[f64]) -> Vec<f64> {
        for (b, c) in self.buf.iter_mut().zip(cepstrum) {
            *b = Complex::new(*c, 0.0);
        }
        self.fwd.process(&mut self.buf);
        self.buf[..BINS].iter().map(|c| c.re).collect()
    }

    /// The log spectrum with only the slow part of its shape kept.
    fn smoothed(&mut self, log: &[f64], keep: usize) -> Vec<f64> {
        let mut c = self.cepstrum(log);
        for (i, v) in c.iter_mut().enumerate() {
            let q = i.min(FFT - i);
            // A short slope at the end, so formants do not ring.
            let from = keep * 3 / 4;
            *v *= if q <= from {
                1.0
            } else if q >= keep {
                0.0
            } else {
                0.5 + 0.5 * (std::f64::consts::PI * (q - from) as f64 / (keep - from) as f64).cos()
            };
        }
        self.log_spectrum(&c)
    }

    /// Minimum-phase spectrum for a log power spectrum.
    fn minimum_phase(&mut self, log_power: &[f64]) -> Vec<Complex<f64>> {
        let half: Vec<f64> = log_power.iter().map(|v| v * 0.5).collect();
        let c = self.cepstrum(&half);
        for (i, b) in self.buf.iter_mut().enumerate() {
            let w = match i {
                0 => 1.0,
                _ if i < FFT / 2 => 2.0,
                _ if i == FFT / 2 => 1.0,
                _ => 0.0,
            };
            *b = Complex::new(c[i] * w, 0.0);
        }
        self.fwd.process(&mut self.buf);
        self.buf.iter().map(|c| c.exp()).collect()
    }
}

/// What was heard in one step of 5 ms.
#[derive(Clone)]
struct Frame {
    /// Hz; 0 without a pitch.
    f0: f64,
    /// Natural log of the power spectrum's envelope.
    env: Vec<f64>,
}

/// The pitch per step, with how regular the voice was (0 = no pitch).
fn pitch(x: &[f64]) -> Vec<(f64, f64)> {
    let frames = x.len() / HOP + 1;
    let (lag_min, lag_max) = ((FS / F0_MAX) as usize, (FS / F0_MIN) as usize + 1);
    const WINDOW: usize = 400;
    let at = |i: isize| if i >= 0 && (i as usize) < x.len() { x[i as usize] } else { 0.0 };
    let loud = {
        let mut p: Vec<f64> = x.chunks(HOP).map(|c| c.iter().map(|v| v * v).sum::<f64>() / c.len() as f64).collect();
        p.sort_by(f64::total_cmp);
        p.get(p.len() * 95 / 100).copied().unwrap_or(0.0)
    };
    // Candidates per step: (lag, cost); the first is always "no pitch".
    let mut states: Vec<Vec<(f64, f64)>> = Vec::with_capacity(frames);
    let mut piece = vec![0f64; WINDOW + lag_max + 2];
    let mut diff = vec![0f64; lag_max + 2];
    for f in 0..frames {
        let from = (f * HOP) as isize - ((WINDOW + lag_max) / 2) as isize;
        for (k, v) in piece.iter_mut().enumerate() {
            *v = at(from + k as isize);
        }
        let power = piece.iter().map(|v| v * v).sum::<f64>() / piece.len() as f64;
        let mut s = vec![(0.0, 0.32)];
        if power > loud * 1e-4 && power > 1e-9 {
            let mut sum = 0.0;
            for lag in 1..=lag_max + 1 {
                let d: f64 = piece[..WINDOW].iter().zip(&piece[lag..lag + WINDOW]).map(|(a, b)| (a - b) * (a - b)).sum();
                sum += d;
                diff[lag] = d * lag as f64 / sum.max(1e-12);
            }
            for lag in lag_min..=lag_max {
                let (a, b, c) = (diff[lag - 1], diff[lag], diff[lag + 1]);
                if b < 0.6 && b <= a && b < c {
                    let bend = a - 2.0 * b + c;
                    let shift = if bend > 1e-9 { (0.5 * (a - c) / bend).clamp(-0.5, 0.5) } else { 0.0 };
                    // A small preference for the shorter period: twice the period fits as well.
                    s.push((lag as f64 + shift, b + 0.04 * (lag as f64 / lag_min as f64).log2()));
                }
            }
            s.sort_by(|p, q| (p.0 > 0.0).cmp(&(q.0 > 0.0)).then(p.1.total_cmp(&q.1)));
            s.truncate(8);
        } else {
            s[0].1 = 0.0;
        }
        states.push(s);
    }
    // The cheapest path: the pitch glides, it does not jump.
    let mut cost: Vec<f64> = states[0].iter().map(|s| s.1).collect();
    let mut back: Vec<Vec<usize>> = vec![vec![0; states[0].len()]];
    for f in 1..frames {
        let mut now = Vec::with_capacity(states[f].len());
        let mut from = Vec::with_capacity(states[f].len());
        for &(lag, c) in &states[f] {
            let (best, k) = states[f - 1]
                .iter()
                .enumerate()
                .map(|(k, &(prev, _))| {
                    let step = match (prev > 0.0, lag > 0.0) {
                        (true, true) => 1.6 * (lag / prev).log2().abs(),
                        (false, false) => 0.0,
                        _ => 0.12,
                    };
                    (cost[k] + step, k)
                })
                .min_by(|a, b| a.0.total_cmp(&b.0))
                .unwrap();
            now.push(best + c);
            from.push(k);
        }
        cost = now;
        back.push(from);
    }
    let mut k = (0..cost.len()).min_by(|&a, &b| cost[a].total_cmp(&cost[b])).unwrap_or(0);
    let mut out = vec![(0.0, 0.0); frames];
    for f in (0..frames).rev() {
        let (lag, c) = states[f][k];
        if lag > 0.0 {
            out[f] = (FS / lag, (1.0 - c).clamp(0.0, 1.0));
        }
        k = back[f][k];
    }
    creak(x, loud, &mut out);
    out
}

/// Where no pitch was found, look for a creaking voice: 28 to 60 pulses a second, as many voices do
/// at the end of a sentence. Taken for breath, its pulses would stay audible one by one.
fn creak(x: &[f64], loud: f64, out: &mut [(f64, f64)]) {
    const WINDOW: usize = 1120;
    let (short, long) = ((FS / F0_MIN) as usize - 10, (FS / 28.0) as usize);
    let at = |i: isize| if i >= 0 && (i as usize) < x.len() { x[i as usize] } else { 0.0 };
    let mut piece = vec![0f64; WINDOW + long + 1];
    let mut found: Vec<(f64, f64)> = vec![(0.0, 0.0); out.len()];
    for (f, slot) in found.iter_mut().enumerate() {
        if out[f].0 > 0.0 {
            continue;
        }
        let from = (f * HOP) as isize - ((WINDOW + long) / 2) as isize;
        for (k, v) in piece.iter_mut().enumerate() {
            *v = at(from + k as isize);
        }
        if piece.iter().map(|v| v * v).sum::<f64>() / piece.len() as f64 <= loud * 1e-3 {
            continue;
        }
        let (mut sum, mut best) = (0.0, (0.0, 0.4));
        for lag in 1..=long {
            let d: f64 = piece[..WINDOW].iter().zip(&piece[lag..lag + WINDOW]).map(|(a, b)| (a - b) * (a - b)).sum();
            sum += d;
            let normal = d * lag as f64 / sum.max(1e-12);
            if lag >= short && normal < best.1 {
                best = (lag as f64, normal);
            }
        }
        if best.0 > 0.0 {
            *slot = (FS / best.0, 1.0 - best.1);
        }
    }
    // At least 40 ms on end: a click is not a voice.
    let mut f = 0;
    while f < found.len() {
        let end = (f..found.len()).find(|&i| found[i].0 == 0.0).unwrap_or(found.len());
        if end - f >= 8 {
            out[f..end].copy_from_slice(&found[f..end]);
        }
        f = end + 1;
    }
}

/// The pitch (Hz, 0 = none) every 5 ms: for measuring what a disguise leaves of it.
pub fn pitch_of(samples: &[f32]) -> Vec<f64> {
    pitch(&samples.iter().map(|v| *v as f64).collect::<Vec<_>>()).into_iter().map(|p| p.0).collect()
}

/// The spectrum's envelope around sample `centre`, free of the harmonics of `f0` (CheapTrick).
fn envelope(x: &[f64], centre: usize, f0: f64, s: &mut Spectra) -> Vec<f64> {
    let half = (1.5 * FS / f0).round() as isize;
    let at = |i: isize| if i >= 0 && (i as usize) < x.len() { x[i as usize] } else { 0.0 };
    let window: Vec<f64> = (-half..=half).map(|i| 0.5 + 0.5 * (std::f64::consts::PI * i as f64 / (1.5 * FS / f0)).cos()).collect();
    let norm = window.iter().map(|w| w * w).sum::<f64>().sqrt();
    let mut piece: Vec<f64> = (-half..=half).zip(&window).map(|(i, w)| at(centre as isize + i) * w / norm).collect();
    // Without the offset, or it leaks into the lowest harmonic.
    let (sum, weight) = (piece.iter().sum::<f64>(), window.iter().sum::<f64>());
    for (p, w) in piece.iter_mut().zip(&window) {
        *p -= sum * w / weight;
    }
    for (i, b) in s.buf.iter_mut().enumerate() {
        *b = Complex::new(piece.get(i).copied().unwrap_or(0.0), 0.0);
    }
    s.fwd.process(&mut s.buf);
    let mut power: Vec<f64> = s.buf[..BINS].iter().map(|c| c.norm_sqr()).collect();
    let bin = FS / FFT as f64;
    // Below the pitch there is nothing to measure: mirror what is above it.
    let turn = (f0 / bin).round() as usize;
    let mirrored: Vec<f64> = (0..=turn.min(BINS - 1)).map(|i| power[(turn - i).min(BINS - 1)]).collect();
    for (p, m) in power.iter_mut().zip(&mirrored) {
        *p += m;
    }
    // Average over two thirds of the distance between harmonics.
    let reach = f0 / 3.0 / bin;
    let mut total = vec![0f64; BINS + 1];
    for i in 0..BINS {
        total[i + 1] = total[i] + power[i];
    }
    let upto = |pos: f64| {
        // The running sum at a fractional position; mirrored at both ends.
        let p = pos.clamp(0.0, BINS as f64);
        let k = (p as usize).min(BINS - 1);
        total[k] + (total[k + 1] - total[k]) * (p - k as f64)
    };
    let log: Vec<f64> = (0..BINS)
        .map(|i| {
            let (a, b) = ((i as f64 + 0.5 - reach).max(0.0), (i as f64 + 0.5 + reach).min(BINS as f64));
            ((upto(b) - upto(a)) / (b - a).max(1e-9) + 1e-14).ln()
        })
        .collect();
    // Take the last ripple of the harmonics out, and undo the widening.
    let mut c = s.cepstrum(&log);
    for (i, v) in c.iter_mut().enumerate().skip(1) {
        let q = i.min(FFT - i) as f64 / FS;
        let arg = std::f64::consts::PI * f0 * q;
        *v *= arg.sin() / arg * (1.18 - 0.18 * (2.0 * arg).cos());
    }
    s.log_spectrum(&c)
}

fn take_apart(x: &[f64], s: &mut Spectra) -> Vec<Frame> {
    pitch(x)
        .into_iter()
        .enumerate()
        .map(|(f, (f0, _))| Frame { f0, env: envelope(x, f * HOP, if f0 > 0.0 { f0.max(65.0) } else { F0_NONE }, s) })
        .collect()
}

/// Take the steady background (a fan, the room, hiss) out of the envelopes. A whisper is noise
/// itself: the noise of the room would be whispered along with it. It also gives away the place.
fn without_background(frames: &mut [Frame], s: &mut Spectra) {
    if frames.len() < 60 {
        return;
    }
    // Per band, what is there in the quietest tenth of the time.
    let mut floor: Vec<f64> = (0..BINS)
        .map(|k| {
            let mut v: Vec<f64> = frames.iter().map(|f| f.env[k]).collect();
            let at = v.len() / 10;
            *v.select_nth_unstable_by(at, f64::total_cmp).1
        })
        .collect();
    floor = s.smoothed(&floor, 40);
    for f in frames.iter_mut() {
        for (e, n) in f.env.iter_mut().zip(&floor) {
            *e += (1.0 - (n - *e).exp()).max(0.01).ln();
        }
    }
    // What is left between the words goes down further: the voices are made evenly loud afterwards,
    // which would lift it again. The softest sounds of speech are within 40 dB of its loudest moments.
    let loudness = |f: &Frame| f.env.iter().map(|e| e.exp()).sum::<f64>().max(1e-14).ln();
    const DB: f64 = std::f64::consts::LN_10 / 10.0;
    let mut all: Vec<f64> = frames.iter().map(loudness).collect();
    let top = all.iter().copied().fold(f64::MIN, f64::max);
    all.retain(|l| *l >= top - 30.0 * DB);
    all.sort_by(f64::total_cmp);
    let loud = all[all.len() * 9 / 10];
    for f in frames.iter_mut() {
        let under = (loud - loudness(f)) / DB - 40.0;
        if under > 0.0 {
            f.env.iter_mut().for_each(|e| *e -= under.min(25.0) * DB);
        }
    }
}

// ------------------------------------------------------------------ putting together

/// One new voice: per step a pitch (0 = breath only), and how the envelope is changed.
struct Voice {
    f0: Vec<f64>,
    env: Vec<Vec<f64>>,
    /// Share of the power that is breath, per step, at the bottom and the top of the spectrum.
    breath: Vec<(f64, f64)>,
}

/// Build sound from pitch pulses and noise, both shaped by the envelope.
fn put_together(v: &Voice, len: usize, rng: &mut Rng, s: &mut Spectra) -> Vec<f64> {
    let mut out = vec![0f64; len + FFT];
    let frames = v.f0.len();
    let mut at = 0f64;
    while (at as usize) < len {
        let pos = at / HOP as f64;
        let i = (pos as usize).min(frames - 1);
        let j = (i + 1).min(frames - 1);
        let t = pos - i as f64;
        let near = if t < 0.5 { i } else { j };
        let f0 = match (v.f0[i] > 0.0, v.f0[j] > 0.0) {
            (true, true) => v.f0[i] + (v.f0[j] - v.f0[i]) * t.min(1.0),
            _ => v.f0[near],
        };
        let step = FS / if f0 > 0.0 { f0 } else { F0_NONE };
        let start = at as usize;
        let count = ((at + step) as usize - start).max(1);
        let env: Vec<f64> = v.env[i].iter().zip(&v.env[j]).map(|(a, b)| a + (b - a) * t.min(1.0)).collect();
        let (low, high) = v.breath[near];
        let share = |k: usize| {
            if f0 <= 0.0 {
                return 1.0;
            }
            // Breath takes over between 2.5 and 7 kHz.
            let hz = k as f64 * FS / FFT as f64;
            let up = ((hz - 2500.0) / 4500.0).clamp(0.0, 1.0);
            (low + (high - low) * up).clamp(1e-4, 1.0)
        };
        // The breath of this step: noise through the envelope.
        let noisy: Vec<f64> = env.iter().enumerate().map(|(k, e)| e + share(k).ln()).collect();
        let shape = s.minimum_phase(&noisy);
        for (k, b) in s.buf.iter_mut().enumerate() {
            *b = Complex::new(if k < count { rng.gauss() } else { 0.0 }, 0.0);
        }
        s.fwd.process(&mut s.buf);
        for (b, h) in s.buf.iter_mut().zip(&shape) {
            *b *= h;
        }
        s.inv.process(&mut s.buf);
        for (o, b) in out[start..].iter_mut().zip(&s.buf) {
            *o += b.re / FFT as f64;
        }
        if f0 > 0.0 {
            // The pulse, at its exact place between two samples.
            let voiced: Vec<f64> = env.iter().enumerate().map(|(k, e)| e + (1.0 - share(k)).max(1e-6).ln()).collect();
            let shape = s.minimum_phase(&voiced);
            let late = at.fract();
            for (k, h) in shape.iter().enumerate() {
                let signed = if k <= FFT / 2 { k as f64 } else { k as f64 - FFT as f64 };
                let turn = -std::f64::consts::TAU * signed * late / FFT as f64;
                s.buf[k] = if k == FFT / 2 { Complex::new(h.re, 0.0) } else { h * Complex::from_polar(1.0, turn) };
            }
            s.inv.process(&mut s.buf);
            let gain = step.sqrt() / FFT as f64;
            for (o, b) in out[start..].iter_mut().zip(&s.buf) {
                *o += b.re * gain;
            }
        }
        at += step;
    }
    out.truncate(len);
    out
}

/// The envelope of a vocal tract `ratio` times as short (above 1: smaller, brighter); `bend` moves
/// the lower and the upper half apart (0 = not).
fn reshaped(env: &[f64], ratio: f64, bend: f64) -> Vec<f64> {
    let last = (BINS - 1) as f64;
    // Straight up to 85%, then bent to meet at the top.
    let knee = 0.85 * last * ratio.min(1.0);
    let source = knee / ratio;
    (0..BINS)
        .map(|i| {
            let i = i as f64;
            let p = if i <= knee { i / ratio } else { source + (i - knee) * (last - source) / (last - knee) };
            let p = (p + bend * last / 6.0 * (std::f64::consts::PI * 2.0 * p / last).sin()).clamp(0.0, last);
            let k = (p as usize).min(BINS - 2);
            env[k] + (env[k + 1] - env[k]) * (p - k as f64)
        })
        .collect()
}

/// The long-term spectrum of average speech (after Byrne et al. 1994), natural log of power.
fn average_speech(i: usize) -> f64 {
    let hz = (i as f64 * FS / FFT as f64).max(20.0);
    let above = (hz / 500.0).log2().max(0.0) * -7.0;
    let below = (hz / 110.0).log2().min(0.0) * 12.0;
    (above + below) * std::f64::consts::LN_10 / 10.0
}

/// The middle value of the pitch where there is one.
fn middle_pitch(frames: &[Frame]) -> Option<f64> {
    let mut v: Vec<f64> = frames.iter().map(|f| f.f0).filter(|f| *f > 0.0).collect();
    // Less than 0.2 s of voice says nothing.
    if v.len() < 40 {
        return None;
    }
    v.sort_by(f64::total_cmp);
    Some(v[v.len() / 2])
}

/// The middle pitch of whoever speaks, per step. A fragment often has two people in it (a question
/// and the answer): when it clearly holds a low and a high voice, each step gets its own.
fn registers(frames: &[Frame]) -> Vec<f64> {
    let Some(all) = middle_pitch(frames) else { return vec![0.0; frames.len()] };
    // Stretches between pauses of 0.2 s or more.
    let mut parts: Vec<(usize, usize, f64, usize)> = Vec::new();
    let (mut from, mut quiet) = (0, 0);
    let mut close = |a: usize, b: usize| {
        let mut v: Vec<f64> = frames[a..b].iter().map(|f| f.f0).filter(|f| *f > 0.0).collect();
        v.sort_by(f64::total_cmp);
        parts.push((a, b, v.get(v.len() / 2).copied().unwrap_or(0.0), v.len()));
    };
    for (i, f) in frames.iter().enumerate() {
        quiet = if f.f0 > 0.0 { 0 } else { quiet + 1 };
        if quiet == 40 {
            close(from, i + 1);
            from = i + 1;
        }
    }
    close(from, frames.len());
    let sure: Vec<(f64, usize)> = parts.iter().filter(|p| p.3 >= 25).map(|p| (p.2.log2(), p.3)).collect();
    if sure.len() < 2 {
        return vec![all; frames.len()];
    }
    let (mut low, mut high) = sure.iter().fold((f64::MAX, f64::MIN), |(a, b), p| (a.min(p.0), b.max(p.0)));
    let mut weight = (0usize, 0usize);
    for _ in 0..12 {
        let mut sums = ((0.0, 0usize), (0.0, 0usize));
        for &(p, n) in &sure {
            let to = if (p - low).abs() <= (p - high).abs() { &mut sums.0 } else { &mut sums.1 };
            to.0 += p * n as f64;
            to.1 += n;
        }
        if sums.0 .1 == 0 || sums.1 .1 == 0 {
            return vec![all; frames.len()];
        }
        (low, high) = (sums.0 .0 / sums.0 .1 as f64, sums.1 .0 / sums.1 .1 as f64);
        weight = (sums.0 .1, sums.1 .1);
    }
    // Half an octave apart and each at least a second of voice, or it is one lively speaker.
    if high - low < 0.5 || weight.0.min(weight.1) < 200 {
        return vec![all; frames.len()];
    }
    let mut out = vec![0.0; frames.len()];
    let mut last = None;
    for &(a, b, mid, n) in &parts {
        if n >= 15 {
            let p = mid.log2();
            last = Some(if (p - low).abs() <= (p - high).abs() { low.exp2() } else { high.exp2() });
        }
        out[a..b].fill(last.unwrap_or(0.0));
    }
    // What came before the first clear stretch.
    let first = out.iter().copied().find(|v| *v > 0.0).unwrap_or(all);
    out.iter_mut().take_while(|v| **v == 0.0).for_each(|v| *v = first);
    out
}

/// Average over neighbouring steps, so nothing as fast as the pitch is left in the loudness: over
/// two periods of a slow (creaking) voice, and 10 ms of any other. Sounds without a voice (p, t, s)
/// have no pitch to hide, and live by their sudden start: those stay as they are.
fn calmed(env: Vec<Vec<f64>>, frames: &[Frame]) -> Vec<Vec<f64>> {
    let n = env.len();
    let steps = FS / HOP as f64;
    let own: Vec<usize> = frames.iter().map(|f| if f.f0 > 0.0 { ((steps / f.f0).ceil() as usize).saturating_sub(1).max(1) } else { 0 }).collect();
    (0..n)
        .map(|i| {
            // Also just beside a slow stretch.
            let near = own[i.saturating_sub(4)..(i + 5).min(n)].iter().copied().max().unwrap_or(0);
            let reach = if near > 2 { near } else { own[i] };
            let (a, b) = (i.saturating_sub(reach), (i + reach + 1).min(n));
            let mut sum = vec![0f64; BINS];
            let mut total = 0.0;
            for (k, e) in env[a..b].iter().enumerate() {
                let w = 1.0 - (a + k).abs_diff(i) as f64 / (reach + 1) as f64;
                total += w;
                for (o, v) in sum.iter_mut().zip(e) {
                    *o += w * v;
                }
            }
            sum.iter_mut().for_each(|v| *v /= total);
            sum
        })
        .collect()
}

/// How far every step's envelope must move to have average speech as its long-term spectrum.
fn towards_average(frames: &[Frame], s: &mut Spectra) -> Vec<f64> {
    let mut power = vec![0f64; BINS];
    let mut n = 0usize;
    for f in frames.iter().filter(|f| f.f0 > 0.0) {
        n += 1;
        for (p, e) in power.iter_mut().zip(&f.env) {
            *p += e.exp();
        }
    }
    if n < 40 {
        return vec![0.0; BINS];
    }
    let log: Vec<f64> = power.iter().map(|p| (p / n as f64 + 1e-14).ln()).collect();
    // Its broad shape only: the finer one is what was said.
    let broad = s.smoothed(&log, 14);
    let mut move_by: Vec<f64> = broad.iter().enumerate().map(|(i, b)| average_speech(i) - b).collect();
    // Around the level it had, and never lifting a silent band by more than 24 dB.
    let mean = move_by[6..260].iter().sum::<f64>() / 254.0;
    move_by.iter_mut().for_each(|v| *v = (*v - mean).clamp(-5.5, 5.5));
    move_by
}

/// Second-order filter (RBJ cookbook), for the band limits.
fn pass(x: &mut [f64], hz: f64, high: bool) {
    let w = std::f64::consts::TAU * hz / FS;
    let (sin, cos) = w.sin_cos();
    let alpha = sin / (2.0 * std::f64::consts::FRAC_1_SQRT_2);
    let (b0, b1) = if high { ((1.0 + cos) / 2.0, -(1.0 + cos)) } else { ((1.0 - cos) / 2.0, 1.0 - cos) };
    let (a0, a1, a2) = (1.0 + alpha, -2.0 * cos, 1.0 - alpha);
    let (mut x1, mut x2, mut y1, mut y2) = (0.0, 0.0, 0.0, 0.0);
    for v in x.iter_mut() {
        let y = (b0 * *v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2) / a0;
        (x2, x1, y2, y1) = (x1, *v, y1, y);
        *v = y;
    }
}

/// How loud the louder parts of the speech are. Only what is within 30 dB of the loudest moment
/// counts: in a short quote with a wide margin most of the fragment is pause.
fn speech_level(x: &[f64]) -> f64 {
    let mut power: Vec<f64> = x.chunks(HOP * 4).map(|c| c.iter().map(|v| v * v).sum::<f64>() / c.len() as f64).collect();
    let top = power.iter().copied().fold(0.0, f64::max);
    power.retain(|p| *p >= top * 1e-3);
    power.sort_by(f64::total_cmp);
    power.get(power.len() * 9 / 10).copied().unwrap_or(0.0).sqrt()
}

/// Even out the loudness and bring it to a set level, without going over full scale.
fn level(x: &mut [f64], squeeze: f64) {
    let (attack, release) = ((-1.0 / (0.004 * FS)).exp(), (-1.0 / (0.12 * FS)).exp());
    let speech = speech_level(x);
    // Nothing but digital silence: not to be blown up to speech.
    if speech < 1e-5 {
        x.fill(0.0);
        return;
    }
    let mut env = 0f64;
    for v in x.iter_mut() {
        let a = v.abs() / speech;
        env = if a > env { attack * env + (1.0 - attack) * a } else { release * env + (1.0 - release) * a };
        // Louder than half the usual level is held back; what is softer keeps its distance.
        let gain = if env > 0.5 { (env / 0.5).powf(-squeeze) } else { 1.0 };
        *v = *v / speech * gain;
    }
    let speech = speech_level(x).max(1e-9);
    for v in x.iter_mut() {
        // -15 dBFS for the louder parts; the peaks bend instead of breaking.
        let y = *v * 0.18 / speech;
        *v = if y.abs() <= 0.6 { y } else { y.signum() * (0.6 + 0.35 * ((y.abs() - 0.6) / 0.35).tanh()) };
    }
}

// ------------------------------------------------------------------ the voices

/// Take out of the envelopes what moves along with the pitch. With a high voice the harmonics are so
/// far apart that the envelope follows them up and down, most of all at the bottom, and stress makes
/// a voice higher and louder at once: a trace of the melody. The pitch is known here, so exactly the
/// part of every band that goes with it (straight or bent) is taken off; the vowels stay.
fn without_melody(frames: &mut [Frame], own: &[f64]) {
    let mut voices: Vec<f64> = own.to_vec();
    voices.sort_by(f64::total_cmp);
    voices.dedup();
    for voice in voices {
        let at: Vec<usize> = (0..frames.len()).filter(|&i| own[i] == voice && frames[i].f0 > 0.0).collect();
        if at.len() < 40 {
            continue;
        }
        let n = at.len() as f64;
        let centre = |v: &mut Vec<f64>| {
            let m = v.iter().sum::<f64>() / n;
            v.iter_mut().for_each(|x| *x -= m);
        };
        let dot = |a: &[f64], b: &[f64]| a.iter().zip(b).map(|(x, y)| x * y).sum::<f64>();
        // The melody and its square, at right angles.
        let mut line: Vec<f64> = at.iter().map(|&i| frames[i].f0.ln()).collect();
        centre(&mut line);
        let mut bent: Vec<f64> = line.iter().map(|x| x * x).collect();
        centre(&mut bent);
        let size = dot(&line, &line).max(1e-9);
        let lean = dot(&bent, &line) / size;
        bent.iter_mut().zip(&line).for_each(|(b, l)| *b -= lean * l);
        for basis in [line, bent] {
            // A flat voice has no melody to take out.
            let size = dot(&basis, &basis) + n * 1e-5;
            for b in 0..BINS {
                // Up to 1.6 kHz, then less and less: above that there are always several harmonics.
                let part = ((2240.0 - b as f64 * FS / FFT as f64) / 640.0).clamp(0.0, 1.0);
                if part == 0.0 {
                    break;
                }
                let along = at.iter().zip(&basis).map(|(&i, x)| frames[i].env[b] * x).sum::<f64>() / size * part;
                for (&i, x) in at.iter().zip(&basis) {
                    frames[i].env[b] -= along * x;
                }
            }
        }
    }
}

/// The hills of the envelope a little higher and its valleys a little deeper: vowels are told apart
/// by their hills, and a whisper has only those.
fn sharpened(env: &[f64], s: &mut Spectra) -> Vec<f64> {
    let broad = s.smoothed(env, 5);
    env.iter().zip(&broad).map(|(e, b)| b + (e - b) * 1.2).collect()
}

fn whisper(frames: &[Frame], len: usize, rng: &mut Rng, s: &mut Spectra) -> Vec<f64> {
    let shift = towards_average(frames, s);
    let own = registers(frames);
    let tract = Tract::new(rng);
    let env: Vec<Vec<f64>> = frames
        .iter()
        .zip(&own)
        .map(|(f, own)| {
            let moved: Vec<f64> = f.env.iter().zip(&shift).map(|(e, m)| e + m).collect();
            let smooth = s.smoothed(&moved, SMOOTH_QUEFRENCY);
            let smooth = sharpened(&smooth, s);
            let mut env = tract.apply(&smooth, *own);
            if f.f0 > 0.0 {
                // A whispered vowel has less at the bottom and more at the top than a voiced one.
                for (i, e) in env.iter_mut().enumerate() {
                    let hz = i as f64 * FS / FFT as f64;
                    let db = 3.0 * (hz.max(100.0) / 700.0).log2().clamp(-2.5, 1.5);
                    *e += db * std::f64::consts::LN_10 / 10.0;
                }
            }
            env
        })
        .collect();
    let n = frames.len();
    let v = Voice { f0: vec![0.0; n], env: calmed(env, frames), breath: vec![(1.0, 1.0); n] };
    let mut out = put_together(&v, len, rng, s);
    pass(&mut out, 180.0, true);
    level(&mut out, 0.35);
    out
}

/// The vocal tract the irreversible voices get: shorter for a low voice, longer for a high one, so
/// men and women pass each other and nobody keeps their own, while the vowels stay those of a
/// person. Never close to 1, and bent by a random amount, so there is no single number to turn it
/// back with.
struct Tract {
    jitter: f64,
    bend: f64,
}

impl Tract {
    fn new(rng: &mut Rng) -> Self {
        let bend = rng.between(0.06, 0.15) * if rng.unit() < 0.5 { -1.0 } else { 1.0 };
        Tract { jitter: rng.between(0.97, 1.03), bend }
    }
    fn apply(&self, env: &[f64], own: f64) -> Vec<f64> {
        reshaped(env, self.jitter * if own < MIDDLE { 1.16 } else { 0.86 }, self.bend)
    }
}

/// How much louder or softer than its middle the voice is, slowly: about -1..1 per step.
fn stress(env: &[Vec<f64>], frames: &[Frame]) -> Vec<f64> {
    let loud: Vec<f64> = env.iter().map(|e| e.iter().map(|v| v.exp()).sum::<f64>().max(1e-14).ln()).collect();
    let mut voiced: Vec<f64> = loud.iter().zip(frames).filter(|(_, f)| f.f0 > 0.0).map(|(l, _)| *l).collect();
    voiced.sort_by(f64::total_cmp);
    let middle = voiced.get(voiced.len() * 6 / 10).copied().unwrap_or(0.0);
    // 10 dB is a full step; averaged over an eighth of a second, about a syllable.
    let steps: Vec<f64> = loud.iter().map(|l| ((l - middle) / std::f64::consts::LN_10).clamp(-1.0, 1.0)).collect();
    (0..steps.len())
        .map(|i| {
            let near = &steps[i.saturating_sub(12)..(i + 13).min(steps.len())];
            near.iter().sum::<f64>() / near.len() as f64
        })
        .collect()
}

fn neutral(frames: &[Frame], len: usize, rng: &mut Rng, s: &mut Spectra) -> Vec<f64> {
    let shift = towards_average(frames, s);
    let own = registers(frames);
    let tract = Tract::new(rng);
    let env: Vec<Vec<f64>> = frames
        .iter()
        .zip(&own)
        .map(|(f, own)| {
            let moved: Vec<f64> = f.env.iter().zip(&shift).map(|(e, m)| e + m).collect();
            let smooth = s.smoothed(&moved, SMOOTH_QUEFRENCY);
            tract.apply(&smooth, *own)
        })
        .collect();
    // A made-up melody: every phrase falls a little, it wanders, and it goes up where the speech is
    // louder, or no word has stress. That loudness is in the result anyway; the pitch of the recording
    // is used for nothing but where there is voice.
    let stress = stress(&env, frames);
    let base = 150.0 * rng.between(0.96, 1.04);
    // A low and a high voice in one fragment: a question and its answer stay two people. Which of
    // them gets the higher pitch is chance.
    let two = own.iter().any(|v| (v - own[0]).abs() > 1.0);
    let apart = if rng.unit() < 0.5 { 1.16 } else { 1.0 / 1.16 };
    let height = |own: f64| if !two { base } else if own < MIDDLE { base * apart } else { base / apart };
    let drift = wander(rng, frames.len(), 0.7);
    let mut into = 0usize;
    let mut quiet = 0usize;
    let f0 = frames
        .iter()
        .zip(drift.iter().zip(&own).zip(&stress))
        .map(|(f, ((d, own), stress))| {
            quiet = if f.f0 > 0.0 { 0 } else { quiet + 1 };
            if quiet > 60 {
                into = 0;
            }
            into += 1;
            let fall = 1.07 - 0.17 * (into as f64 / 500.0).min(1.0);
            if f.f0 > 0.0 {
                height(*own) * fall * (1.0 + 0.05 * d) * (0.15 * stress).exp()
            } else {
                0.0
            }
        })
        .collect();
    let v = Voice { f0, env: calmed(env, frames), breath: vec![(0.03, 0.4); frames.len()] };
    let mut out = put_together(&v, len, rng, s);
    pass(&mut out, 90.0, true);
    level(&mut out, 0.3);
    out
}

/// The recording itself, `speed(i)` times as high in pitch and mouth at sample `i`, at its own pace:
/// stretched first (by joining pieces where they fit best, WSOLA), then played that much faster.
fn shifted(x: &[f64], speed: &[f64]) -> Vec<f64> {
    const PIECE: usize = 640;
    const STEP: usize = PIECE / 2;
    const SEEK: isize = 160;
    let n = x.len();
    if n < 2 * PIECE {
        return x.to_vec();
    }
    // Where sample i of the result is read in the stretched sound.
    let mut read = Vec::with_capacity(n);
    let mut at = 0f64;
    for s in speed {
        read.push(at);
        at += s;
    }
    let long = at as usize + PIECE;
    let sound = |i: isize| if i >= 0 && (i as usize) < n { x[i as usize] } else { 0.0 };
    let window: Vec<f64> = (0..PIECE).map(|i| 0.5 - 0.5 * (std::f64::consts::TAU * i as f64 / PIECE as f64).cos()).collect();
    let mut wide = vec![0f64; long + PIECE];
    let mut source = 0usize;
    let mut last: Option<isize> = None;
    let mut to = 0usize;
    while to < long {
        // The moment of the recording that belongs here.
        while source + 1 < n && read[source] < to as f64 {
            source += 1;
        }
        let want = source as isize;
        let from = match last {
            None => want,
            Some(last) => {
                // What would have followed the last piece; the best fit near the right moment.
                let next = last + STEP as isize;
                let mut best = (f64::MIN, want);
                for d in (-SEEK..=SEEK).step_by(2) {
                    let (mut dot, mut size) = (0.0, 1e-9);
                    for k in (0..STEP as isize).step_by(2) {
                        let (a, b) = (sound(next + k), sound(want + d + k));
                        dot += a * b;
                        size += b * b;
                    }
                    let fit = dot / size.sqrt();
                    if fit > best.0 {
                        best = (fit, want + d);
                    }
                }
                best.1
            }
        };
        for (k, w) in window.iter().enumerate() {
            wide[to + k] += w * sound(from + k as isize);
        }
        last = Some(from);
        to += STEP;
    }
    // Read faster or slower, between the samples (Catmull-Rom). When it goes up, what would come out
    // above the highest tone is taken off first.
    let fastest = speed.iter().copied().fold(1.0, f64::max);
    if fastest > 1.02 {
        for _ in 0..2 {
            pass(&mut wide, 7600.0 / fastest, false);
        }
    }
    read.iter()
        .map(|p| {
            let k = *p as usize;
            let t = p - k as f64;
            let g = |i: isize| wide.get((k as isize + i).max(0) as usize).copied().unwrap_or(0.0);
            let (a, b, c, d) = (g(-1), g(0), g(1), g(2));
            b + 0.5 * t * (c - a + t * (2.0 * a - 5.0 * b + 4.0 * c - d + t * (3.0 * (b - c) + d - a)))
        })
        .collect()
}

/// The television voice is the recording itself, shifted: rebuilding it, as the other two are, costs
/// too much of the words when there is a room around them.
fn tv(x: &[f64], frames: &[Frame], direction: Direction, rng: &mut Rng) -> Vec<f64> {
    let own = registers(frames);
    let pick = rng.between(-1.0, 1.0);
    let sway = wander(rng, frames.len(), 1.3);
    let ratio = |own: f64| {
        let up = match direction {
            Direction::Auto => own < TV_UP,
            Direction::Higher => true,
            Direction::Lower => false,
        };
        if up { 1.25 + 0.04 * pick } else { 0.82 - 0.02 * pick }
    };
    let speed = |scale: f64| -> Vec<f64> {
        (0..x.len())
            .map(|i| {
                let f = (i / HOP).min(frames.len() - 1);
                ratio(own[f]) * scale * (1.0 + 0.012 * sway[f])
            })
            .collect()
    };
    let mut out = shifted(x, &speed(1.0));
    // The second voice that makes it sound processed: a fourth lower, soft.
    for (o, u) in out.iter_mut().zip(shifted(x, &speed(0.75))) {
        *o += 0.15 * u;
    }
    pass(&mut out, 130.0, true);
    level(&mut out, 0.45);
    out
}

/// The fragment `samples` (one channel at [`RATE`]) in a disguised voice, equally long. `seed`
/// decides the shifts: a new one for every fragment, and it is not kept.
pub fn disguise(samples: &[f32], how: Disguise, seed: [u8; 16]) -> Vec<f32> {
    if samples.is_empty() {
        return Vec::new();
    }
    let mut x: Vec<f64> = samples.iter().map(|v| if v.is_finite() { *v as f64 } else { 0.0 }).collect();
    pass(&mut x, 55.0, true);
    let mut rng = Rng::new(seed);
    let mut s = Spectra::new();
    let mut frames = take_apart(&x, &mut s);
    without_background(&mut frames, &mut s);
    if !matches!(how, Disguise::Tv(_)) {
        let own = registers(&frames);
        without_melody(&mut frames, &own);
    }
    let out = match how {
        Disguise::Whisper => whisper(&frames, x.len(), &mut rng, &mut s),
        Disguise::Neutral => neutral(&frames, x.len(), &mut rng, &mut s),
        Disguise::Tv(direction) => tv(&x, &frames, direction, &mut rng),
    };
    out.iter().map(|v| if v.is_finite() { v.clamp(-1.0, 1.0) as f32 } else { 0.0 }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A made-up speaker: pulses at `f0` through the resonances of a mouth `mouth` times as short,
    /// in syllables with pauses.
    fn speaker(f0: f64, mouth: f64, seconds: f64) -> Vec<f32> {
        let len = (seconds * FS) as usize;
        let mut x = vec![0f64; len];
        let mut phase = 0.0;
        for (i, v) in x.iter_mut().enumerate() {
            let t = i as f64 / FS;
            // A melody: up and down by a fifth of the pitch.
            phase += f0 * (1.0 + 0.2 * (std::f64::consts::TAU * 0.7 * t).sin()) / FS;
            if phase >= 1.0 {
                phase -= 1.0;
                *v = 1.0;
            }
        }
        for (hz, width) in [(600.0, 90.0), (1300.0, 110.0), (2500.0, 160.0), (3600.0, 220.0)] {
            let r = (-std::f64::consts::PI * width / FS).exp();
            let (a, b) = (2.0 * r * (std::f64::consts::TAU * hz * mouth / FS).cos(), -r * r);
            let (mut y1, mut y2) = (0.0, 0.0);
            for v in x.iter_mut() {
                let y = *v + a * y1 + b * y2;
                (y2, y1) = (y1, y);
                *v = y;
            }
        }
        let peak = x.iter().fold(0f64, |m, v| m.max(v.abs()));
        x.iter()
            .enumerate()
            .map(|(i, v)| {
                let t = i as f64 / FS;
                let syllable = (std::f64::consts::PI * 2.5 * t).sin().abs().sqrt();
                let pause = if t % 2.0 > 1.6 { 0.0 } else { 1.0 };
                (v / peak * 0.5 * syllable * pause) as f32
            })
            .collect()
    }

    fn middle(x: &[f32]) -> f64 {
        let mut v: Vec<f64> = pitch_of(x).into_iter().filter(|p| *p > 0.0).collect();
        v.sort_by(f64::total_cmp);
        v.get(v.len() / 2).copied().unwrap_or(0.0)
    }

    fn voiced(x: &[f32]) -> f64 {
        let p = pitch_of(x);
        p.iter().filter(|p| **p > 0.0).count() as f64 / p.len() as f64
    }

    const SEED: [u8; 16] = [7; 16];

    #[test]
    fn the_pitch_is_found() {
        for f0 in [95.0, 130.0, 210.0, 290.0] {
            let found = middle(&speaker(f0, 1.0, 4.0));
            assert!((found / f0 - 1.0).abs() < 0.08, "{f0}: {found}");
        }
        assert!(voiced(&speaker(130.0, 1.0, 4.0)) > 0.6);
    }

    /// The pitch and its melody are not in the irreversible voices: whoever speaks, the neutral
    /// voice has the same height, and its movement has nothing to do with the speaker's.
    #[test]
    fn the_irreversible_voices_hold_nothing_of_the_pitch() {
        for (f0, mouth) in [(95.0, 0.95), (130.0, 1.0), (210.0, 1.15), (290.0, 1.2)] {
            let x = speaker(f0, mouth, 8.0);
            let y = disguise(&x, Disguise::Neutral, SEED);
            assert!((middle(&y) - 145.0).abs() < 16.0, "{f0}: {}", middle(&y));
            let both: Vec<(f64, f64)> = pitch_of(&x).into_iter().zip(pitch_of(&y)).filter(|(a, b)| *a > 0.0 && *b > 0.0).map(|(a, b)| (a.ln(), b.ln())).collect();
            let n = both.len() as f64;
            let (ma, mb) = (both.iter().map(|p| p.0).sum::<f64>() / n, both.iter().map(|p| p.1).sum::<f64>() / n);
            let sum = |f: &dyn Fn(&(f64, f64)) -> f64| both.iter().map(f).sum::<f64>();
            let r = sum(&|p| (p.0 - ma) * (p.1 - mb)) / (sum(&|p| (p.0 - ma).powi(2)) * sum(&|p| (p.1 - mb).powi(2))).sqrt();
            assert!(n > 400.0 && r.abs() < 0.35, "{f0}: r {r:.2} over {n} steps");

            let w = disguise(&x, Disguise::Whisper, SEED);
            assert!(voiced(&w) < 0.05, "{f0}: {}", voiced(&w));
        }
    }

    /// How much stronger the loudness beats at `hz` than at the rates around it.
    fn beat(y: &[f32], hz: f64) -> f64 {
        let loud: Vec<f64> = y.chunks(32).map(|c| c.iter().map(|v| (v * v) as f64).sum::<f64>().sqrt()).collect();
        let mean = loud.iter().sum::<f64>() / loud.len() as f64;
        let at = |hz: f64| {
            let sum: Complex<f64> = loud.iter().enumerate().map(|(i, l)| Complex::from_polar(l - mean, -std::f64::consts::TAU * hz * i as f64 * 32.0 / FS)).sum();
            sum.norm()
        };
        let around: f64 = (1..=12).flat_map(|k| [at(hz + 0.8 * k as f64), at(hz - 0.8 * k as f64)]).sum::<f64>() / 24.0;
        at(hz) / around
    }

    /// Many voices creak at the end of a sentence, slower than a pitch is looked for: pulse by pulse
    /// the speaker's own rate was in the whisper.
    #[test]
    fn a_creaking_voice_does_not_beat_through() {
        for f0 in [32.0, 40.0, 48.0, 56.0] {
            let len = (6.0 * FS) as usize;
            let mut x = vec![0f64; len];
            for k in 0..(6.0 * f0) as usize {
                x[((k as f64 / f0 * FS) as usize).min(len - 1)] = 1.0;
            }
            for (hz, width) in [(500.0, 100.0), (1500.0, 120.0), (2500.0, 180.0)] {
                let r = (-std::f64::consts::PI * width / FS).exp();
                let (a, b) = (2.0 * r * (std::f64::consts::TAU * hz / FS).cos(), -r * r);
                let (mut y1, mut y2) = (0.0, 0.0);
                for v in x.iter_mut() {
                    let y = *v + a * y1 + b * y2;
                    (y2, y1) = (y1, y);
                    *v = y;
                }
            }
            let x: Vec<f32> = x.iter().map(|v| (v * 0.05) as f32).collect();
            assert!(beat(&x, f0) > 15.0);
            for how in [Disguise::Whisper, Disguise::Neutral] {
                let left = beat(&disguise(&x, how, SEED), f0);
                assert!(left < 5.0, "{f0} Hz {how:?}: {left:.1}");
            }
        }
    }

    /// "Nee." with two seconds of margin: less than a tenth of the fragment is speech.
    #[test]
    fn a_short_word_in_a_long_pause_stays_a_word() {
        for noise in [0.0f32, 0.0004] {
            let word = speaker(190.0, 1.1, 0.35);
            let mut rng = Rng::new(SEED);
            let mut x: Vec<f32> = (0..(4.4 * FS) as usize).map(|_| noise * rng.gauss() as f32).collect();
            for (v, w) in x[32_000..].iter_mut().zip(&word) {
                *v += w;
            }
            let rms = |x: &[f32]| (x.iter().map(|v| v * v).sum::<f32>() / x.len() as f32).sqrt();
            for how in [Disguise::Tv(Direction::Auto), Disguise::Neutral, Disguise::Whisper] {
                let y = disguise(&x, how, SEED);
                let (word, pause) = (rms(&y[32_000..37_600]), rms(&y[8_000..28_000]));
                assert!(word > 0.06 && word < 0.35, "{how:?} {noise}: word {word}");
                assert!(pause < word / 20.0, "{how:?} {noise}: pause {pause}, word {word}");
            }
        }
    }

    /// On television: up or down, at the same pace.
    #[test]
    fn the_television_voice_shifts_and_keeps_time() {
        let tv = |f0, d| middle(&disguise(&speaker(f0, 1.0, 5.0), Disguise::Tv(d), SEED)) / f0;
        for (f0, how, from, to) in [
            (105.0, Direction::Auto, 1.2, 1.3),
            (210.0, Direction::Auto, 0.79, 0.85),
            (105.0, Direction::Lower, 0.79, 0.85),
            (210.0, Direction::Higher, 1.2, 1.3),
        ] {
            let ratio = tv(f0, how);
            assert!(ratio > from * 0.95 && ratio < to * 1.05, "{f0} {how:?}: {ratio:.2}");
        }
        // Two clicks a second and a half apart stay where they are.
        let mut x = vec![0f32; 48_000];
        for at in [12_000, 36_000] {
            for (i, v) in x[at..at + 400].iter_mut().enumerate() {
                *v = 0.5 * (i as f32 * 0.4).sin() * (1.0 - i as f32 / 400.0);
            }
        }
        for how in [Direction::Higher, Direction::Lower] {
            let y = disguise(&x, Disguise::Tv(how), SEED);
            for at in [12_000usize, 36_000] {
                let near = &y[at - 4_000..at + 4_000];
                let top = near.iter().enumerate().max_by(|a, b| a.1.abs().total_cmp(&b.1.abs())).unwrap().0 as isize - 4_000;
                assert!(top.abs() < 700, "{how:?}: moved by {top} samples");
            }
        }
    }

    #[test]
    fn a_question_and_its_answer_stay_two_people() {
        let mut x = speaker(105.0, 1.0, 4.0);
        x.extend(speaker(225.0, 1.15, 4.0));
        let half = x.len() / 2;
        let y = disguise(&x, Disguise::Neutral, SEED);
        let (a, b) = (middle(&y[..half]), middle(&y[half..]));
        assert!((a / b).log2().abs() > 0.3, "{a} {b}");
        // One lively speaker is not taken for two.
        let frames = |x: &[f32]| take_apart(&x.iter().map(|v| *v as f64).collect::<Vec<_>>(), &mut Spectra::new());
        let own = registers(&frames(&speaker(180.0, 1.0, 8.0)));
        assert!(own.iter().all(|v| *v == own[0]));
        assert!(registers(&frames(&x)).iter().any(|v| *v < 130.0));
    }

    #[test]
    fn a_disguise_is_as_long_clean_and_different_every_time() {
        let x = speaker(120.0, 1.0, 3.0);
        for how in [Disguise::Tv(Direction::Auto), Disguise::Neutral, Disguise::Whisper] {
            let y = disguise(&x, how, SEED);
            assert_eq!(y.len(), x.len());
            assert!(y.iter().all(|v| v.is_finite() && v.abs() < 1.0));
            let rms = (y.iter().map(|v| v * v).sum::<f32>() / y.len() as f32).sqrt();
            assert!(rms > 0.05 && rms < 0.3, "{how:?} {rms}");
            // The pauses stay pauses.
            let quiet = &y[(1.8 * FS) as usize..(1.95 * FS) as usize];
            assert!((quiet.iter().map(|v| v * v).sum::<f32>() / quiet.len() as f32).sqrt() < rms / 8.0, "{how:?}");
            assert_eq!(y, disguise(&x, how, SEED));
            assert_ne!(y, disguise(&x, how, [8; 16]));
        }
        // Nothing to disguise, and what a broken recording can hold.
        for how in [Disguise::Tv(Direction::Auto), Disguise::Neutral, Disguise::Whisper] {
            assert!(disguise(&[], how, SEED).is_empty());
            assert_eq!(disguise(&[0.1; 7], how, SEED).len(), 7);
            assert!(disguise(&vec![0.0; 16_000], how, SEED).iter().all(|v| v.abs() < 1e-3));
            assert!(disguise(&vec![f32::NAN; 4_000], how, SEED).iter().all(|v| v.is_finite()));
        }
        assert!("tenor".parse::<Disguise>().is_err());
    }
}
