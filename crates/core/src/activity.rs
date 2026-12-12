//! Who is speaking when, from two time-aligned microphones in the same room.
//!
//! Each microphone mostly hears its own speaker but also, more faintly, the other one
//! ("bleed"). We never try to remove bleed from the audio — that damages the speech and hurts
//! recognition. Instead we decide per 32 ms frame which speaker(s) are really talking, and
//! later transcribe each speaker only from their own microphone during their own activity.
//!
//! The decision uses the level ratio between the microphones. When only speaker 1 talks the
//! ratio sits at one characteristic value, when only speaker 2 talks at another; both values
//! are learned from the recording itself, so different phone gains and distances do not matter.
//! A frame whose ratio is clearly away from the "other speaker only" value contains the
//! microphone's own speaker; frames in between contain both (genuine overlap).

use crate::vad::{Span, VAD_FRAME_SEC, VAD_HOP};
use anyhow::Result;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BleedReport {
    /// Level of mic 1 over mic 2 in dB while only speaker 1 / only speaker 2 talks.
    pub ratio_speaker1_db: f32,
    pub ratio_speaker2_db: f32,
    /// Difference between the two; below ~6 dB the microphones cannot tell the speakers apart.
    pub separation_db: f32,
    pub separable: bool,
    /// Seconds of speech attributed to each speaker and to both at once.
    pub speaker1_sec: f64,
    pub speaker2_sec: f64,
    pub overlap_sec: f64,
    /// Detected delay of speaker-to-mic bleed in VAD frames (32 ms each): positive when track 1
    /// lags track 2 (e.g. USB webcam / desk-speaker latency in an online call), 0 otherwise.
    #[serde(default)]
    pub bleed_lag_frames: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Activity {
    /// Speech spans per speaker on the master timeline.
    pub spans: [Vec<Span>; 2],
    pub report: BleedReport,
}

/// Per-frame power of a track after a gentle high-pass (removes rumble and handling noise
/// that would otherwise dominate the level comparison).
pub fn frame_power(mut read: impl FnMut(u64, usize) -> Result<Vec<f32>>, total_samples: u64) -> Result<Vec<f32>> {
    const BLOCK: usize = VAD_HOP * 2_000;
    let n_frames = (total_samples as usize).div_ceil(VAD_HOP);
    let mut out = Vec::with_capacity(n_frames);
    let (mut x1, mut y1) = (0f32, 0f32);
    let mut pos = 0u64;
    while pos < total_samples {
        let n = BLOCK.min((total_samples - pos) as usize);
        let block = read(pos, n)?;
        for frame in block.chunks(VAD_HOP) {
            let mut acc = 0f32;
            for &x in frame {
                // One-pole DC blocker with a corner around 130 Hz.
                let y = x - x1 + 0.95 * y1;
                x1 = x;
                y1 = y;
                acc += y * y;
            }
            out.push(acc / frame.len() as f32);
        }
        pos += n as u64;
    }
    Ok(out)
}

/// Centered moving average over `2 * radius + 1` frames.
fn smooth(p: &[f32], radius: usize) -> Vec<f32> {
    let mut prefix = Vec::with_capacity(p.len() + 1);
    let mut acc = 0f64;
    prefix.push(0f64);
    for &v in p {
        acc += v as f64;
        prefix.push(acc);
    }
    (0..p.len())
        .map(|i| {
            let lo = i.saturating_sub(radius);
            let hi = (i + radius + 1).min(p.len());
            ((prefix[hi] - prefix[lo]) / (hi - lo) as f64) as f32
        })
        .collect()
}

fn percentile(values: &mut [f32], q: f64) -> f32 {
    if values.is_empty() {
        return 0.0;
    }
    values.sort_by(|a, b| a.total_cmp(b));
    values[((values.len() - 1) as f64 * q).round() as usize]
}

/// The two characteristic level ratios (dB): where the histogram peaks on either side.
fn ratio_modes(ratios: &[f32]) -> (f32, f32) {
    // 2-means to find the dividing line.
    let mut sorted = ratios.to_vec();
    let mut lo = percentile(&mut sorted, 0.15);
    let mut hi = percentile(&mut sorted, 0.85);
    for _ in 0..25 {
        let mid = (lo + hi) / 2.0;
        let (mut sl, mut nl, mut sh, mut nh) = (0f64, 0usize, 0f64, 0usize);
        for &r in ratios {
            if r < mid {
                sl += r as f64;
                nl += 1;
            } else {
                sh += r as f64;
                nh += 1;
            }
        }
        if nl == 0 || nh == 0 {
            break;
        }
        lo = (sl / nl as f64) as f32;
        hi = (sh / nh as f64) as f32;
    }
    let mid = (lo + hi) / 2.0;
    // Histogram mode on each side: single-speaker frames pile up at the true ratio, while
    // mixed and transitional frames only form a tail towards the middle.
    const MIN: f32 = -60.0;
    const BINS: usize = 120;
    let mut hist = [0f32; BINS];
    for &r in ratios {
        let b = (r - MIN).clamp(0.0, BINS as f32 - 1.0) as usize;
        hist[b] += 1.0;
    }
    let smoothed: Vec<f32> = (0..BINS)
        .map(|i| (i.saturating_sub(2)..=(i + 2).min(BINS - 1)).map(|j| hist[j]).sum::<f32>())
        .collect();
    let mid_bin = ((mid - MIN) as usize).clamp(1, BINS - 2);
    let mode = |range: std::ops::Range<usize>| -> f32 {
        range.max_by(|&a, &b| smoothed[a].total_cmp(&smoothed[b])).map(|b| MIN + b as f32 + 0.5).unwrap_or(mid)
    };
    (mode(0..mid_bin), mode(mid_bin..BINS))
}

fn to_spans(active: &[bool]) -> Vec<Span> {
    // Close short gaps, then drop blips.
    const MAX_GAP: usize = 9; // ~0.3 s
    const MIN_RUN: usize = 3; // ~0.1 s
    let mut runs: Vec<(usize, usize)> = Vec::new();
    let mut start = None;
    for (i, &a) in active.iter().enumerate() {
        match (a, start) {
            (true, None) => start = Some(i),
            (false, Some(s)) => {
                runs.push((s, i));
                start = None;
            }
            _ => {}
        }
    }
    if let Some(s) = start {
        runs.push((s, active.len()));
    }
    let mut merged: Vec<(usize, usize)> = Vec::new();
    for r in runs {
        match merged.last_mut() {
            Some(last) if r.0 - last.1 <= MAX_GAP => last.1 = r.1,
            _ => merged.push(r),
        }
    }
    merged
        .into_iter()
        .filter(|r| r.1 - r.0 >= MIN_RUN)
        .map(|r| Span::new(r.0 as f64 * VAD_FRAME_SEC, r.1 as f64 * VAD_FRAME_SEC))
        .collect()
}

/// Estimates asymmetric bleed lag in VAD frames (32 ms each) between two tracks.
///
/// Positive `k` means track 1 receives bleed from track 2 delayed by `k` frames (e.g. a USB webcam
/// microphone capturing desk speakers ~100–350 ms after the digital loopback track). Negative `k`
/// is the opposite direction. Returns `0` for synced room microphones (where peak correlation is
/// already at lag 0) and headphone calls (where there is no bleed).
pub fn estimate_bleed_lag(p1: &[f32], p2: &[f32], covered: &[bool]) -> i32 {
    const MAX_LAG: usize = 18; // up to ~576 ms
    const MIN_CORR: f64 = 0.50;
    const MIN_GAIN_OVER_ZERO: f64 = 0.15;
    let n = p1.len().min(p2.len());
    if n < 40 {
        return 0;
    }
    let e1: Vec<f64> = p1[..n].iter().map(|&v| (v.max(0.0) as f64).sqrt()).collect();
    let e2: Vec<f64> = p2[..n].iter().map(|&v| (v.max(0.0) as f64).sqrt()).collect();
    let is_cov = |i: usize| covered.get(i).copied().unwrap_or(true);

    // Search one direction: `src` bleeding into `dst` delayed by `k` frames (`dst[t + k] ~ src[t]`).
    let search = |src: &[f64], dst: &[f64]| -> (usize, f64, f64) {
        let mut s_cov: Vec<f32> = src.iter().enumerate().filter(|(i, _)| is_cov(*i)).map(|(_, &v)| v as f32).collect();
        let floor = (percentile(&mut s_cov, 0.10) as f64).max(1e-5);
        let active: Vec<bool> = (0..n).map(|i| is_cov(i) && src[i] > floor * 4.0).collect();
        // Dilate active regions by +/-4 frames so onset/offset edges sharpen the lag peak.
        let mut mask = vec![false; n];
        for i in 0..n {
            if active[i] {
                let lo = i.saturating_sub(4);
                let hi = (i + 5).min(n);
                for m in &mut mask[lo..hi] {
                    *m = true;
                }
            }
        }
        let max_k = MAX_LAG.min(n.saturating_sub(25));
        let mut best_k = 0usize;
        let mut best_c = -1.0f64;
        let mut c0 = 0.0f64;
        for k in 0..=max_k {
            let len = n - k;
            let (mut sum_a, mut sum_b, mut cnt) = (0.0, 0.0, 0usize);
            for t in 0..len {
                if mask[t] && is_cov(t + k) {
                    sum_a += src[t];
                    sum_b += dst[t + k];
                    cnt += 1;
                }
            }
            if cnt < 25 {
                continue;
            }
            let mean_a = sum_a / cnt as f64;
            let mean_b = sum_b / cnt as f64;
            let (mut num, mut da, mut db) = (0.0, 0.0, 0.0);
            for t in 0..len {
                if mask[t] && is_cov(t + k) {
                    let a = src[t] - mean_a;
                    let b = dst[t + k] - mean_b;
                    num += a * b;
                    da += a * a;
                    db += b * b;
                }
            }
            let denom = (da * db).sqrt();
            let c = if denom > 1e-12 { num / denom } else { 0.0 };
            if k == 0 {
                c0 = c;
            }
            if c > best_c {
                best_c = c;
                best_k = k;
            }
        }
        (best_k, best_c, c0)
    };

    let (k_pos, c_pos, c0_pos) = search(&e2, &e1);
    let (k_neg, c_neg, c0_neg) = search(&e1, &e2);
    let pos_ok = k_pos >= 1 && c_pos >= MIN_CORR && c_pos >= c0_pos + MIN_GAIN_OVER_ZERO;
    let neg_ok = k_neg >= 1 && c_neg >= MIN_CORR && c_neg >= c0_neg + MIN_GAIN_OVER_ZERO;
    match (pos_ok, neg_ok) {
        (true, false) => k_pos as i32,
        (false, true) => -(k_neg as i32),
        (true, true) => {
            if c_pos >= c_neg {
                k_pos as i32
            } else {
                -(k_neg as i32)
            }
        }
        (false, false) => 0,
    }
}

#[inline]
fn at_shifted(slice: &[f32], f: usize, delta: i32, fallback: f32) -> f32 {
    let j = f as isize + delta as isize;
    if j >= 0 && (j as usize) < slice.len() {
        slice[j as usize]
    } else {
        fallback
    }
}

/// Attribute speech to two speakers.
///
/// `power` are per-frame powers of the two aligned tracks ([`frame_power`]), `vad` the speech
/// probabilities of the same tracks. `covered[f]` is false where the second track has no audio.
pub fn attribute(power: [&[f32]; 2], vad: [&[f32]; 2], covered: &[bool]) -> Activity {
    let n = power[0].len().min(power[1].len()).min(vad[0].len()).min(vad[1].len());
    let bleed_lag = estimate_bleed_lag(&power[0][..n], &power[1][..n], covered);
    let p1 = smooth(&power[0][..n], 2);
    let p2 = smooth(&power[1][..n], 2);
    let is_covered = |f: usize| covered.get(f).copied().unwrap_or(true);

    // Noise floors from the quietest frames.
    let floor = |p: &[f32]| -> f32 {
        let mut v: Vec<f32> = p.iter().enumerate().filter(|(f, _)| is_covered(*f)).map(|(_, v)| *v).collect();
        percentile(&mut v, 0.10).max(1e-10)
    };
    let (nf1, nf2) = (floor(&p1), floor(&p2));
    let q = |p: f32, nf: f32| (p - nf).max(nf * 0.05);

    // Level ratios where someone clearly speaks (aligning delayed speaker-to-mic bleed if detected).
    let mut ratios = Vec::new();
    for f in 0..n {
        if !is_covered(f) {
            continue;
        }
        let (a_p, b_p, v_any) = if bleed_lag >= 0 {
            let p2_al = at_shifted(&p2, f, -bleed_lag, nf2);
            let v2_al = at_shifted(&vad[1][..n], f, -bleed_lag, 0.0);
            (p1[f], p2_al, vad[0][f].max(v2_al))
        } else {
            let p1_al = at_shifted(&p1, f, bleed_lag, nf1);
            let v1_al = at_shifted(&vad[0][..n], f, bleed_lag, 0.0);
            (p1_al, p2[f], v1_al.max(vad[1][f]))
        };
        if v_any < 0.5 || (a_p < nf1 * 6.0 && b_p < nf2 * 6.0) {
            continue;
        }
        ratios.push(10.0 * (q(a_p, nf1) / q(b_p, nf2)).log10());
    }
    let (c_lo, c_hi) = if ratios.len() >= 50 { ratio_modes(&ratios) } else { (0.0, 0.0) };
    let separation = c_hi - c_lo;
    let separable = separation >= 6.0;

    // A speaker is talking when their microphone is clearly louder than the other speaker's
    // bleed alone would make it.
    let margin = (separation / 3.0).clamp(2.0, 6.0);
    let mut a1 = vec![false; n];
    let mut a2 = vec![false; n];
    for f in 0..n {
        if !is_covered(f) {
            // Only one recording here: everything audible goes to track 1 for now.
            a1[f] = vad[0][f] >= 0.5;
            continue;
        }
        let speech1 = vad[0][f] >= 0.4 && p1[f] > nf1 * 4.0;
        let speech2 = vad[1][f] >= 0.4 && p2[f] > nf2 * 4.0;
        if !speech1 && !speech2 {
            continue;
        }
        let p2_for_1 = if bleed_lag > 0 {
            // Include 2 frames (~64 ms) of room-reverb / fractional-lag decay tail behind the
            // delayed speaker bleed so the end of the other speaker's sentence does not poke out
            // as a false turn on the microphone.
            at_shifted(&p2, f, -bleed_lag, nf2)
                .max(at_shifted(&p2, f, -bleed_lag - 1, nf2))
                .max(at_shifted(&p2, f, -bleed_lag - 2, nf2))
        } else {
            at_shifted(&p2, f, -bleed_lag, nf2)
        };
        let p1_for_2 = if bleed_lag < 0 {
            at_shifted(&p1, f, bleed_lag, nf1)
                .max(at_shifted(&p1, f, bleed_lag - 1, nf1))
                .max(at_shifted(&p1, f, bleed_lag - 2, nf1))
        } else {
            at_shifted(&p1, f, bleed_lag, nf1)
        };
        let r1 = 10.0 * (q(p1[f], nf1) / q(p2_for_1, nf2)).log10();
        let r2 = 10.0 * (q(p1_for_2, nf1) / q(p2[f], nf2)).log10();
        if separable {
            a1[f] = speech1 && r1 > c_lo + margin;
            a2[f] = speech2 && r2 < c_hi - margin;
        } else {
            // Not separable: fall back to "louder microphone wins".
            a1[f] = speech1 && r1 >= 0.0;
            a2[f] = speech2 && r2 < 0.0;
        }
    }
    let spans = [to_spans(&a1), to_spans(&a2)];

    let total = |s: &[Span]| s.iter().map(|x| x.len()).sum::<f64>();
    let overlap = overlap_seconds(&spans[0], &spans[1]);
    let report = BleedReport {
        ratio_speaker1_db: c_hi,
        ratio_speaker2_db: c_lo,
        separation_db: separation,
        separable,
        speaker1_sec: total(&spans[0]),
        speaker2_sec: total(&spans[1]),
        overlap_sec: overlap,
        bleed_lag_frames: bleed_lag,
    };
    Activity { spans, report }
}

/// The level ratio between the two microphones over time, kept after the speaker detection to
/// tell, for a stretch of a few tenths of a second, whose voice was really sounding.
pub struct Levels {
    ratio_db: Vec<f32>,
    /// How far the louder microphone is above its noise floor (0 in silence).
    weight: Vec<f32>,
    speaker1_db: f32,
    speaker2_db: f32,
}

impl Levels {
    /// `power` as for [`attribute`]; `report` is what [`attribute`] learned from the recording.
    pub fn new(power: [&[f32]; 2], report: &BleedReport) -> Self {
        let n = power[0].len().min(power[1].len());
        let p1 = smooth(&power[0][..n], 2);
        let p2 = smooth(&power[1][..n], 2);
        let floor = |p: &[f32]| percentile(&mut p.to_vec(), 0.10).max(1e-10);
        let (nf1, nf2) = (floor(&p1), floor(&p2));
        let q = |p: f32, nf: f32| (p - nf).max(nf * 0.05);
        let lag = report.bleed_lag_frames;
        let ratio_db = (0..n)
            .map(|f| {
                let p2_al = at_shifted(&p2, f, -lag, nf2);
                10.0 * (q(p1[f], nf1) / q(p2_al, nf2)).log10()
            })
            .collect();
        let weight = (0..n)
            .map(|f| {
                let p2_al = at_shifted(&p2, f, -lag, nf2);
                (p1[f] / nf1).max(p2_al / nf2) - 1.0
            })
            .map(|w| w.max(0.0))
            .collect();
        Levels { ratio_db, weight, speaker1_db: report.ratio_speaker1_db, speaker2_db: report.ratio_speaker2_db }
    }

    /// How far apart the two microphones are on their own speaker (dB). Below about 10 dB each
    /// microphone hears the other speaker nearly as well, and [`Levels::owner`] says little.
    pub fn separation(&self) -> f32 {
        self.speaker1_db - self.speaker2_db
    }

    /// The speaker (0 or 1) whose voice the microphones show during `[start, end)`, or `None`
    /// when both are sounding, nothing is, or the microphones cannot tell the two apart.
    pub fn owner(&self, start: f64, end: f64) -> Option<usize> {
        let separation = self.speaker1_db - self.speaker2_db;
        if separation < 6.0 {
            return None;
        }
        let a = ((start.max(0.0) / VAD_FRAME_SEC) as usize).min(self.ratio_db.len());
        let b = ((end.max(start + 0.08) / VAD_FRAME_SEC).ceil() as usize).clamp(a, self.ratio_db.len());
        let (mut sum, mut total) = (0f64, 0f64);
        for f in a..b {
            sum += self.ratio_db[f] as f64 * self.weight[f] as f64;
            total += self.weight[f] as f64;
        }
        if total <= 0.0 {
            return None;
        }
        let r = (sum / total) as f32;
        let margin = separation / 3.0;
        if r >= self.speaker1_db - margin {
            Some(0)
        } else if r <= self.speaker2_db + margin {
            Some(1)
        } else {
            None
        }
    }
}

pub fn overlap_seconds(a: &[Span], b: &[Span]) -> f64 {
    let (mut i, mut j, mut acc) = (0, 0, 0.0);
    while i < a.len() && j < b.len() {
        let lo = a[i].start.max(b[j].start);
        let hi = a[i].end.min(b[j].end);
        if hi > lo {
            acc += hi - lo;
        }
        if a[i].end < b[j].end {
            i += 1;
        } else {
            j += 1;
        }
    }
    acc
}

/// Seconds of `[start, end)` covered by `spans` (sorted, non-overlapping).
pub fn covered_seconds(spans: &[Span], start: f64, end: f64) -> f64 {
    let first = spans.partition_point(|s| s.end <= start);
    spans[first..]
        .iter()
        .take_while(|s| s.start < end)
        .map(|s| (s.end.min(end) - s.start.max(start)).max(0.0))
        .sum()
}

/// Gain envelope for one chunk piece: full level while the speaker talks, strongly reduced
/// elsewhere, with short ramps. Keeps the speaker's own words untouched while making sure the
/// recogniser does not pick up the other person's bleed in the gaps.
pub fn duck_outside(samples: &mut [f32], piece_start: f64, own: &[Span], rate: u32) {
    const GUARD: f64 = 0.12;
    const FLOOR: f32 = 0.08; // about -22 dB
    let ramp = (rate as f64 * 0.025) as usize;
    let n = samples.len();
    let piece_end = piece_start + n as f64 / rate as f64;
    let mut gain = vec![FLOOR; n];
    let first = own.partition_point(|s| s.end + GUARD <= piece_start);
    for s in own[first..].iter().take_while(|s| s.start - GUARD < piece_end) {
        let a = (((s.start - GUARD - piece_start) * rate as f64).round().max(0.0) as usize).min(n);
        let b = (((s.end + GUARD - piece_start) * rate as f64).round().max(0.0) as usize).min(n);
        for g in &mut gain[a..b] {
            *g = 1.0;
        }
    }
    // Smooth the steps with a short linear ramp (forward then backward slew limit).
    let step = (1.0 - FLOOR) / ramp.max(1) as f32;
    for i in 1..n {
        if gain[i] > gain[i - 1] + step {
            gain[i] = gain[i - 1] + step;
        }
    }
    for i in (0..n.saturating_sub(1)).rev() {
        if gain[i] > gain[i + 1] + step {
            gain[i] = gain[i + 1] + step;
        }
    }
    for (s, g) in samples.iter_mut().zip(&gain) {
        *s *= g;
    }
}

/// Smoothly ducks a playback track during spans where *only* the other speaker is talking
/// (when `duck_bleed` is true), keeping room ambience untouched during the speaker's own pauses
/// and keeping full volume during genuine overlap, then applies `gain` and a transparent soft
/// limiter. `other_lag_sec` shifts `other` forward onto this track's bleed time (e.g. +0.32 s when
/// a USB camera mic hears desk speakers late). Short pauses (<= 0.85 s) inside `other` are bridged
/// so mid-sentence breaths do not pop the bleed channel open and slam it shut; `own` still
/// overrides immediately whenever this speaker speaks.
#[allow(clippy::too_many_arguments)]
pub fn polish_playback_track(
    samples: &mut [f32],
    block_start: f64,
    own: &[Span],
    other: &[Span],
    other_lag_sec: f64,
    duck_bleed: bool,
    gain: f32,
    rate: u32,
) {
    const RAW_BLEED_FLOOR: f32 = 0.04; // about -28 dB relative to raw bleed
    const OWN_GUARD: f64 = 0.20;
    const OTHER_PRE: f64 = 0.06;
    const OTHER_POST: f64 = 0.16;
    const OTHER_BRIDGE_GAP: f64 = 0.85; // keep bleed ducked across short mid-sentence breath pauses
    const PAD_SEC: f64 = 0.12; // extra context on both sides so 20 s block edges stay seamless
    let n = samples.len();
    if n == 0 {
        return;
    }
    let gain = gain.max(1.0);
    if !duck_bleed || other.is_empty() {
        if (gain - 1.0).abs() > 1e-4 {
            for s in samples.iter_mut() {
                *s = soft_limit(*s * gain);
            }
        }
        return;
    }
    let floor = RAW_BLEED_FLOOR.min(gain);
    let pad = (rate as f64 * PAD_SEC).round() as usize;
    let total = n + 2 * pad;
    let win_start = block_start - pad as f64 / rate as f64;
    let win_end = win_start + total as f64 / rate as f64;
    let mut env = vec![gain; total];

    // Bridge short gaps inside `other` so brief pauses mid-turn never pop the bleed channel open.
    let mut bridged: Vec<Span> = Vec::with_capacity(other.len());
    for &s in other {
        match bridged.last_mut() {
            Some(last) if s.start - last.end <= OTHER_BRIDGE_GAP => last.end = last.end.max(s.end),
            _ => bridged.push(s),
        }
    }

    // Duck wherever the other speaker's shifted bleed window falls.
    let first_other = bridged.partition_point(|s| s.end + other_lag_sec + OTHER_POST <= win_start);
    for s in bridged[first_other..].iter().take_while(|s| s.start + other_lag_sec - OTHER_PRE < win_end) {
        let a = (((s.start + other_lag_sec - OTHER_PRE - win_start) * rate as f64).round().max(0.0) as usize).min(total);
        let b = (((s.end + other_lag_sec + OTHER_POST - win_start) * rate as f64).round().max(0.0) as usize).min(total);
        for g in &mut env[a..b] {
            *g = floor;
        }
    }

    // Never duck where this speaker is actually talking (including overlap and turn edges).
    let first_own = own.partition_point(|s| s.end + OWN_GUARD <= win_start);
    for s in own[first_own..].iter().take_while(|s| s.start - OWN_GUARD < win_end) {
        let a = (((s.start - OWN_GUARD - win_start) * rate as f64).round().max(0.0) as usize).min(total);
        let b = (((s.end + OWN_GUARD - win_start) * rate as f64).round().max(0.0) as usize).min(total);
        for g in &mut env[a..b] {
            *g = gain;
        }
    }

    // Smooth steps with a 60 ms slew limit (forward then backward) for click-free transitions.
    let ramp = (rate as f64 * 0.060) as usize;
    let step = (gain - floor) / ramp.max(1) as f32;
    for i in 1..total {
        if env[i] > env[i - 1] + step {
            env[i] = env[i - 1] + step;
        } else if env[i] < env[i - 1] - step {
            env[i] = env[i - 1] - step;
        }
    }
    for i in (0..total.saturating_sub(1)).rev() {
        if env[i] > env[i + 1] + step {
            env[i] = env[i + 1] + step;
        } else if env[i] < env[i + 1] - step {
            env[i] = env[i + 1] - step;
        }
    }

    for (s, &g) in samples.iter_mut().zip(&env[pad..pad + n]) {
        *s = soft_limit(*s * g);
    }
}

/// Gentle per-track playback gain so a quieter microphone (e.g. a USB mic at -35 dBFS) plays back
/// at a comfortable volume next to louder system audio (-15 dBFS), without amplifying background
/// noise above -36 dBFS. Never attenuates (always >= 1.0).
pub fn playback_gains(power: [&[f32]; 2], spans: [&[Span]; 2]) -> [f32; 2] {
    // High-pass `frame_power` removes fundamentals below 130 Hz, so 0.048 here lands full-band
    // speech cleanly around -20 to -22 dBFS with generous headroom (avoiding harsh +10 dB boosts
    // on normal mics while still lifting quiet USB mics cleanly).
    const TARGET_RMS: f32 = 0.048;
    const MAX_GAIN: f32 = 4.5; // +13 dB ceiling
    const NOISE_CEILING: f32 = 0.016; // -36 dBFS max background noise after boost
    let mut gains = [1.0f32; 2];
    for k in 0..2 {
        let p = power[k];
        if p.len() < 20 || spans[k].is_empty() {
            continue;
        }
        let mut speech_rms: Vec<f32> = Vec::new();
        for s in spans[k] {
            let a = ((s.start / VAD_FRAME_SEC).floor().max(0.0) as usize).min(p.len());
            let b = ((s.end / VAD_FRAME_SEC).ceil().max(0.0) as usize).min(p.len());
            for &v in &p[a..b] {
                if v > 0.0 {
                    speech_rms.push(v.sqrt());
                }
            }
        }
        if speech_rms.len() < 15 {
            continue;
        }
        let med_speech = percentile(&mut speech_rms, 0.60);
        if med_speech < 1e-4 || med_speech >= TARGET_RMS {
            continue;
        }
        let mut all_rms: Vec<f32> = p.iter().map(|&v| v.max(0.0).sqrt()).collect();
        let noise_rms = percentile(&mut all_rms, 0.10);
        let mut g = (TARGET_RMS / med_speech).clamp(1.0, MAX_GAIN);
        if noise_rms > 1e-5 {
            g = g.min((NOISE_CEILING / noise_rms).max(1.0));
        }
        gains[k] = g;
    }
    gains
}

/// Transparent soft limiter for playback: 1:1 linear below 0.80, smoothly saturating toward 0.96
/// above 0.80 so occasional desk bumps never hard-clip when a quiet microphone is boosted.
#[inline]
pub fn soft_limit(x: f32) -> f32 {
    const KNEE: f32 = 0.80;
    const HEADROOM: f32 = 0.16;
    let a = x.abs();
    if a <= KNEE {
        x
    } else {
        x.signum() * (KNEE + HEADROOM * ((a - KNEE) / HEADROOM).tanh())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Build frame powers for a scripted conversation.
    /// `script`: (frames, speaker1 talking, speaker2 talking).
    fn simulate(script: &[(usize, bool, bool)], bleed12: f32, bleed21: f32) -> (Vec<f32>, Vec<f32>, Vec<f32>, Vec<f32>) {
        let (mut p1, mut p2, mut v1, mut v2) = (vec![], vec![], vec![], vec![]);
        let mut x = 12345u64;
        let mut jitter = move || {
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            0.6 + 0.8 * ((x >> 11) as f32 / (1u64 << 53) as f32)
        };
        for &(frames, s1, s2) in script {
            for _ in 0..frames {
                let a = if s1 { 0.01 * jitter() } else { 0.0 };
                let b = if s2 { 0.02 * jitter() } else { 0.0 };
                let noise = 1e-6;
                p1.push(a + bleed21 * b * jitter() + noise);
                p2.push(b + bleed12 * a * jitter() + noise);
                let any = if s1 || s2 { 0.95 } else { 0.02 };
                v1.push(any);
                v2.push(any);
            }
        }
        (p1, p2, v1, v2)
    }

    #[test]
    fn separates_alternating_speakers_and_ignores_bleed() {
        let mut script = Vec::new();
        for _ in 0..30 {
            script.push((90, true, false));
            script.push((15, false, false));
            script.push((120, false, true));
            script.push((15, false, false));
        }
        let (p1, p2, v1, v2) = simulate(&script, 0.05, 0.04);
        let covered = vec![true; p1.len()];
        let act = attribute([&p1, &p2], [&v1, &v2], &covered);
        assert!(act.report.separable, "{:?}", act.report);
        let s1 = 30.0 * 90.0 * VAD_FRAME_SEC;
        let s2 = 30.0 * 120.0 * VAD_FRAME_SEC;
        assert!((act.report.speaker1_sec - s1).abs() / s1 < 0.08, "{:?}", act.report);
        assert!((act.report.speaker2_sec - s2).abs() / s2 < 0.08, "{:?}", act.report);
        assert!(act.report.overlap_sec < 0.03 * (s1 + s2), "{:?}", act.report);
    }

    #[test]
    fn keeps_genuine_overlap() {
        let mut script = Vec::new();
        for _ in 0..20 {
            script.push((100, true, false));
            script.push((40, true, true)); // both talk
            script.push((100, false, true));
            script.push((20, false, false));
        }
        let (p1, p2, v1, v2) = simulate(&script, 0.03, 0.03);
        let covered = vec![true; p1.len()];
        let act = attribute([&p1, &p2], [&v1, &v2], &covered);
        let expected = 20.0 * 40.0 * VAD_FRAME_SEC;
        assert!(act.report.overlap_sec > 0.7 * expected, "{:?}", act.report);
        assert!(act.report.overlap_sec < 1.5 * expected, "{:?}", act.report);
    }

    #[test]
    fn levels_tell_whose_voice_a_stretch_is() {
        // 100 frames speaker 1 alone, 100 frames speaker 2 alone, 100 frames silence.
        let script = [(100, true, false), (100, false, true), (100, false, false)];
        let (p1, p2, v1, v2) = simulate(&script, 0.05, 0.04);
        let covered = vec![true; p1.len()];
        let act = attribute([&p1, &p2], [&v1, &v2], &covered);
        let levels = Levels::new([&p1, &p2], &act.report);
        let t = |f: usize| f as f64 * VAD_FRAME_SEC;
        assert_eq!(levels.owner(t(40), t(50)), Some(0));
        assert_eq!(levels.owner(t(140), t(150)), Some(1));
        assert_eq!(levels.owner(t(240), t(250)), None);
    }

    #[test]
    fn ducking_keeps_own_speech_at_full_level() {
        let mut s = vec![1.0f32; 16_000];
        duck_outside(&mut s, 10.0, &[Span::new(10.4, 10.6)], 16_000);
        assert!((s[8_000] - 1.0).abs() < 1e-6); // inside the span
        assert!(s[1_000] < 0.1); // far outside
        assert!(s[15_000] < 0.1);
    }

    #[test]
    fn delayed_speaker_bleed_is_detected_and_not_attributed_to_mic_speaker() {
        // Simulate an online call where speaker 2 (system audio, track 2) bleeds strongly into
        // track 1 (camera mic) delayed by 10 frames (320 ms), while track 2 stays silent when
        // speaker 1 talks.
        let lag = 10usize;
        let script = [
            (80, true, false),
            (25, false, false),
            (100, false, true),
            (30, false, false),
            (80, true, false),
            (25, false, false),
            (100, false, true),
            (30, false, false),
        ];
        let mut raw_s1 = Vec::new();
        let mut raw_s2 = Vec::new();
        let mut x = 98765u64;
        let mut jitter = || {
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            0.3 + 1.4 * ((x >> 11) as f32 / (1u64 << 53) as f32)
        };
        for &(frames, s1, s2) in &script {
            for _ in 0..frames {
                raw_s1.push(if s1 { 0.01 * jitter() } else { 0.0 });
                raw_s2.push(if s2 { 0.04 * jitter() } else { 0.0 });
            }
        }
        let n = raw_s1.len();
        let mut p1 = vec![0.0f32; n];
        let mut p2 = vec![0.0f32; n];
        let mut v1 = vec![0.02f32; n];
        let mut v2 = vec![0.02f32; n];
        for i in 0..n {
            let delayed_bleed = if i >= lag { 0.35 * raw_s2[i - lag] } else { 0.0 };
            p1[i] = raw_s1[i] + delayed_bleed + 1e-6;
            p2[i] = raw_s2[i] + 1e-10;
            if p1[i] > 1e-4 {
                v1[i] = 0.95;
            }
            if p2[i] > 1e-4 {
                v2[i] = 0.95;
            }
        }
        let covered = vec![true; n];
        let act = attribute([&p1, &p2], [&v1, &v2], &covered);
        assert_eq!(act.report.bleed_lag_frames, lag as i32, "{:?}", act.report);
        assert!(act.report.separable, "{:?}", act.report);
        // Without lag compensation, the 320 ms delayed bleed after each S2 turn creates ~0.64 s+
        // of false S1 speech and overlap; with lag compensation, overlap stays near zero.
        assert!(act.report.overlap_sec < 0.20, "unexpected overlap: {:?}", act.report);
    }

    #[test]
    fn playback_bleed_ducking_attenuates_only_other_speaker_and_preserves_overlap() {
        let mut s = vec![0.2f32; 64_000]; // 4 seconds at 16 kHz
        // S1 speaks 0.2..0.7 and overlaps at 2.6..3.0; S2 speaks 1.0..1.5 and 1.9..3.2 (with a
        // 0.4 s breath pause between 1.5 and 1.9; bleed lagged +0.2 s).
        polish_playback_track(
            &mut s,
            0.0,
            &[Span::new(0.2, 0.7), Span::new(2.6, 3.0)],
            &[Span::new(1.0, 1.5), Span::new(1.9, 3.2)],
            0.2,
            true,
            2.0,
            16_000,
        );
        // During S1 speech (0.4 s): boosted 2x (0.2 -> 0.4).
        assert!((s[6_400] - 0.4).abs() < 1e-5);
        // During S1's own quiet pause before S2 (0.85 s): still boosted, no noise-gate pumping.
        assert!((s[13_600] - 0.4).abs() < 1e-5);
        // During S2-only delayed bleed (1.45 s): ducked to 0.04 raw (0.2 * 0.04 = 0.008).
        assert!(s[23_200] < 0.01, "expected ducked bleed, got {}", s[23_200]);
        // Across S2's 0.4 s mid-sentence breath pause (1.9 s): stays smoothly ducked (no pop!).
        assert!(s[30_400] < 0.01, "expected bridged breath pause to stay ducked, got {}", s[30_400]);
        // During overlap (2.8 s): preserved at boosted level.
        assert!((s[44_800] - 0.4).abs() < 1e-5);
        // During S2's 200 ms delayed bleed tail (3.3 s): still ducked.
        assert!(s[52_800] < 0.01, "expected ducked bleed tail, got {}", s[52_800]);

        // Clean track (duck_bleed = false, e.g. computer sound on an online call): NEVER ducked!
        let mut clean = vec![0.2f32; 32_000];
        polish_playback_track(&mut clean, 0.0, &[Span::new(1.0, 1.5)], &[Span::new(0.0, 2.0)], 0.0, false, 1.0, 16_000);
        assert!(clean.iter().all(|&v| (v - 0.2).abs() < 1e-6));
    }

    #[test]
    fn playback_gains_boost_quiet_clean_mic_without_boosting_noisy_or_loud_track() {
        let n = 200;
        let spans = [vec![Span::new(0.0, 3.0)], vec![Span::new(3.2, 6.2)]];
        // Track 0: quiet clean mic (-35 dBFS speech ~ 0.014 rms, -55 dBFS noise ~ 0.0018 rms).
        // Track 1: loud system audio (-15 dBFS speech ~ 0.18 rms).
        let mut p1 = vec![0.0018f32 * 0.0018; n];
        let mut p2 = vec![1e-10f32; n];
        for i in 0..95 {
            p1[i] = 0.014 * 0.014;
        }
        for i in 100..195 {
            p2[i] = 0.18 * 0.18;
        }
        let g = playback_gains([&p1, &p2], [&spans[0], &spans[1]]);
        assert!(g[0] > 2.5 && g[0] <= 4.5, "expected clean boost, got {:?}", g);
        assert!((g[1] - 1.0).abs() < 1e-5, "loud track must not be attenuated: {:?}", g);
        // Soft limiter is linear below 0.80 and smoothly caps huge spikes below 0.96.
        assert_eq!(soft_limit(0.5), 0.5);
        assert!(soft_limit(3.0) > 0.90 && soft_limit(3.0) < 0.97);
    }
}
